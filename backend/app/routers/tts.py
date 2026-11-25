"""Áudio de referência (SRS FR-30): a pronúncia correta de uma palavra ou frase.

Gerado com uma voz neural de português europeu e guardado em cache em disco:
cada texto só é sintetizado uma vez. Não é áudio dos utilizadores, é a voz de
referência, por isso pode ser guardado.

- Com AZURE_SPEECH_KEY no .env: Azure Speech (serviço oficial).
- Sem chave: edge-tts (a mesma voz, através do serviço de leitura do Edge).
  Serve para desenvolver sem chave, mas não é para produção.
"""
import hashlib
import logging
from pathlib import Path
from xml.sax.saxutils import escape

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from ..config import settings

router = APIRouter(prefix="/api", tags=["áudio de referência"])
log = logging.getLogger(__name__)

CACHE = Path(settings.tts_cache_dir)
if not CACHE.is_absolute():
    CACHE = Path(__file__).resolve().parents[2] / CACHE


@router.get("/tts")
async def tts(text: str = Query(min_length=1, max_length=200), slow: bool = False):
    text = text.strip()
    voice = settings.azure_speech_voice
    rate = "-30%" if slow else "-5%"
    key = hashlib.sha1(f"{voice}|{rate}|{text}".encode()).hexdigest()
    path = CACHE / f"{key}.mp3"
    if not path.exists():
        try:
            if settings.azure_speech_key and settings.azure_speech_region:
                audio = await _azure(text, voice, rate)
            else:
                audio = await _edge(text, voice, rate)
        except HTTPException:
            raise
        except Exception as exc:  # sem internet, serviço indisponível, chave errada, etc.
            log.warning("Falha a gerar áudio de referência: %s", exc)
            raise HTTPException(503, "Não foi possível gerar o áudio de referência") from exc
        if not audio:
            raise HTTPException(503, "Não foi possível gerar o áudio de referência")
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(audio)
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=604800"})


async def _azure(text: str, voice: str, rate: str) -> bytes:
    import httpx

    lang = settings.azure_speech_language
    ssml = (
        f"<speak version='1.0' xml:lang='{lang}'><voice name='{voice}'>"
        f"<prosody rate='{rate}'>{escape(text)}</prosody></voice></speak>"
    )
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.post(
            f"https://{settings.azure_speech_region}.tts.speech.microsoft.com/cognitiveservices/v1",
            headers={
                "Ocp-Apim-Subscription-Key": settings.azure_speech_key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
                "User-Agent": "makemespeak",
            },
            content=ssml.encode(),
        )
    if r.status_code != 200:
        raise RuntimeError(f"Azure TTS respondeu {r.status_code}: {r.text[:200]}")
    return r.content


async def _edge(text: str, voice: str, rate: str) -> bytes:
    try:
        import edge_tts
    except ImportError as exc:
        raise HTTPException(503, "Sem AZURE_SPEECH_KEY e sem edge-tts instalado") from exc
    audio = bytearray()
    async for chunk in edge_tts.Communicate(text, voice, rate=rate).stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
    return bytes(audio)
