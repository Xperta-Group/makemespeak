import os

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./makemespeak.db"
    jwt_secret: str = "dev-secret-change-me-before-going-online!!"
    jwt_expire_days: int = 30
    cors_origins: list[str] = ["http://localhost:4200"]
    # Em desenvolvimento, aceitar também a app aberta no telemóvel pela rede local (192.168.x.x / 10.x.x.x)
    cors_origin_regex: str = r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?"

    # Motor de avaliação: "azure" (Azure Speech) ou "wav2vec2" (modelo local)
    assessment_engine: str = "azure"
    wav2vec2_model: str = "facebook/wav2vec2-xlsr-53-espeak-cv-ft"

    # Azure Speech: avaliação de pronúncia e voz de referência
    azure_speech_key: str = ""
    azure_speech_region: str = ""  # ex.: westeurope
    azure_speech_language: str = "pt-PT"
    azure_speech_voice: str = "pt-PT-RaquelNeural"
    azure_match_threshold: int = 60  # nota mínima (0–100) para um som contar como certo

    # No Vercel só a pasta /tmp aceita escrita (e é apagada quando a instância desliga)
    tts_cache_dir: str = "/tmp/tts_cache" if os.environ.get("VERCEL") else "tts_cache"

    admin_email: str = "admin@makemespeak.pt"
    admin_password: str = "admin123"

    @field_validator("database_url")
    @classmethod
    def _driver_psycopg(cls, url: str) -> str:
        """O Supabase e outros dão o endereço como postgresql:// ou postgres://; a API usa o psycopg 3."""
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


settings = Settings()
