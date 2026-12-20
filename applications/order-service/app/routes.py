from decimal import Decimal
from uuid import UUID
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .clients import (ServiceClientError, compensate_reservation, confirm_reservation,
                      get_product, reserve_product, validate_user)
from .database import get_db
from .models import Order, OrderItem, OrderReservation
from .schemas import OrderCreate, OrderItemPublic, OrderList, OrderPublic

router = APIRouter(prefix="/api/v1", tags=["orders"])

def build_order_response(order: Order, db: Session) -> OrderPublic:
    items = db.scalars(select(OrderItem).where(OrderItem.order_id == order.id)).all()
    return OrderPublic(id=order.id, user_id=order.user_id, total_amount=order.total_amount,
                       status=order.status, created_at=order.created_at,
                       items=[OrderItemPublic(product_id=i.product_id, product_name=i.product_name,
                           unit_price=i.unit_price, quantity=i.quantity, subtotal=i.subtotal) for i in items])

def _compensate_all(reservation_ids: list[UUID]) -> bool:
    success = True
    for reservation_id in reservation_ids:
        try:
            compensate_reservation(str(reservation_id))
        except ServiceClientError:
            success = False
    return success

@router.post("/orders", response_model=OrderPublic, status_code=201)
def create_order(payload: OrderCreate, idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=1, max_length=100), db: Session = Depends(get_db)):
    existing = db.scalar(select(Order).where(Order.idempotency_key == idempotency_key))
    if existing:
        if existing.user_id != payload.user_id:
            raise HTTPException(status_code=409, detail="Idempotency key belongs to a different request")
        if existing.status == "PENDING":
            raise HTTPException(status_code=409, detail="An order with this idempotency key is still processing")
        return build_order_response(existing, db)

    # Combine duplicate product IDs so one order reserves each product once.
    quantities: dict[UUID, int] = {}
    for item in payload.items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    if any(quantity > 100 for quantity in quantities.values()):
        raise HTTPException(status_code=422, detail="Combined quantity per product cannot exceed 100")

    try:
        user = validate_user(str(payload.user_id))
        if not user.get("is_valid"):
            raise HTTPException(status_code=404, detail="Active user not found")
        product_details = {}
        total = Decimal("0.00")
        for product_id, quantity in quantities.items():
            product = get_product(str(product_id))
            if not product.get("is_active"):
                raise HTTPException(status_code=409, detail=f"Product {product_id} is inactive")
            price = Decimal(str(product["price"]))
            subtotal = price * quantity
            total += subtotal
            product_details[product_id] = {"name": product["name"], "price": price, "quantity": quantity, "subtotal": subtotal}
    except ServiceClientError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    order = Order(user_id=payload.user_id, total_amount=total, status="PENDING", idempotency_key=idempotency_key)
    db.add(order)
    try:
        db.flush()
        for product_id, details in product_details.items():
            db.add(OrderItem(order_id=order.id, product_id=product_id, product_name=details["name"],
                             unit_price=details["price"], quantity=details["quantity"], subtotal=details["subtotal"]))
        db.commit()
        db.refresh(order)
    except IntegrityError as exc:
        db.rollback()
        existing = db.scalar(select(Order).where(Order.idempotency_key == idempotency_key))
        if existing:
            return build_order_response(existing, db)
        raise HTTPException(status_code=409, detail="Order idempotency conflict") from exc

    reservation_ids: list[UUID] = []
    try:
        for product_id, details in product_details.items():
            reservation = reserve_product(str(order.id), str(product_id), details["quantity"], f"{order.id}:{product_id}")
            reservation_id = UUID(reservation["id"])
            reservation_ids.append(reservation_id)
            db.add(OrderReservation(order_id=order.id, product_id=product_id,
                                    reservation_id=reservation_id, status=reservation.get("status", "RESERVED")))
            db.commit()  # Persist each reservation ID so a later failure can compensate it.
        for reservation_id in reservation_ids:
            confirm_reservation(str(reservation_id))
            record = db.scalar(select(OrderReservation).where(OrderReservation.reservation_id == reservation_id))
            if record:
                record.status = "CONFIRMED"
                db.commit()
        order.status = "CONFIRMED"
        db.commit()
        db.refresh(order)
        return build_order_response(order, db)
    except (ServiceClientError, Exception) as exc:
        db.rollback()
        compensation_ok = _compensate_all(reservation_ids)
        failed_order = db.get(Order, order.id)
        if failed_order:
            failed_order.status = "FAILED" if compensation_ok else "REQUIRES_RECONCILIATION"
            db.commit()
        if isinstance(exc, ServiceClientError):
            raise HTTPException(status_code=exc.status_code, detail=f"Order could not be completed: {exc.message}") from exc
        raise HTTPException(status_code=503, detail="Order workflow failed; compensation was attempted") from exc

@router.get("/orders/{order_id}", response_model=OrderPublic)
def get_order(order_id: UUID, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return build_order_response(order, db)

@router.get("/users/{user_id}/orders", response_model=OrderList)
def list_user_orders(user_id: UUID, skip: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    limit = min(max(limit, 1), 100)
    orders = db.scalars(select(Order).where(Order.user_id == user_id).order_by(Order.created_at.desc()).offset(skip).limit(limit)).all()
    total = db.query(Order).filter(Order.user_id == user_id).count()
    return OrderList(items=[build_order_response(order, db) for order in orders], total=total)

@router.post("/orders/{order_id}/cancel", response_model=OrderPublic)
def cancel_order(order_id: UUID, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "CANCELLED":
        return build_order_response(order, db)
    if order.status != "CONFIRMED":
        raise HTTPException(status_code=409, detail=f"Cannot cancel order in {order.status} state")
    reservations = db.scalars(select(OrderReservation).where(OrderReservation.order_id == order.id)).all()
    try:
        for reservation in reservations:
            compensate_reservation(str(reservation.reservation_id))
            reservation.status = "COMPENSATED"
        order.status = "CANCELLED"
        db.commit()
    except ServiceClientError as exc:
        db.rollback()
        raise HTTPException(status_code=503, detail="Cancellation compensation failed; manual reconciliation may be required") from exc
    db.refresh(order)
    return build_order_response(order, db)
