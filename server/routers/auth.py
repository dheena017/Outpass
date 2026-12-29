from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from auth import create_access_token, decode_token, get_current_user, get_password_hash, verify_password
from config import settings
from database import get_db
from models import Student, User, UserRole, Warden
from notifications_service import send_reset_email
from schemas import (
    LoginRequest,
    LoginResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    StudentCreate,
    StudentResponse,
    UserResponse,
    WardenCreate,
    WardenResponse,
)

limiter = Limiter(key_func=get_remote_address)
router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/token", summary="Swagger Authorization", include_in_schema=False)
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, str(user.password_hash)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not bool(user.is_active):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is disabled")

    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role},
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
    )
    return {"access_token": access_token, "token_type": "bearer"}


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="User Login",
    responses={
        401: {"description": "Incorrect email or password"},
        403: {"description": "Account is disabled or inactive"},
    },
)
@limiter.limit("5/minute")
async def login(request: Request, credentials: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()
    if not user or not verify_password(credentials.password, str(user.password_hash)):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not bool(user.is_active):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is disabled")

    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role},
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
    )
    return {"access_token": access_token, "token_type": "bearer", "user": UserResponse.model_validate(user)}


@router.post("/request-password-reset", summary="Forgot Password")
@limiter.limit("3/minute")
async def request_password_reset(request: Request, body: PasswordResetRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user:
        return {"message": "If an account exists, a reset link was generated."}

    reset_token = create_access_token(
        data={"sub": str(user.id), "type": "password_reset"},
        expires_delta=timedelta(minutes=15),
    )
    await send_reset_email(str(user.email), reset_token)
    return {
        "message": "If an account exists, a reset link was generated.",
        "reset_token": reset_token if not settings.mail_username else None,
    }


@router.post("/reset-password", summary="Confirm Reset")
@limiter.limit("5/minute")
async def reset_password(request: Request, body: PasswordResetConfirm, db: Session = Depends(get_db)):
    try:
        payload = decode_token(body.token)
        if payload.get("type") != "password_reset":
            raise HTTPException(status_code=400, detail="Invalid token type")
        sub = payload.get("sub")
        if not sub:
            raise HTTPException(status_code=400, detail="Invalid token subject")
        user_id = int(sub)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or expired token")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.password_hash = get_password_hash(body.new_password)
    db.commit()
    return {"message": "Password updated successfully"}


@router.post("/register-student", response_model=StudentResponse, summary="Register New Student")
@limiter.limit("3/minute")
async def register_student(request: Request, student_data: StudentCreate, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == student_data.email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")
    if db.query(User).filter(User.username == student_data.username).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username already taken")

    user = User(
        email=student_data.email,
        username=student_data.username,
        first_name=student_data.first_name,
        last_name=student_data.last_name,
        password_hash=get_password_hash(student_data.password),
        role=UserRole.STUDENT,
    )
    db.add(user)
    db.flush()

    student = Student(
        user_id=user.id,
        student_id=student_data.student_id,
        phone_number=student_data.phone_number,
        gender=student_data.gender,
        dorm_name=student_data.dorm_name,
        room_number=student_data.room_number,
        parent_contact=student_data.parent_contact,
        enrollment_year=student_data.enrollment_year,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return StudentResponse.model_validate(student)


@router.post("/register-warden", response_model=WardenResponse, summary="Register New Warden")
async def register_warden(warden_data: WardenCreate, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == warden_data.email).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    user = User(
        email=warden_data.email,
        username=warden_data.username,
        first_name=warden_data.first_name,
        last_name=warden_data.last_name,
        password_hash=get_password_hash(warden_data.password),
        role=UserRole.WARDEN,
    )
    db.add(user)
    db.flush()

    warden = Warden(
        user_id=user.id,
        warden_id=warden_data.warden_id,
        phone_number=warden_data.phone_number,
        department=warden_data.department,
        assigned_dorms=warden_data.assigned_dorms,
    )
    db.add(warden)
    db.commit()
    db.refresh(warden)
    return WardenResponse.model_validate(warden)


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == current_user["user_id"]).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return UserResponse.model_validate(user)
