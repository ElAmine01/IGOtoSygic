import json
import os
from pathlib import Path
from typing import List, Optional

import dropbox
from dropbox.files import WriteMode
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from offlinespeedcams import igo2sygic, save_dat

from ..constants import IGO_TYPES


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


def upload_file_to_dropbox(file_path: Path, access_token: str, destination_path: str) -> str:
    if not access_token:
        raise ValueError("Le token Dropbox est manquant.")

    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError("Le fichier à envoyer vers Dropbox est introuvable.")

    dbx = dropbox.Dropbox(access_token)
    normalized_destination = destination_path if destination_path.startswith("/") else f"/{destination_path}"

    with file_path.open("rb") as file_data:
        dbx.files_upload(file_data.read(), normalized_destination, mode=WriteMode("overwrite"))

    return normalized_destination
