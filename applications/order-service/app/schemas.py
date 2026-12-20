import uuid
from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field

class OrderItemCreate(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(gt=0, le=100)

class OrderCreate(BaseModel):
    user_id: uuid.UUID
    items: list[OrderItemCreate] = Field(min_length=1, max_length=20)

class OrderItemPublic(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit_price: Decimal
    quantity: int
    subtotal: Decimal

class OrderPublic(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    total_amount: Decimal
    status: str
    created_at: datetime
    items: list[OrderItemPublic]

class OrderList(BaseModel):
    items: list[OrderPublic]
    total: int
