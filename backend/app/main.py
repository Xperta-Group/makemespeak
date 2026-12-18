import logging
import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import make_url

from . import models  # noqa: F401  (regista as tabelas)
from .config import settings
from .database import Base, SessionLocal, engine
from .routers import admin, auth, learning, tts, tutor
from .seed import seed
from .services import assessment

logging.basicConfig(level=logging.INFO)


def _arrancar() -> None:
    db_url = make_url(settings.database_url)  # sem a password: só para os logs
    logging.info("Base de dados: %s em %s:%s", db_url.drivername, db_url.host or "-", db_url.port or "-")
    if (os.environ.get("VERCEL") or os.environ.get("MAKEMESPEAK_PRODUCTION")) and (
        settings.jwt_secret.startswith(("dev-secret", "muda-isto"))
        or settings.admin_password == "admin123"
    ):
        raise RuntimeError(
            "Online, a app não arranca com os valores de exemplo: define JWT_SECRET e "
            "ADMIN_PASSWORD (no .env do servidor)"
        )
    # Provisório: cria as tabelas no arranque. Mais tarde passamos a usar Alembic.
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    # Carregar o motor em segundo plano (o wav2vec2 demora alguns segundos), sem atrasar o arranque
    threading.Thread(target=assessment.warm_up, daemon=True).start()
    if settings.jwt_secret.startswith("dev-secret"):
        logging.warning("JWT_SECRET por definir: usa o .env antes de pôr a app online")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        _arrancar()
    except Exception as exc:
        # Numa só linha: no Vercel os tracebacks longos aparecem cortados nos logs
        logging.error("Arranque falhou (%s): %s", type(exc).__name__, exc)
        raise
    yield


app = FastAPI(title="MakeMeSpeak API", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth.router, learning.router, tutor.router, admin.router, tts.router):
    app.include_router(r)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
