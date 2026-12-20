import os
import httpx
from fastapi import HTTPException

USER_SERVICE_URL = os.getenv("USER_SERVICE_URL", "http://localhost:8001").rstrip("/")
PRODUCT_SERVICE_URL = os.getenv("PRODUCT_SERVICE_URL", "http://localhost:8002").rstrip("/")
SERVICE_TIMEOUT_SECONDS = float(os.getenv("SERVICE_TIMEOUT_SECONDS", "3"))

class ServiceClientError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        self.message = message
        self.status_code = status_code
        super().__init__(message)

def _get_json(url: str):
    try:
        with httpx.Client(timeout=SERVICE_TIMEOUT_SECONDS) as client:
            response = client.get(url)
        if response.status_code >= 400:
            raise ServiceClientError(f"Upstream service returned {response.status_code}", response.status_code)
        return response.json()
    except httpx.RequestError as exc:
        raise ServiceClientError("A required service is unavailable", 503) from exc

def _post_json(url: str, payload: dict):
    try:
        with httpx.Client(timeout=SERVICE_TIMEOUT_SECONDS) as client:
            response = client.post(url, json=payload)
        if response.status_code >= 400:
            detail = response.json().get("detail", "Upstream request failed")
            raise ServiceClientError(str(detail), response.status_code)
        return response.json()
    except httpx.RequestError as exc:
        raise ServiceClientError("A required service is unavailable", 503) from exc

def validate_user(user_id: str) -> dict:
    return _get_json(f"{USER_SERVICE_URL}/api/v1/users/{user_id}/validate")

def get_product(product_id: str) -> dict:
    return _get_json(f"{PRODUCT_SERVICE_URL}/api/v1/products/{product_id}")

def reserve_product(order_id: str, product_id: str, quantity: int, idempotency_key: str) -> dict:
    return _post_json(f"{PRODUCT_SERVICE_URL}/api/v1/inventory/reservations", {
        "order_id": order_id, "product_id": product_id,
        "quantity": quantity, "idempotency_key": idempotency_key,
    })

def confirm_reservation(reservation_id: str) -> dict:
    return _post_json(f"{PRODUCT_SERVICE_URL}/api/v1/inventory/reservations/{reservation_id}/confirm", {})

def compensate_reservation(reservation_id: str) -> dict:
    return _post_json(f"{PRODUCT_SERVICE_URL}/api/v1/inventory/reservations/{reservation_id}/compensate", {})
