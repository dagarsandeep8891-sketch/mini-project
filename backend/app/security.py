import os, hashlib, hmac, secrets, datetime as dt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .database import get_db
from . import models

SECRET = os.getenv("SECRET_KEY", "dev-only-change-me-in-production-secret-key-32b")
ALGO = "HS256"
TOKEN_HOURS = 8
ITER = 120_000
VALID_ROLES = ("admin", "hod", "teacher", "student", "parent")
bearer = HTTPBearer(auto_error=False)


def hash_password(pw: str) -> str:
    salt = secrets.token_hex(8)
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), ITER).hex()
    return f"{salt}${h}"


def verify_password(pw: str, stored: str) -> bool:
    salt, h = stored.split("$")
    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), ITER).hex(), h)


def make_token(user: models.User) -> str:
    payload = {
        "sub": user.username,
        "role": user.role,
        "exp": dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=TOKEN_HOURS),
    }
    return jwt.encode(payload, SECRET, algorithm=ALGO)


def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer), db: Session = Depends(get_db)) -> models.User:
    if not cred:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        data = jwt.decode(cred.credentials, SECRET, algorithms=[ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please log in again")
    user = db.query(models.User).filter_by(username=data["sub"]).first()
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unknown user")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is disabled. Contact administrator.")
    return user


def require_roles(*roles):
    def dep(user: models.User = Depends(current_user)):
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have access to this resource")
        return user
    return dep


def assert_department_access(user: models.User, branch: str | None) -> None:
    """Enforce strict department-level isolation for HOD users."""
    if user.role == "hod":
        if not user.department:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "HOD account has no assigned department")
        if not branch or branch.strip().upper() != user.department.strip().upper():
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Access denied: HOD for {user.department} cannot access {branch or 'other'} department records",
            )


def verify_parent_access(user: models.User, student_id: str, db: Session) -> models.ParentStudentLink:
    """Enforce strict verified ParentStudentLink ownership for parent users."""
    if user.role != "parent":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Parent role required")
    link = (
        db.query(models.ParentStudentLink)
        .filter_by(parent_user_id=user.id, student_id=student_id, verified=True)
        .first()
    )
    if not link:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Access denied: no verified parent-student link exists for this student",
        )
    return link


staff = require_roles("admin", "teacher", "hod")
hod_or_admin = require_roles("admin", "hod")
admin_only = require_roles("admin")
parent_only = require_roles("parent")
