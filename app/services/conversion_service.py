import json
import logging
import os
from pathlib import Path
from typing import List, Optional

import dropbox
from dropbox.exceptions import ApiError, AuthError
from dropbox.files import WriteMode
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from offlinespeedcams import igo2sygic, save_dat

from ..constants import IGO_TYPES


logger = logging.getLogger(__name__)


def is_allowed_file(filename: str, allowed_extensions: set[str]) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_extensions


def save_uploaded_file(file: FileStorage, upload_folder) -> Optional[str]:
    if not file:
        return None

    if not os.path.exists(upload_folder):
        os.makedirs(upload_folder)

    safe_name = secure_filename(file.filename)
    input_path = os.path.join(upload_folder, (safe_name or "input.txt"))
    file.save(input_path)
    return input_path


def convert_to_sygic(input_file, upload_folder) -> Optional[Path]:
    input_file = Path(input_file)
    upload_folder = Path(upload_folder)

    speedcams = igo2sygic([str(input_file)], IGO_TYPES, False)
    if not speedcams:
        return None

    map_data = [[s[0], s[1], s[2], s[3]] for s in speedcams]
    with (upload_folder / "map_points.json").open("w", encoding="utf-8") as map_file:
        json.dump(map_data, map_file, ensure_ascii=False)

    output_dat = upload_folder / "offlinespeedcams.dat"
    save_dat(speedcams, str(output_dat), "kmh", False)
    return output_dat


def load_map_points(upload_folder) -> List[list]:
    upload_folder = Path(upload_folder)
    json_path = upload_folder / "map_points.json"
    if not json_path.exists():
        return []

    with json_path.open("r", encoding="utf-8") as points_file:
        return json.load(points_file)


def _create_dropbox_client(
    access_token: Optional[str],
    refresh_token: Optional[str],
    app_key: Optional[str],
    app_secret: Optional[str],
) -> dropbox.Dropbox:
    if refresh_token:
        if not app_key:
            raise ValueError("Configuration Dropbox incomplète: DROPBOX_APP_KEY requis avec DROPBOX_REFRESH_TOKEN.")
        logger.info("Dropbox auth mode: refresh_token")
        return dropbox.Dropbox(
            oauth2_refresh_token=refresh_token,
            app_key=app_key,
            app_secret=app_secret,
        )

    if access_token:
        logger.info("Dropbox auth mode: access_token")
        return dropbox.Dropbox(access_token)

    raise ValueError("Configuration Dropbox manquante: ajoute DROPBOX_ACCESS_TOKEN ou DROPBOX_REFRESH_TOKEN.")


def upload_file_to_dropbox(
    file_path: Path,
    access_token: Optional[str],
    destination_path: str,
    refresh_token: Optional[str] = None,
    app_key: Optional[str] = None,
    app_secret: Optional[str] = None,
) -> str:

    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError("Le fichier à envoyer vers Dropbox est introuvable.")

    dbx = _create_dropbox_client(access_token, refresh_token, app_key, app_secret)
    normalized_destination = destination_path if destination_path.startswith("/") else f"/{destination_path}"
    
    logger.info("Dropbox step: starting upload to %s", normalized_destination)

    try:
        with file_path.open("rb") as f:
            dbx.files_upload(
                f.read(),
                normalized_destination,
                mode=WriteMode("overwrite"),
            )
        dbx.check_user()
    except AuthError as error:
        logger.error("Dropbox auth failed: %s", error)
        raise ValueError(
            "Authentification Dropbox invalide/expirée. Configure DROPBOX_REFRESH_TOKEN + DROPBOX_APP_KEY + DROPBOX_APP_SECRET (recommandé), ou régénère DROPBOX_ACCESS_TOKEN."
        ) from error
    
    logger.info("Dropbox step: file updated/uploaded successfully to %s", normalized_destination)
    return normalized_destination
