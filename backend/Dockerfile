# API do MakeMeSpeak (FastAPI). Usado pelo docker-compose.yml na raiz.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    HF_HOME=/opt/huggingface
WORKDIR /app

COPY requirements.txt requirements-engine.txt ./
RUN pip install -r requirements.txt

# Motor local wav2vec2 (opcional, ~1 GB): docker compose build --build-arg WITH_WAV2VEC2=true api
ARG WITH_WAV2VEC2=false
RUN if [ "$WITH_WAV2VEC2" = "true" ]; then \
      pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements-engine.txt; \
    fi

# Servidor: descarregar já o modelo (~1,2 GB) para dentro da imagem, para a API não depender
# do Hugging Face quando arranca (docker-compose.prod.yml). Localmente fica como antes:
# o modelo é descarregado no 1.º arranque para o volume apidata.
ARG BAKE_MODEL=false
ARG WAV2VEC2_MODEL=facebook/wav2vec2-xlsr-53-espeak-cv-ft
RUN if [ "$WITH_WAV2VEC2" = "true" ] && [ "$BAKE_MODEL" = "true" ]; then \
      python -c "import sys; from transformers import Wav2Vec2FeatureExtractor as E, Wav2Vec2ForCTC as M, Wav2Vec2PhonemeCTCTokenizer as T; m=sys.argv[1]; E.from_pretrained(m); T.from_pretrained(m, do_phonemize=False); M.from_pretrained(m)" "$WAV2VEC2_MODEL"; \
    fi

COPY app ./app

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
