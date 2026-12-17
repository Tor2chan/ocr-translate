"""Small HTTP service that exposes MangaOCR to the Angular app.

Run from the repository root:
    .venv/bin/python -m uvicorn manga_ocr_service:app --port 8000
"""

import io
import os
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path

import PIL.Image
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from manga_ocr import MangaOcr

_model = None
_lock = threading.Lock()


def model_path() -> str:
    """Use a bundled model when packaged, otherwise the HuggingFace model name."""
    env_path = os.environ.get("MANGA_OCR_MODEL")
    if env_path:
        return env_path
    if getattr(sys, "frozen", False):
        base = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        bundled = base / "model"
        if bundled.exists():
            return str(bundled)
    return "kha-white/manga-ocr-base"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _model
    _model = MangaOcr(model_path())
    print("MANGA_OCR_SERVICE_READY", flush=True)
    yield
    _model = None


app = FastAPI(title="MangaOCR service", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": _model is not None}


@app.post("/ocr")
async def ocr(file: UploadFile = File(...)):
    data = await file.read()
    try:
        image = PIL.Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="invalid image") from exc

    with _lock:
        if _model is None:
            raise HTTPException(status_code=503, detail="model not loaded")
        text = _model(image)

    return {"text": text}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=os.environ.get("MANGA_OCR_HOST", "127.0.0.1"),
        port=int(os.environ.get("MANGA_OCR_PORT", "8000")),
    )
