#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Checking Python 3.11+ ..."
PYTHON_BIN="${PYTHON_BIN:-python3}"
"$PYTHON_BIN" -c 'import sys; assert sys.version_info >= (3, 10), "Python 3.10+ required (3.11 recommended)"'

if [ ! -d ".venv" ]; then
  echo "==> Creating virtualenv .venv ..."
  "$PYTHON_BIN" -m venv .venv
fi

# shellcheck disable=SC1091
source .venv/bin/activate
pip install --upgrade pip

echo "==> Installing PyTorch 2.8.x + TTS dependencies ..."
pip install "torch>=2.6,<2.9" "torchaudio>=2.6,<2.9"
pip install -r requirements.txt

if [ ! -d "engines/inflect_az" ]; then
  echo "==> Cloning HuseynliIlqar/Inflect_Micro_v2_Azerbaijan (AZ + EN) with Git LFS ..."
  git lfs install
  mkdir -p engines
  git clone --depth 1 https://github.com/HuseynliIlqar/Inflect_Micro_v2_Azerbaijan.git engines/inflect_az
  (cd engines/inflect_az && git lfs pull)
fi

echo ""
echo "Setup complete! Start the Neural TTS service with:"
echo "  source .venv/bin/activate && uvicorn server:app --host 127.0.0.1 --port 5050"
