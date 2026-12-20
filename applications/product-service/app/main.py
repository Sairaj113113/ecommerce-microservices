
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .database import Base, engine
from . import models  # noqa: F401
from .health import router as health_router
from .routes import inventory_router, products_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Product Service",
    version="1.0.0",
    description="Product catalog and inventory microservice",
    lifespan=lifespan,
)


# CORS configuration for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Controlled failure injection middleware
@app.middleware("http")
async def inject_product_service_failure(
    request: Request,
    call_next
):
    failure_enabled = (
        os.getenv("ENABLE_FAILURE_INJECTION", "false").lower()
        == "true"
    )

    if (
        failure_enabled
        and request.url.path.startswith("/api/v1/")
    ):
        return JSONResponse(
            status_code=503,
            content={
                "detail": "Simulated Product Service failure",
                "service": "product-service",
                "failure_type": "injected_unavailability",
            },
        )

    return await call_next(request)


# Register existing routers
app.include_router(health_router)
app.include_router(products_router)
app.include_router(inventory_router)
