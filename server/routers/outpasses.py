import asyncio
import csv
import io
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from starlette.responses import StreamingResponse

from auth import get_current_user
from database import get_db
from models import OutpassRequest, OutpassStatus, Student, User, UserRole, Warden
from notifications_service import send_web_push
from schemas import OutpassRequestCreate, OutpassRequestResponse, OutpassRequestUpdate
from websocket_manager import manager

router = APIRouter(prefix="/outpasses")


@router.get("/export-csv", tags=["Wardens"], summary="Generate Reports")
async def export_outpasses_csv(
    status_filter: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")

    query = (
        db.query(OutpassRequest, Student, User)
        .join(Student, OutpassRequest.student_id == Student.id)
        .join(User, Student.user_id == User.id)
    )
    if status_filter:
        try:
            query = query.filter(OutpassRequest.status == OutpassStatus(status_filter))
        except Exception:
            query = query.filter(OutpassRequest.status == status_filter)
    if start_date:
        try:
            query = query.filter(OutpassRequest.created_at >= datetime.strptime(start_date, "%Y-%m-%d"))
        except ValueError:
            pass
    if end_date:
        try:
            query = query.filter(OutpassRequest.created_at < datetime.strptime(end_date, "%Y-%m-%d") + timedelta(days=1))
        except ValueError:
            pass

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID", "Student Name", "Student ID", "Destination", "Status",
        "Departure Time", "Expected Return", "Actual Return",
        "Reason", "Rejection Reason", "Warden Notes", "Created At",
    ])
    for outpass, student, user in query.order_by(OutpassRequest.created_at.desc()).all():
        status_val = outpass.status.value if hasattr(outpass.status, "value") else str(outpass.status or "")
        writer.writerow([
            outpass.id, f"{user.first_name} {user.last_name}", student.student_id, outpass.destination,
            status_val, str(outpass.departure_time or ""), str(outpass.expected_return_time or ""),
            str(outpass.actual_return_time or ""), outpass.reason or "", outpass.rejection_reason or "",
            outpass.warden_notes or "", str(outpass.created_at or ""),
        ])

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=outpass_report.csv"},
    )


@router.get("/validate/{request_id}", tags=["Outpasses"], summary="Public QR Validator")
async def validate_outpass(request_id: int, db: Session = Depends(get_db)):
    outpass = db.query(OutpassRequest).filter(OutpassRequest.id == request_id).first()
    if not outpass:
        raise HTTPException(status_code=404, detail="Outpass not found")
    student = db.query(Student).filter(Student.id == outpass.student_id).first()
    user = db.query(User).filter(User.id == student.user_id).first() if student else None
    return {
        "id": outpass.id,
        "valid": outpass.status in [OutpassStatus.APPROVED, OutpassStatus.ACTIVE],
        "status": outpass.status.value if hasattr(outpass.status, "value") else str(outpass.status),
        "student_name": f"{user.first_name} {user.last_name}" if user else None,
        "student_id": student.student_id if student else None,
        "destination": outpass.destination,
        "departure_time": outpass.departure_time,
        "expected_return_time": outpass.expected_return_time,
    }


@router.post("/request", response_model=OutpassRequestResponse, tags=["Outpasses"], summary="Submit Leave Request")
async def create_outpass_request(
    request_data: OutpassRequestCreate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user["role"] != UserRole.STUDENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only students can request outpasses")
    student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found")
    if request_data.expected_return_time <= request_data.departure_time:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Expected return time must be after departure time")

    outpass = OutpassRequest(
        student_id=student.id,
        destination=request_data.destination,
        reason=request_data.reason,
        departure_time=request_data.departure_time,
        expected_return_time=request_data.expected_return_time,
        status=OutpassStatus.PENDING,
    )
    db.add(outpass)
    db.commit()
    db.refresh(outpass)
    return OutpassRequestResponse.model_validate(outpass)


@router.get("/my-requests", response_model=List[OutpassRequestResponse], tags=["Students"], summary="Get My History")
async def get_my_outpass_requests(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.STUDENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only students can view their requests")
    student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found")
    return db.query(OutpassRequest).filter(OutpassRequest.student_id == student.id).order_by(OutpassRequest.created_at.desc()).all()


@router.get("/pending", response_model=List[OutpassRequestResponse], tags=["Wardens"], summary="Pending Approvals")
async def get_pending_requests(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view pending requests")
    return db.query(OutpassRequest).filter(OutpassRequest.status == OutpassStatus.PENDING).order_by(OutpassRequest.created_at.asc()).all()


@router.get("/active", response_model=List[OutpassRequestResponse], tags=["Wardens"], summary="Active Roster")
async def get_active_outpasses(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")
    return db.query(OutpassRequest).filter(OutpassRequest.status == OutpassStatus.ACTIVE).order_by(OutpassRequest.departure_time.desc()).all()


@router.post("/expire-overdue", tags=["Wardens"])
async def expire_overdue_outpasses(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")
    now = datetime.utcnow()
    expired = db.query(OutpassRequest).filter(
        OutpassRequest.status == OutpassStatus.ACTIVE,
        OutpassRequest.expected_return_time < now,
    ).all()
    for outpass in expired:
        outpass.status = OutpassStatus.EXPIRED
        outpass.actual_return_time = now
        student = db.query(Student).filter(Student.id == outpass.student_id).first()
        if student:
            asyncio.create_task(manager.broadcast_status_update(outpass.id, "expired", student.student_id))
    if expired:
        db.commit()
    return {"message": f"Expired {len(expired)} overdue outpass(es)"}


@router.post("/bulk-action", tags=["Wardens"], summary="Bulk Approve/Reject")
async def bulk_outpass_action(action_data: dict, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")
    ids = action_data.get("ids", [])
    action = action_data.get("action")
    rejection_reason = action_data.get("rejection_reason", "Bulk rejected by warden")
    if not ids:
        raise HTTPException(status_code=400, detail="No request IDs provided")
    if action not in ["approved", "rejected"]:
        raise HTTPException(status_code=400, detail="Action must be 'approved' or 'rejected'")

    warden = db.query(Warden).filter(Warden.user_id == current_user["user_id"]).first()
    now = datetime.utcnow()
    success_ids, failed_ids = [], []
    for outpass_id in ids:
        outpass = db.query(OutpassRequest).filter(OutpassRequest.id == outpass_id, OutpassRequest.status == OutpassStatus.PENDING).first()
        if not outpass:
            failed_ids.append(outpass_id)
            continue
        if action == "approved":
            outpass.status = OutpassStatus.APPROVED
            outpass.approval_time = now
            if warden:
                outpass.approved_by = warden.id
        else:
            outpass.status = OutpassStatus.REJECTED
            outpass.rejection_reason = rejection_reason
        if action_data.get("warden_notes"):
            outpass.warden_notes = action_data["warden_notes"]
        success_ids.append(outpass_id)
    db.commit()
    return {"message": f"Processed {len(success_ids)} request(s)", "success": success_ids, "failed": failed_ids}


@router.patch("/{outpass_id}/status", response_model=OutpassRequestResponse, tags=["Outpasses"], summary="Update Status")
async def update_outpass_status(
    outpass_id: int,
    update_data: OutpassRequestUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outpass = db.query(OutpassRequest).filter(OutpassRequest.id == outpass_id).first()
    if not outpass:
        raise HTTPException(status_code=404, detail="Outpass request not found")

    allowed = False
    new_status_str = update_data.status
    if current_user["role"] == UserRole.WARDEN:
        allowed = True
    elif current_user["role"] == UserRole.STUDENT:
        student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
        if student and outpass.student_id == student.id:
            if (outpass.status == OutpassStatus.APPROVED and new_status_str == "active") or (
                outpass.status == OutpassStatus.ACTIVE and new_status_str == "closed"
            ):
                allowed = True
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to perform this status update")

    try:
        new_status = OutpassStatus(new_status_str)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid status: {new_status_str}")

    now_utc = datetime.utcnow()
    comparing_time = now_utc.replace(tzinfo=timezone.utc) if outpass.departure_time and outpass.departure_time.tzinfo is not None else now_utc
    if current_user["role"] == UserRole.STUDENT and outpass.departure_time and comparing_time < outpass.departure_time:
        msg = "Cannot start outpass before departure time" if new_status == OutpassStatus.ACTIVE else "Cannot return before departure time"
        if new_status in [OutpassStatus.ACTIVE, OutpassStatus.CLOSED]:
            raise HTTPException(status_code=400, detail=msg)

    outpass.status = new_status
    if new_status == OutpassStatus.APPROVED:
        outpass.approval_time = now_utc
        warden = db.query(Warden).filter(Warden.user_id == current_user["user_id"]).first()
        if warden:
            outpass.approved_by = warden.id
        if update_data.warden_notes:
            setattr(outpass, "warden_notes", update_data.warden_notes)
    elif new_status == OutpassStatus.REJECTED:
        setattr(outpass, "rejection_reason", update_data.rejection_reason)
        if update_data.warden_notes:
            setattr(outpass, "warden_notes", update_data.warden_notes)
    elif new_status == OutpassStatus.CLOSED:
        outpass.actual_return_time = now_utc

    db.commit()
    db.refresh(outpass)

    student = db.query(Student).filter(Student.id == outpass.student_id).first()
    if student:
        asyncio.create_task(manager.broadcast_status_update(outpass.id, new_status_str, student.student_id))
        if new_status in [OutpassStatus.APPROVED, OutpassStatus.REJECTED]:
            send_web_push(
                db,
                student.user_id,
                {
                    "title": f"Outpass {new_status_str.title()}",
                    "body": f"Your outpass to {outpass.destination} was {new_status_str}.",
                    "url": "/student",
                    "icon": "/pwa-192x192.png",
                },
            )
    return outpass


@router.get("/{outpass_id}", response_model=OutpassRequestResponse, tags=["Outpasses"])
async def get_outpass_request(outpass_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    outpass = db.query(OutpassRequest).filter(OutpassRequest.id == outpass_id).first()
    if not outpass:
        raise HTTPException(status_code=404, detail="Outpass request not found")
    if current_user["role"] == UserRole.STUDENT:
        student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
        if not student or outpass.student_id != student.id:
            raise HTTPException(status_code=403, detail="Not authorized to view this request")
    return outpass
