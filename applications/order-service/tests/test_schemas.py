import pytest
from pydantic import ValidationError
from app.schemas import OrderCreate

def test_order_requires_at_least_one_item():
    with pytest.raises(ValidationError):
        OrderCreate(user_id="550e8400-e29b-41d4-a716-446655440000", items=[])

def test_order_rejects_zero_quantity():
    with pytest.raises(ValidationError):
        OrderCreate(user_id="550e8400-e29b-41d4-a716-446655440000", items=[{
            "product_id": "650e8400-e29b-41d4-a716-446655440000", "quantity": 0
        }])
