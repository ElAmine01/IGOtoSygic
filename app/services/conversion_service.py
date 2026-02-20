import json
from pathlib import Path
from typing import List, Optional

from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from offlinespeedcams import igo2sygic, save_dat

from ..constants import IGO_TYPES


def is_allowed_file(filename: str, allowed_extensions: set[str]) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_extensions


def save_uploaded_file(file: FileStorage, upload_folder: Path) -> Path:
    safe_name = secure_filename(file.filename or "")
    input_path = upload_folder / (safe_name or "input.txt")
    file.save(input_path)
    return input_path


def convert_to_sygic(input_file: Path, upload_folder: Path) -> Optional[Path]:
    speedcams = igo2sygic([str(input_file)], IGO_TYPES, False)
    if not speedcams:
        return None

    map_data = [[s[0], s[1], s[2], s[3]] for s in speedcams]
    with (upload_folder / "map_points.json").open("w", encoding="utf-8") as map_file:
        json.dump(map_data, map_file, ensure_ascii=False)

    output_dat = upload_folder / "offlinespeedcams.dat"
    save_dat(speedcams, str(output_dat), "kmh", False)
    return output_dat


def load_map_points(upload_folder: Path) -> List[list]:
    json_path = upload_folder / "map_points.json"
    if not json_path.exists():
        return []

    with json_path.open("r", encoding="utf-8") as points_file:
        return json.load(points_file)
