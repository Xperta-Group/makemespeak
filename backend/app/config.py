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
    # Carregar o modelo logo no arranque (a 1.ª avaliação deixa de demorar minutos)
    wav2vec2_preload: bool = True
    # Versão mais leve do modelo (int8): ~2x mais rápida no CPU, um pouco menos precisa
    wav2vec2_quantize: bool = False
    # Quão perto tem de estar o som esperado do som mais provável para contar como certo
    # (log da razão de probabilidades; -1.0 ≈ pelo menos 37 % da probabilidade do melhor)
    gop_threshold: float = -1.0
    # …e o modelo tem de ter pelo menos esta certeza (0–1) de que o som esperado lá está
    gop_min_prob: float = 0.3

    admin_email: str = "admin@makemespeak.pt"
    admin_password: str = "admin123"


settings = Settings()
