import uuid
from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field

class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str | None = None
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    initial_quantity: int = Field(ge=0)

class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = None
    price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    is_active: bool | None = None

class ProductPublic(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    price: Decimal
    is_active: bool
    available_quantity: int
    reserved_quantity: int

class ProductList(BaseModel):
    items: list[ProductPublic]
    total: int

class Availability(BaseModel):
    product_id: uuid.UUID
    available: bool
    available_quantity: int

class ReservationCreate(BaseModel):
    order_id: uuid.UUID
    product_id: uuid.UUID
    quantity: int = Field(gt=0)
    idempotency_key: str = Field(min_length=1, max_length=150)

class ReservationPublic(BaseModel):
    id: uuid.UUID
    order_id: uuid.UUID
    product_id: uuid.UUID
    quantity: int
    status: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
