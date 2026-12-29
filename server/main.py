import asyncio
import os
import sys
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.httpsredirect import HTTPSRedirectMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

try:
    from config import settings
except ModuleNotFoundError:
    sys.path.append(os.path.dirname(os.path.abspath(__file__)))
    from config import settings

from database import SessionLocal, engine
from models import Base, OutpassRequest, OutpassStatus, Student
from routers import analytics, auth, location, notifications, outpasses
from websocket_manager import manager

Base.metadata.create_all(bind=engine)


async def auto_expire_outpasses():
    """Every 5 minutes, expire active outpasses past their expected return time."""
    while True:
        await asyncio.sleep(300)
        try:
            db = SessionLocal()
            now = datetime.utcnow()
            expired = db.query(OutpassRequest).filter(
                OutpassRequest.status == OutpassStatus.ACTIVE,
                OutpassRequest.expected_return_time < now,
            ).all()
            for outpass in expired:
                if isinstance(type(outpass).status.type.enums[0], str):
                    outpass.status = OutpassStatus.EXPIRED.value
                else:
                    outpass.status = OutpassStatus.EXPIRED
                outpass.actual_return_time = now
                student = db.query(Student).filter(Student.id == outpass.student_id).first()
                if student:
                    asyncio.create_task(manager.broadcast_status_update(int(outpass.id), "expired", int(student.id)))
            if expired:
                db.commit()
                print(f"[Scheduler] Auto-expired {len(expired)} outpass(es)")
            db.close()
        except Exception as e:
            print(f"[Scheduler] Error in auto_expire job: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    expire_task = asyncio.create_task(auto_expire_outpasses())
    yield
    expire_task.cancel()
    try:
        await expire_task
    except asyncio.CancelledError:
        pass


def custom_rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": "Too many attempts. Please wait a moment."},
    )


TAGS_METADATA = [
    {"name": "Status", "description": "System Health & Monitoring endpoints."},
    {"name": "Authentication", "description": "Login, Registration, and Password Management."},
    {"name": "Students", "description": "Profile management and history access."},
    {"name": "Wardens", "description": "Administrative actions for approvals and rosters."},
    {"name": "Outpasses", "description": "Request submission, validation, and status updates."},
    {"name": "Location Tracking", "description": "Real-time location logging and active student monitoring."},
    {"name": "Analytics", "description": "Usage statistics and reporting data."},
    {"name": "Notifications", "description": "Web Push Notification subscription management."},
]

root_path = "/api" if os.environ.get("VERCEL") else ""

app = FastAPI(
    title="Outpass System API",
    description="Student Safety & Outpass Tracking System API",
    version=settings.api_version,
    summary="Student Safety & Outpass Management Platform",
    root_path=root_path,
    debug=settings.debug,
    lifespan=lifespan,
    openapi_tags=TAGS_METADATA,
)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, custom_rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

if not settings.debug:
    app.add_middleware(HTTPSRedirectMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(analytics.router)
app.include_router(outpasses.router)
app.include_router(location.router)
app.include_router(notifications.router)


@app.get("/", include_in_schema=False)
async def root():
    return RedirectResponse(url="/docs")


@app.get("/health", tags=["Status"])
async def health_check():
    return {"status": "healthy", "api": settings.api_title}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.host, port=settings.port, reload=settings.debug, app_dir=os.path.dirname(os.path.abspath(__file__)))
