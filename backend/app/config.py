from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./makemespeak.db"
    jwt_secret: str = "dev-secret-change-me-before-going-online!!"
    jwt_expire_days: int = 30
    cors_origins: list[str] = ["http://localhost:4200"]
    # Em desenvolvimento, aceitar também a app aberta no telemóvel pela rede local (192.168.x.x / 10.x.x.x)
    cors_origin_regex: str = r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?"

    assessment_engine: str = "wav2vec2"
    wav2vec2_model: str = "facebook/wav2vec2-xlsr-53-espeak-cv-ft"

    admin_email: str = "admin@makemespeak.pt"
    admin_password: str = "admin123"


settings = Settings()
