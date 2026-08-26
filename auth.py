"""
Authentication, session, and input-validation helpers.

Pulled out of api.py so both the FastAPI app and any future scripts can
reuse the same rules (e.g. a CLI admin tool).
"""
import os
import re
import uuid
from datetime import datetime, timedelta

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

import models
from database import get_db

# --- Core security config -------------------------------------------------
SECRET_KEY = os.getenv("JWT_SECRET_KEY", "globaltech_super_secret_key_2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

# --- Validation rules -------------------------------------------------------
# Reasonably strict but standards-compliant email pattern.
EMAIL_REGEX = re.compile(
    r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9]"
    r"(?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"
    r"(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$"
)

# At least 8 chars, 1 uppercase letter, 1 special character.
PASSWORD_MIN_LENGTH = 8
PASSWORD_SPECIAL_CHARS = r"""!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`"""
PASSWORD_REGEX = re.compile(
    r"^(?=.*[A-Z])(?=.*[" + PASSWORD_SPECIAL_CHARS + r"]).{" + str(PASSWORD_MIN_LENGTH) + r",}$"
)


def validate_email_format(email: str) -> None:
    if not email or not EMAIL_REGEX.match(email.strip()):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")


def validate_password_strength(password: str) -> None:
    if not password or len(password) < PASSWORD_MIN_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Password must be at least {PASSWORD_MIN_LENGTH} characters long.",
        )
    if not re.search(r"[A-Z]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one capital letter.")
    if not re.search(r"[" + PASSWORD_SPECIAL_CHARS + r"]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one special character.")


# --- Password hashing --------------------------------------------------------
def get_password_hash(password: str) -> str:
    return pwd_context.hash(password[:72])


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


# --- JWT + session management -----------------------------------------------
def create_access_token(user_email: str, db: Session, request: Request = None) -> str:
    """Issues a JWT AND records a UserSession row (jti) so it can be revoked later."""
    jti = uuid.uuid4().hex
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {"sub": user_email, "jti": jti, "exp": expire}
    token = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

    device_info = "Unknown device"
    ip_address = None
    if request is not None:
        device_info = request.headers.get("user-agent", "Unknown device")[:255]
        ip_address = request.client.host if request.client else None

    session_row = models.UserSession(
        user_email=user_email,
        jti=jti,
        device_info=device_info,
        ip_address=ip_address,
    )
    db.add(session_row)
    db.commit()
    return token


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> str:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        jti: str = payload.get("jti")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    # Honor revoked sessions (e.g. user hit "log out this device" elsewhere).
    if jti:
        session_row = db.query(models.UserSession).filter(models.UserSession.jti == jti).first()
        if session_row is None or session_row.revoked:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been revoked. Please log in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        session_row.last_active = datetime.utcnow()
        db.commit()

    return email


def get_current_admin(
    current_user: str = Depends(get_current_user), db: Session = Depends(get_db)
) -> models.User:
    user = db.query(models.User).filter(models.User.email == current_user).first()
    if not user or not user.is_admin:
        raise HTTPException(status_code=403, detail="Admin privileges required.")
    return user


def log_audit(db: Session, actor_email: str, action: str, target_email: str = None, details: str = None):
    entry = models.AuditLog(actor_email=actor_email, action=action, target_email=target_email, details=details)
    db.add(entry)
    db.commit()