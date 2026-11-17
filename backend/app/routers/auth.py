"""Registo, login e conta (modo, tema)."""
import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Learner, Mode, Theme, Tutor, User
from ..security import create_token, current_user, hash_password, verify_password

router = APIRouter(prefix="/api", tags=["conta"])

_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sem 0/O e 1/I, que se confundem


class RegisterIn(BaseModel):
    display_name: str = Field(min_length=1, max_length=60)
    email: str = Field(max_length=100)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Email inválido")
        return v


class LoginIn(BaseModel):
    email: str
    password: str


class MeUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    active_mode: Mode | None = None
    theme: Theme | None = None


def me_dict(user: User) -> dict:
    return {
        "user_id": user.user_id,
        "email": user.email,
        "display_name": user.display_name,
        "is_admin": user.is_admin,
        "active_mode": user.active_mode.value,
        "theme": user.theme.value,
        "tutor_code": user.tutor.tutor_code if user.tutor else None,
        "current_level": user.learner.current_learning_level if user.learner else None,
    }


def _auth_response(user: User) -> dict:
    return {"token": create_token(user.user_id), "user": me_dict(user)}


@router.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(409, "Já existe uma conta com este email")
    user = User(email=body.email, password_hash=hash_password(body.password), display_name=body.display_name.strip())
    user.learner = Learner(current_learning_level=1)  # toda a gente começa como aprendiz
    db.add(user)
    db.commit()
    return _auth_response(user)


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email ou palavra-passe errados")
    return _auth_response(user)


@router.get("/me")
def get_me(user: User = Depends(current_user)):
    return me_dict(user)


@router.patch("/me")
def update_me(body: MeUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.display_name is not None:
        user.display_name = body.display_name.strip()
    if body.theme is not None:
        user.theme = body.theme
    if body.active_mode is not None:
        if body.active_mode == Mode.TUTOR and user.tutor is None:
            # Primeira vez em modo tutor: cria o perfil de tutor com um código único
            while True:
                code = "".join(secrets.choice(_CODE_CHARS) for _ in range(8))
                if db.scalar(select(Tutor).where(Tutor.tutor_code == code)) is None:
                    break
            user.tutor = Tutor(tutor_code=code)
        if body.active_mode == Mode.LEARNER and user.learner is None:
            user.learner = Learner(current_learning_level=1)
        user.active_mode = body.active_mode
    db.commit()
    return me_dict(user)
