# Phase 1 Architecture Notes

## Application boundary

One e-commerce application is implemented by three independently running services:

- User Service owns customer identity/profile data.
- Product Service owns product and inventory data.
- Order Service owns order and order-item data.

Each service has its own PostgreSQL database. The databases are hosted by one PostgreSQL container in the local Compose setup, but are separate databases with separate ownership. For stronger infrastructure isolation, they can later be moved to separate database instances.

## Request flow

```text
Client -> Order Service
           |-> User Service: validate user
           |<- user result
           |-> Product Service: get product/price
           |<- product details
           |-> Product Service: reserve stock
           |<- reservation ID
           |-> Order DB: persist pending order and reservation IDs
           |-> Product Service: confirm reservations
           |<- confirmation
           -> Order DB: mark CONFIRMED
```

If reservation or confirmation fails, Order Service attempts compensation using the reservation IDs it has already persisted. The order becomes FAILED if the workflow cannot complete.

## Consistency

This is a Saga-style orchestration performed by Order Service. It is not a distributed ACID transaction. The Product Service uses an atomic conditional update to reserve stock. Reservation confirmation and compensation are idempotent for the same reservation state.

## Failure considerations

- HTTP timeouts are configured for service-to-service calls.
- A retry of order creation must use the same `Idempotency-Key`.
- The order is persisted as PENDING before reservations begin.
- Reservation IDs are persisted after each successful reservation to make compensation possible.
- A process crash can leave a PENDING order; a later milestone should add a reconciliation worker/outbox.
- Internal endpoints are not authenticated in this local prototype. Keep it on a trusted development network.
