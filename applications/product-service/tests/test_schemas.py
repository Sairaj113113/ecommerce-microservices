import pytest
from pydantic import ValidationError
from app.schemas import ProductCreate, ReservationCreate

def test_product_rejects_negative_price():
    with pytest.raises(ValidationError):
        ProductCreate(name="Keyboard", price=-1, initial_quantity=2)

def test_reservation_rejects_zero_quantity():
    with pytest.raises(ValidationError):
        ReservationCreate(order_id="550e8400-e29b-41d4-a716-446655440000",
                          product_id="650e8400-e29b-41d4-a716-446655440000",
                          quantity=0, idempotency_key="r-1")
