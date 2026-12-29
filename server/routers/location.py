import asyncio
import json
import traceback
from typing import List

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from auth import decode_token, get_current_user
from database import get_db
from models import LocationLog, OutpassRequest, OutpassStatus, Student, User, UserRole
from schemas import ActiveStudentLocation, LocationLogCreate, LocationLogResponse
from websocket_manager import manager

router = APIRouter()


def _latest_logs_map(db: Session, active_outpasses: list[OutpassRequest]) -> dict:
    if not active_outpasses:
        return {}
    outpass_ids = [o.id for o in active_outpasses]
    latest_subq = (
        db.query(func.max(LocationLog.id).label("max_id"))
        .filter(LocationLog.outpass_request_id.in_(outpass_ids))
        .group_by(LocationLog.outpass_request_id)
        .subquery()
    )
    latest_logs = db.query(LocationLog).filter(LocationLog.id.in_(latest_subq)).all()
    return {log.outpass_request_id: log for log in latest_logs}


@router.post("/location/{request_id}", response_model=LocationLogResponse, tags=["Location Tracking"], summary="Log GPS Location")
async def submit_location(
    request_id: int,
    location_data: LocationLogCreate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user["role"] != UserRole.STUDENT:
        raise HTTPException(status_code=403, detail="Only students can submit locations")
    student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
    outpass = db.query(OutpassRequest).filter(OutpassRequest.id == request_id).first()
    if not outpass or not student or outpass.student_id != student.id:
        raise HTTPException(status_code=404, detail="Outpass request not found or unauthorized")
    if outpass.status != OutpassStatus.ACTIVE:
        raise HTTPException(status_code=400, detail="Can only log location for ACTIVE outpasses")

    log = LocationLog(
        outpass_request_id=outpass.id,
        student_id=student.id,
        latitude=location_data.latitude,
        longitude=location_data.longitude,
        accuracy=location_data.accuracy,
        battery_level=location_data.battery_level,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    user = db.query(User).filter(User.id == student.user_id).first()
    asyncio.create_task(
        manager.broadcast_location_update(
            {
                "outpass_request_id": outpass.id,
                "student_db_id": student.id,
                "student_id": student.student_id,
                "student_name": f"{user.first_name} {user.last_name}",
                "destination": outpass.destination,
                "latitude": float(location_data.latitude),
                "longitude": float(location_data.longitude),
                "accuracy": float(location_data.accuracy) if location_data.accuracy else None,
                "battery_level": location_data.battery_level,
                "timestamp": log.timestamp.isoformat(),
                "departure_time": outpass.departure_time.isoformat(),
                "expected_return_time": outpass.expected_return_time.isoformat(),
            }
        )
    )
    return log


@router.get("/location/{request_id}/logs", response_model=List[LocationLogResponse], tags=["Location Tracking"], summary="Trip History")
async def get_location_logs(request_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    outpass = db.query(OutpassRequest).filter(OutpassRequest.id == request_id).first()
    if not outpass:
        raise HTTPException(status_code=404, detail="Outpass request not found")
    if current_user["role"] == UserRole.STUDENT:
        student = db.query(Student).filter(Student.user_id == current_user["user_id"]).first()
        if not student or outpass.student_id != student.id:
            raise HTTPException(status_code=403, detail="Not authorized")
    elif current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")
    return db.query(LocationLog).filter(LocationLog.outpass_request_id == request_id).order_by(LocationLog.timestamp.desc()).all()


@router.get("/location/student/{student_id}", response_model=LocationLogResponse, tags=["Location Tracking"])
async def get_latest_student_location(student_id: int, current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")
    log = db.query(LocationLog).filter(LocationLog.student_id == student_id).order_by(LocationLog.timestamp.desc()).first()
    if not log:
        raise HTTPException(status_code=404, detail="No location logs found for this student")
    return log


@router.get("/location/active-students", response_model=List[ActiveStudentLocation], tags=["Location Tracking"], summary="Live Map Data")
async def get_active_students_locations(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user["role"] != UserRole.WARDEN:
        raise HTTPException(status_code=403, detail="Not authorized")

    active_outpasses = (
        db.query(OutpassRequest)
        .filter(OutpassRequest.status == OutpassStatus.ACTIVE)
        .options(joinedload(OutpassRequest.student).joinedload(Student.user))
        .all()
    )
    logs_map = _latest_logs_map(db, active_outpasses)
    result = []
    for outpass in active_outpasses:
        latest_log = logs_map.get(outpass.id)
        student = outpass.student
        user = student.user
        result.append(
            ActiveStudentLocation(
                outpass_request_id=outpass.id,
                student_db_id=student.id,
                student_id=student.student_id,
                student_name=f"{user.first_name} {user.last_name}",
                destination=outpass.destination,
                latitude=latest_log.latitude if latest_log else 0.0,
                longitude=latest_log.longitude if latest_log else 0.0,
                accuracy=latest_log.accuracy if latest_log else None,
                battery_level=latest_log.battery_level if latest_log else None,
                timestamp=latest_log.timestamp if latest_log else outpass.departure_time,
                departure_time=outpass.departure_time,
                expected_return_time=outpass.expected_return_time,
            )
        )
    return result


@router.websocket("/ws/location/{token}")
async def websocket_endpoint(websocket: WebSocket, token: str, db: Session = Depends(get_db)):
    try:
        user_data = decode_token(token)
        user_id_str = user_data.get("sub")
        role = user_data.get("role")
        if not user_id_str:
            raise ValueError("Missing user ID")
        user_id = int(user_id_str)
    except Exception:
        await websocket.close(code=4001, reason="Invalid token")
        return

    if role != UserRole.WARDEN:
        await websocket.close(code=4003, reason="Unauthorized")
        return

    await manager.connect(websocket, user_id)
    try:
        active_outpasses = (
            db.query(OutpassRequest)
            .filter(OutpassRequest.status == OutpassStatus.ACTIVE)
            .options(joinedload(OutpassRequest.student).joinedload(Student.user))
            .all()
        )
        logs_map = _latest_logs_map(db, active_outpasses)
        payload = []
        for outpass in active_outpasses:
            latest_log = logs_map.get(outpass.id)
            student = outpass.student
            user = student.user
            payload.append(
                {
                    "outpass_request_id": outpass.id,
                    "student_db_id": student.id,
                    "student_id": student.student_id,
                    "student_name": f"{user.first_name} {user.last_name}",
                    "destination": outpass.destination,
                    "latitude": float(latest_log.latitude) if latest_log else 0.0,
                    "longitude": float(latest_log.longitude) if latest_log else 0.0,
                    "accuracy": float(latest_log.accuracy) if latest_log and latest_log.accuracy else None,
                    "battery_level": latest_log.battery_level if latest_log else None,
                    "timestamp": latest_log.timestamp.isoformat() if latest_log else outpass.departure_time.isoformat(),
                    "departure_time": outpass.departure_time.isoformat(),
                    "expected_return_time": outpass.expected_return_time.isoformat(),
                }
            )
        await manager.send_active_students(user_id, payload)

        while True:
            data = await websocket.receive_text()
            try:
                parsed = json.loads(data)
                if isinstance(parsed, dict) and parsed.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
            except json.JSONDecodeError:
                if data == "ping":
                    await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(user_id)
    except Exception as e:
        print(f"WebSocket error for user {user_id}: {e}")
        traceback.print_exc()
        manager.disconnect(user_id)
