import os
from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from .config import settings

_is_sqlite = settings.database_url.startswith("sqlite")
# No Vercel cada pedido pode correr numa instância nova, e o pooler do Supabase em modo
# transaction (porta 6543) não aceita prepared statements: não guardar ligações abertas
# (NullPool) e desligar os prepared statements do psycopg.
_serverless = bool(os.environ.get("VERCEL")) or ":6543/" in settings.database_url

if _is_sqlite:
    engine = create_engine(settings.database_url, connect_args={"check_same_thread": False})
elif _serverless:
    engine = create_engine(
        settings.database_url,
        poolclass=NullPool,
        connect_args={"prepare_threshold": None},
    )
else:
    engine = create_engine(settings.database_url)

if _is_sqlite:
    @event.listens_for(engine, "connect")
    def _sqlite_fk(dbapi_conn, _):  # o SQLite só respeita chaves estrangeiras com isto
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
