# Self-Healing Cloud — Phase 1 E-commerce Microservices

This repository contains the first connected application for the **Autonomous Distributed Systems – Self-Healing Cloud** project.

It is **one e-commerce application made of three independently running FastAPI services**:

| Service | Port | Owns |
|---|---:|---|
| User Service | 8001 | Customer accounts and profiles (`user_db`) |
| Product Service | 8002 | Products, inventory and reservations (`product_db`) |
| Order Service | 8003 | Orders, order items and reservation references (`order_db`) |

Each service owns its database. The Order Service communicates with the User and Product Services over HTTP; it does not read their databases directly.

## Requirements

- Python 3.11 or newer (3.12 recommended)
- Docker Desktop with Docker Compose, or a local PostgreSQL server
- Git (optional)

## Quick start with Docker Compose

From this directory:

```bash
docker compose up --build
```

Wait until the services are healthy, then open:

- User API docs: http://localhost:8001/docs
- Product API docs: http://localhost:8002/docs
- Order API docs: http://localhost:8003/docs

Health endpoints:

- http://localhost:8001/health
- http://localhost:8002/health
- http://localhost:8003/health

Stop the stack:

```bash
docker compose down
```

Remove containers and database data (destructive):

```bash
docker compose down -v
```

## Local development without Docker

1. Install and start PostgreSQL.
2. Create three databases: `user_db`, `product_db`, `order_db`.
3. For each service, create a virtual environment, install its requirements and set `DATABASE_URL`.
4. Start each service in a separate terminal.

Example for User Service (PowerShell):

```powershell
cd applications/user-service
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL="postgresql+psycopg://app:app_password@localhost:5432/user_db"
uvicorn app.main:app --reload --port 8001
```

Repeat for Product Service (port 8002 and `product_db`) and Order Service (port 8003 and `order_db`). Set the Order Service URLs:

```powershell
$env:USER_SERVICE_URL="http://localhost:8001"
$env:PRODUCT_SERVICE_URL="http://localhost:8002"
```

For CMD, use `set DATABASE_URL=...` and `set USER_SERVICE_URL=...` instead of PowerShell's `$env:` syntax.

## Example end-to-end flow

1. Register a user using `POST /api/v1/users` on port 8001.
2. Create a product using `POST /api/v1/products` on port 8002.
3. Create an order using `POST /api/v1/orders` on port 8003. Supply the returned user and product UUIDs.
4. Check the order with `GET /api/v1/orders/{order_id}`.
5. Check product inventory with `GET /api/v1/products/{product_id}`.

A ready-to-run request collection is included at `docs/requests.http`.

## API contract summary

### User Service — `http://localhost:8001`

- `POST /api/v1/users` — register user
- `GET /api/v1/users/{user_id}` — retrieve user
- `PUT /api/v1/users/{user_id}` — update profile
- `GET /api/v1/users/{user_id}/validate` — internal user validation
- `GET /health` and `GET /ready`

### Product Service — `http://localhost:8002`

- `POST /api/v1/products` — create product and initial inventory
- `GET /api/v1/products` — list products
- `GET /api/v1/products/{product_id}` — product details and stock
- `PUT /api/v1/products/{product_id}` — update product
- `GET /api/v1/products/{product_id}/availability` — check stock
- `POST /api/v1/inventory/reservations` — reserve inventory
- `POST /api/v1/inventory/reservations/{reservation_id}/confirm` — confirm reservation
- `POST /api/v1/inventory/reservations/{reservation_id}/compensate` — release or reverse a reservation
- `GET /health` and `GET /ready`

### Order Service — `http://localhost:8003`

- `POST /api/v1/orders` — create order (requires `Idempotency-Key` header)
- `GET /api/v1/orders/{order_id}` — retrieve order
- `GET /api/v1/users/{user_id}/orders` — list a user's orders
- `POST /api/v1/orders/{order_id}/cancel` — cancel a confirmed order
- `GET /health` and `GET /ready`

## Order consistency and failure handling

Order creation is a small Saga-style workflow:

1. Validate the user through User Service.
2. Fetch product details through Product Service.
3. Create a `PENDING` order.
4. Reserve each product's stock in Product Service.
5. Persist reservation references in Order Service.
6. Confirm reservations.
7. Mark the order `CONFIRMED`.
8. If a step fails, call the Product Service compensation endpoint for reservations already created and mark the order `FAILED`.

The Product Service uses an atomic conditional database update to prevent overselling. The order endpoint requires an idempotency key so a client retry does not intentionally create a second order.

This is an educational prototype, not a production commerce system. A process crash between distributed steps can still require reconciliation; production systems would add a durable outbox, background reconciliation, authentication between services, stronger observability, migrations and more extensive concurrency tests.

## Important security note

This first milestone is for local development. The internal validation and inventory endpoints are not protected by service-to-service authentication yet. Do not expose these services publicly or use real customer data. Passwords are hashed with PBKDF2 and are never returned by the API, but production authentication, rate limiting, secret management and security review are still required.

## Tests

Install the service's requirements and run its tests from the service directory:

```bash
pytest -q
```

The included tests cover request validation and basic API behavior. Full integration tests require PostgreSQL and all three services to be running.

## Project boundaries

This ZIP implements **Phase 1 only**: the e-commerce microservices and their API/database integration. It does not yet include the Self-Healing Cloud incident manager, AI agents, monitoring stack or frontend dashboard. Those are later milestones.
