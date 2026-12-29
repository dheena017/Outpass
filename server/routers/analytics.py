from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import OutpassRequest, OutpassStatus, UserRole

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/warden", summary="Warden Dashboard Stats")
async def get_warden_analytics(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    """Aggregate analytics for the warden dashboard."""
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")

    all_requests = db.query(OutpassRequest).all()
    total = len(all_requests)
    approved = sum(1 for r in all_requests if r.status in [OutpassStatus.APPROVED, OutpassStatus.ACTIVE, OutpassStatus.CLOSED])
    rejected = sum(1 for r in all_requests if r.status == OutpassStatus.REJECTED)
    expired = sum(1 for r in all_requests if r.status == OutpassStatus.EXPIRED)
    active = sum(1 for r in all_requests if r.status == OutpassStatus.ACTIVE)
    pending = sum(1 for r in all_requests if r.status == OutpassStatus.PENDING)
    approval_rate = round((approved / total * 100), 1) if total else 0

    closed_with_times = [
        r for r in all_requests
        if r.status == OutpassStatus.CLOSED and r.actual_return_time is not None and r.departure_time is not None
    ]
    if closed_with_times:
        durations = [max(0, (r.actual_return_time - r.departure_time).total_seconds() / 3600) for r in closed_with_times]
        avg_duration_hours = round(sum(durations) / len(durations), 1)
    else:
        avg_duration_hours = 0

    dest_counts: dict[str, int] = {}
    for r in all_requests:
        dest = r.destination or "Unknown"
        dest_counts[dest] = dest_counts.get(dest, 0) + 1
    top_destinations = sorted(dest_counts.items(), key=lambda x: x[1], reverse=True)[:5]

    now = datetime.utcnow()
    daily_counts = {(now - timedelta(days=i)).strftime("%b %d"): 0 for i in range(13, -1, -1)}
    for r in all_requests:
        if r.created_at is not None:
            day = r.created_at.strftime("%b %d")
            if day in daily_counts:
                daily_counts[day] += 1

    hour_counts = [0] * 24
    for r in all_requests:
        if r.departure_time is not None:
            hour_counts[r.departure_time.hour] += 1

    return {
        "summary": {
            "total": total,
            "pending": pending,
            "active": active,
            "approved": approved,
            "rejected": rejected,
            "expired": expired,
            "approval_rate": approval_rate,
            "avg_duration_hours": avg_duration_hours,
        },
        "top_destinations": [{"name": d, "count": c} for d, c in top_destinations],
        "requests_by_day": [{"day": d, "count": c} for d, c in daily_counts.items()],
        "peak_hours": [{"hour": h, "count": hour_counts[h]} for h in range(24)],
    }
