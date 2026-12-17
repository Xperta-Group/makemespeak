"""Áudio de referência (SRS FR-30): a pronúncia correta de uma palavra ou frase.

Gerado com uma voz neural de português europeu e guardado em cache em disco:
cada texto só é sintetizado uma vez. Não é áudio dos utilizadores, é a voz de
referência, por isso pode ser guardado.

- Com AZURE_SPEECH_KEY no .env: Azure Speech (serviço oficial).
- Sem chave: edge-tts (a mesma voz, através do serviço de leitura do Edge).
  Serve para desenvolver sem chave, mas não é para produção.

Com `ipa` (ex.: ?text=é&ipa=ɛ) a voz diz esse som isolado (SSML <phoneme>), em vez de
ler o texto: é o que a unidade 1 usa para tocar só o som, sem palavra-exemplo.
Só funciona com Azure; o edge-tts não aceita SSML e lê apenas o texto.
"""
import hashlib
import unicodedata
import logging
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, Response

from ..config import settings

router = APIRouter(prefix="/api", tags=["áudio de referência"])
log = logging.getLogger(__name__)

CACHE = Path(settings.tts_cache_dir)
if not CACHE.is_absolute():
    CACHE = Path(__file__).resolve().parents[2] / CACHE


@router.get("/tts")
async def tts(
    text: str = Query(min_length=1, max_length=200),
    slow: bool = False,
    ipa: str | None = Query(default=None, max_length=20),
):
    text = text.strip()
    ipa = _clean_ipa(ipa)
    voice = settings.azure_speech_voice
    rate = "-30%" if slow else "-5%"
    key = hashlib.sha1(f"{voice}|{rate}|{text}|{ipa or ''}".encode()).hexdigest()
    path = CACHE / f"{key}.mp3"
    if not path.exists():
        try:
            if settings.azure_speech_key and settings.azure_speech_region:
                audio = await _azure(text, voice, rate, ipa)
            else:
                audio = await _edge(text, voice, rate)
        except HTTPException:
            raise
        except Exception as exc:  # sem internet, serviço indisponível, chave errada, etc.
            log.warning("Falha a gerar áudio de referência: %s", exc)
            raise HTTPException(503, "Não foi possível gerar o áudio de referência") from exc
        if not audio:
            raise HTTPException(503, "Não foi possível gerar o áudio de referência")
        try:
            CACHE.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
        except OSError as exc:  # disco só de leitura: devolver o áudio sem o guardar
            log.warning("Áudio de referência sem cache: %s", exc)
            return Response(audio, media_type="audio/mpeg", headers=_CACHE_HEADERS)
    return FileResponse(path, media_type="audio/mpeg", headers=_CACHE_HEADERS)


_CACHE_HEADERS = {"Cache-Control": "public, max-age=604800"}


def _clean_ipa(ipa: str | None) -> str | None:
    """Prepara o IPA para o <phoneme> da Azure:
    - NFD, porque só aceita o til combinante (ẽ → e + ◌̃), não as letras pré-compostas;
    - marca de tónica, porque sem ela alguns sons sozinhos saem em silêncio ou dão erro (ex.: /õ/);
      exceto o e mudo /ɨ/, que nunca é tónico e com a marca sai em silêncio."""
    ipa = unicodedata.normalize("NFD", (ipa or "").strip().strip("/"))
    if not ipa:
        return None
    return ipa if "ˈ" in ipa or ipa == "ɨ" else "ˈ" + ipa


async def _azure(text: str, voice: str, rate: str, ipa: str | None = None) -> bytes:
    import httpx

    lang = settings.azure_speech_language
    body = escape(text)
    if ipa:
        body = f"<phoneme alphabet='ipa' ph={quoteattr(ipa)}>{body}</phoneme>"
    ssml = (
        f"<speak version='1.0' xml:lang='{lang}'><voice name='{voice}'>"
        f"<prosody rate='{rate}'>{body}</prosody></voice></speak>"
    )
    # Só IPv4: no Docker, procurar o endereço IPv6 do Azure demora ~4 s e falha
    async with httpx.AsyncClient(timeout=20, transport=httpx.AsyncHTTPTransport(local_address="0.0.0.0")) as client:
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
