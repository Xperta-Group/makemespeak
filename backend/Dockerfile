# API do MakeMeSpeak (FastAPI). Usado pelo docker-compose.yml na raiz.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

COPY requirements.txt requirements-engine.txt ./
RUN pip install -r requirements.txt

# Motor local wav2vec2 (opcional, ~1 GB): docker compose build --build-arg WITH_WAV2VEC2=true api
ARG WITH_WAV2VEC2=false
RUN if [ "$WITH_WAV2VEC2" = "true" ]; then \
      pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements-engine.txt; \
    fi

COPY app ./app

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
