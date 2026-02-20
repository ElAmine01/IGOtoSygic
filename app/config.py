import os
from pathlib import Path


class Config:
    BASE_DIR = Path(__file__).resolve().parent.parent
    UPLOAD_FOLDER = BASE_DIR / "uploads"
    ASSETS_FOLDER = BASE_DIR / "assets"
    ALLOWED_EXTENSIONS = {"txt"}
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
    DROPBOX_ACCESS_TOKEN = os.getenv("DROPBOX_ACCESS_TOKEN")
    DROPBOX_REFRESH_TOKEN = os.getenv("DROPBOX_REFRESH_TOKEN")
    DROPBOX_APP_KEY = os.getenv("DROPBOX_APP_KEY")
    DROPBOX_APP_SECRET = os.getenv("DROPBOX_APP_SECRET")
    DROPBOX_DESTINATION_PATH = os.getenv("DROPBOX_DESTINATION_PATH", "/SpeedCams/offlinespeedcams.dat")

    UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)
