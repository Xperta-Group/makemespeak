"""Ponto de entrada da API no Vercel, que procura um `app` num ficheiro index.py.

Localmente e no Docker continua a usar-se `uvicorn app.main:app`.
"""
from app.main import app  # noqa: F401
