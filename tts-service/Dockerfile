FROM python:3.11-slim

WORKDIR /app

# System libraries for eSpeak NG (AZ/EN/TR), soundfile, and Git LFS weights
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    git-lfs \
    espeak-ng \
    libespeak-ng1 \
    libsndfile1 \
    curl \
    && git lfs install \
    && rm -rf /var/lib/apt/lists/*

# Install CPU PyTorch 2.8.x (for Inflect AZ @torch.jit.script and Silero RU)
ARG TORCH_INDEX_URL=https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir --index-url ${TORCH_INDEX_URL} "torch>=2.6,<2.9"

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Clone HuseynliIlqar/Inflect_Micro_v2_Azerbaijan with Git LFS weights (AZ checkpoint, ~37 MB)
RUN git clone --depth 1 https://github.com/HuseynliIlqar/Inflect_Micro_v2_Azerbaijan.git /app/engines/inflect_az \
    && cd /app/engines/inflect_az \
    && git lfs pull

COPY server.py ./

RUN mkdir -p /app/cache

ENV INFLECT_AZ_DIR=/app/engines/inflect_az \
    TTS_MODEL_CACHE_DIR=/app/cache \
    TTS_DEVICE=auto \
    TTS_ENABLED_LANGS=az,en,tr,ru \
    TTS_PRELOAD_LANGS=az,en,tr,ru

EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS http://127.0.0.1:5050/health >/dev/null || exit 1

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "5050", "--workers", "1"]
