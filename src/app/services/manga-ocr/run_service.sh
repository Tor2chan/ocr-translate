#!/usr/bin/env bash
# Start the MangaOCR HTTP service used by the "ญี่ปุ่น (MangaOCR)" option.
# Usage: ./run_service.sh [--port 8000]
set -euo pipefail
cd "$(dirname "$0")"

PYTHON="${MANGA_OCR_PYTHON:-/home/sutthipongk/app/manga-ocr/.venv/bin/python}"
PORT="${PORT:-8000}"

exec "$PYTHON" -m uvicorn manga_ocr_service:app --host 127.0.0.1 --port "$PORT" "$@"
