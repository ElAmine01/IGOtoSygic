import os
from pathlib import Path


class Config:
    BASE_DIR = Path(__file__).resolve().parent.parent
    UPLOAD_FOLDER = BASE_DIR / "uploads"
    ASSETS_FOLDER = BASE_DIR / "assets"
    ALLOWED_EXTENSIONS = {"txt"}
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024

    UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)
