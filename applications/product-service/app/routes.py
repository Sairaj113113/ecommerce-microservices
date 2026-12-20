from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .database import get_db
from .models import Inventory, Product, Reservation
from .schemas import Availability, ProductCreate, ProductList, ProductPublic, ProductUpdate, ReservationCreate, ReservationPublic

products_router = APIRouter(prefix="/api/v1/products", tags=["products"])
inventory_router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])

def product_view(product: Product, inventory: Inventory) -> ProductPublic:
    return ProductPublic(id=product.id, name=product.name, description=product.description, price=product.price,
                         is_active=product.is_active, available_quantity=inventory.available_quantity,
                         reserved_quantity=inventory.reserved_quantity)

@products_router.post("", response_model=ProductPublic, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    product = Product(name=payload.name.strip(), description=payload.description, price=payload.price)
    db.add(product)
    db.flush()
    inventory = Inventory(product_id=product.id, available_quantity=payload.initial_quantity, reserved_quantity=0)
    db.add(inventory)
    db.commit()
    db.refresh(product)
    db.refresh(inventory)
    return product_view(product, inventory)

@products_router.get("", response_model=ProductList)
def list_products(skip: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    limit = min(max(limit, 1), 100)
    rows = db.execute(select(Product, Inventory).join(Inventory, Inventory.product_id == Product.id).offset(skip).limit(limit)).all()
    total = db.query(Product).count()
    return ProductList(items=[product_view(p, i) for p, i in rows], total=total)

@products_router.get("/{product_id}", response_model=ProductPublic)
def get_product(product_id: UUID, db: Session = Depends(get_db)):
    row = db.execute(select(Product, Inventory).join(Inventory).where(Product.id == product_id)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Product not found")
    return product_view(*row)

@products_router.put("/{product_id}", response_model=ProductPublic)
def update_product(product_id: UUID, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    inventory = db.scalar(select(Inventory).where(Inventory.product_id == product_id))
    if not product or not inventory:
        raise HTTPException(status_code=404, detail="Product not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, key, value.strip() if isinstance(value, str) and key == "name" else value)
    db.commit()
    db.refresh(product)
    db.refresh(inventory)
    return product_view(product, inventory)

@products_router.get("/{product_id}/availability", response_model=Availability)
def check_availability(product_id: UUID, quantity: int = 1, db: Session = Depends(get_db)):
    if quantity < 1:
        raise HTTPException(status_code=422, detail="quantity must be at least 1")
    product = db.get(Product, product_id)
    inventory = db.scalar(select(Inventory).where(Inventory.product_id == product_id))
    if not product or not inventory or not product.is_active:
        raise HTTPException(status_code=404, detail="Active product not found")
    return Availability(product_id=product_id, available=inventory.available_quantity >= quantity,
                        available_quantity=inventory.available_quantity)

@inventory_router.post("/reservations", response_model=ReservationPublic, status_code=201)
def reserve_inventory(payload: ReservationCreate, db: Session = Depends(get_db)):
    existing = db.scalar(select(Reservation).where(Reservation.idempotency_key == payload.idempotency_key))
    if existing:
        if existing.order_id != payload.order_id or existing.product_id != payload.product_id or existing.quantity != payload.quantity:
            raise HTTPException(status_code=409, detail="Idempotency key was already used for a different reservation")
        return existing
    product = db.get(Product, payload.product_id)
    if not product or not product.is_active:
        raise HTTPException(status_code=404, detail="Active product not found")
    result = db.execute(
        update(Inventory)
        .where(Inventory.product_id == payload.product_id, Inventory.available_quantity >= payload.quantity)
        .values(available_quantity=Inventory.available_quantity - payload.quantity,
                reserved_quantity=Inventory.reserved_quantity + payload.quantity)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Insufficient inventory")
    reservation = Reservation(order_id=payload.order_id, product_id=payload.product_id,
                              quantity=payload.quantity, idempotency_key=payload.idempotency_key, status="RESERVED")
    db.add(reservation)
    try:
        db.commit()
        db.refresh(reservation)
    except IntegrityError as exc:
        db.rollback()
        # A concurrent request may have won the idempotency-key race. The stock update
        # was rolled back with this transaction, so return the existing reservation.
        existing = db.scalar(select(Reservation).where(Reservation.idempotency_key == payload.idempotency_key))
        if existing:
            return existing
        raise HTTPException(status_code=409, detail="Reservation conflict") from exc
    return reservation

@inventory_router.post("/reservations/{reservation_id}/confirm", response_model=ReservationPublic)
def confirm_reservation(reservation_id: UUID, db: Session = Depends(get_db)):
    reservation = db.get(Reservation, reservation_id)
    if not reservation:
        raise HTTPException(status_code=404, detail="Reservation not found")
    if reservation.status == "CONFIRMED":
        return reservation
    if reservation.status != "RESERVED":
        raise HTTPException(status_code=409, detail=f"Cannot confirm reservation in {reservation.status} state")
    inventory = db.scalar(select(Inventory).where(Inventory.product_id == reservation.product_id))
    if not inventory or inventory.reserved_quantity < reservation.quantity:
        raise HTTPException(status_code=409, detail="Inventory reservation state is inconsistent")
    inventory.reserved_quantity -= reservation.quantity
    reservation.status = "CONFIRMED"
    db.commit()
    db.refresh(reservation)
    return reservation

@inventory_router.post("/reservations/{reservation_id}/compensate", response_model=ReservationPublic)
def compensate_reservation(reservation_id: UUID, db: Session = Depends(get_db)):
    reservation = db.get(Reservation, reservation_id)
    if not reservation:
        raise HTTPException(status_code=404, detail="Reservation not found")
    if reservation.status == "COMPENSATED":
        return reservation
    inventory = db.scalar(select(Inventory).where(Inventory.product_id == reservation.product_id))
    if not inventory:
        raise HTTPException(status_code=409, detail="Inventory record not found")
    if reservation.status == "RESERVED":
        inventory.reserved_quantity -= reservation.quantity
    elif reservation.status == "CONFIRMED":
        # A confirmed reservation already reduced available stock; compensation restores it.
        inventory.available_quantity += reservation.quantity
    else:
        raise HTTPException(status_code=409, detail=f"Cannot compensate reservation in {reservation.status} state")
    reservation.status = "COMPENSATED"
    db.commit()
    db.refresh(reservation)
    return reservation
