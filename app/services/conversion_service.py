import json
import hashlib
import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import dropbox
from dropbox.exceptions import ApiError, AuthError
from dropbox.files import FileMetadata, WriteMode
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
    if output_dat.exists():
        output_dat.unlink()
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

    file_bytes = file_path.read_bytes()
    local_hash = hashlib.sha256(file_bytes).hexdigest()

    previous_metadata: Optional[FileMetadata] = None
    try:
        metadata = dbx.files_get_metadata(normalized_destination)
        if isinstance(metadata, FileMetadata):
            previous_metadata = metadata
    except ApiError as error:
        if not error.error.is_path() or not error.error.get_path().is_not_found():
            raise
    
    logger.info("Dropbox step: starting upload to %s", normalized_destination)
    if previous_metadata:
        logger.info(
            "Dropbox before upload | path=%s | rev=%s | size=%s | content_hash=%s | server_modified=%s",
            normalized_destination,
            previous_metadata.rev,
            previous_metadata.size,
            previous_metadata.content_hash,
            previous_metadata.server_modified,
        )
    else:
        logger.info("Dropbox before upload | path=%s | file not found (new upload)", normalized_destination)

    try:
        dbx.files_upload(
            file_bytes,
            normalized_destination,
            mode=WriteMode("overwrite"),
            client_modified=datetime.now(timezone.utc),
            mute=False,
            strict_conflict=False,
        )

        updated_metadata = dbx.files_get_metadata(normalized_destination)
        if isinstance(updated_metadata, FileMetadata):
            logger.info(
                "Dropbox after upload | path=%s | rev=%s | size=%s | content_hash=%s | server_modified=%s | local_sha256=%s",
                normalized_destination,
                updated_metadata.rev,
                updated_metadata.size,
                updated_metadata.content_hash,
                updated_metadata.server_modified,
                local_hash,
            )
            if previous_metadata and previous_metadata.rev == updated_metadata.rev:
                logger.warning(
                    "Dropbox overwrite check: revision unchanged for %s. If source content is identical, UI date may appear unchanged.",
                    normalized_destination,
                )
        dbx.check_user()
    except AuthError as error:
        logger.error("Dropbox auth failed: %s", error)
        raise ValueError(
            "Authentification Dropbox invalide/expirée. Configure DROPBOX_REFRESH_TOKEN + DROPBOX_APP_KEY + DROPBOX_APP_SECRET (recommandé), ou régénère DROPBOX_ACCESS_TOKEN."
        ) from error
    
    logger.info("Dropbox step: file updated/uploaded successfully to %s", normalized_destination)
    return normalized_destination
