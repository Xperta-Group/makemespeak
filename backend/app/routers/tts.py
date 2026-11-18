"""Áudio de referência (SRS FR-30): a pronúncia correta de uma palavra ou frase.

Gerado com uma voz neural de português europeu (Microsoft Edge, através do pacote
edge-tts) e guardado em cache em disco: cada texto só é sintetizado uma vez.
Não é áudio dos utilizadores — é a voz de referência, por isso pode ser guardado.

Nota: o edge-tts usa o serviço de leitura em voz alta do Edge, sem chave. Para
produção, o mesmo pode ser feito com o Azure Speech (oficial, com as mesmas vozes).
"""
import hashlib
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api", tags=["áudio de referência"])
log = logging.getLogger(__name__)

VOICE = "pt-PT-RaquelNeural"
CACHE = Path(__file__).resolve().parents[2] / "tts_cache"


@router.get("/tts")
async def tts(text: str = Query(min_length=1, max_length=200), slow: bool = False):
    text = text.strip()
    rate = "-30%" if slow else "-5%"
    key = hashlib.sha1(f"{VOICE}|{rate}|{text}".encode()).hexdigest()
    path = CACHE / f"{key}.mp3"
    if not path.exists():
        try:
            import edge_tts
        except ImportError as exc:
            raise HTTPException(503, "Falta instalar o edge-tts: pip install -r requirements.txt") from exc
        CACHE.mkdir(exist_ok=True)
        audio = bytearray()
        try:
            async for chunk in edge_tts.Communicate(text, VOICE, rate=rate).stream():
                if chunk["type"] == "audio":
                    audio.extend(chunk["data"])
        except Exception as exc:  # sem internet, serviço indisponível, etc.
            log.warning("Falha a gerar áudio de referência: %s", exc)
            raise HTTPException(503, "Não foi possível gerar o áudio de referência") from exc
        if not audio:
            raise HTTPException(503, "Não foi possível gerar o áudio de referência")
        path.write_bytes(audio)
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=604800"})
