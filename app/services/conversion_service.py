import json
import logging
import os
import shutil
from collections import Counter
from pathlib import Path
from typing import List, Optional, Tuple

from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from offlinespeedcams import igo2sygic, save_dat

from ..constants import IGO_TYPES, SYGIC_TYPE_NAMES_FR


logger = logging.getLogger(__name__)


def is_allowed_file(filename: str, allowed_extensions: set[str]) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_extensions


def clear_upload_folder(upload_folder) -> None:
    upload_folder = Path(upload_folder)
    if upload_folder.exists():
        shutil.rmtree(upload_folder)
    upload_folder.mkdir(parents=True)


def save_uploaded_file(file: FileStorage, upload_folder) -> Optional[str]:
    if not file:
        return None

    if not os.path.exists(upload_folder):
        os.makedirs(upload_folder)

    safe_name = secure_filename(file.filename)
    input_path = os.path.join(upload_folder, (safe_name or "input.txt"))
    file.save(input_path)
    return input_path


def convert_to_sygic(input_file, upload_folder) -> Optional[Tuple[Path, dict]]:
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

    # Compute statistics
    counts = Counter(s[3] for s in speedcams)
    breakdown = []
    for type_id, count in sorted(counts.items()):
        name = SYGIC_TYPE_NAMES_FR.get(type_id, f"Type {type_id}")
        breakdown.append({
            "type_id": type_id,
            "name": name,
            "count": count
        })

    stats = {
        "total": len(speedcams),
        "breakdown": breakdown
    }

    return output_dat, stats


def load_map_points(upload_folder) -> List[list]:
    upload_folder = Path(upload_folder)
    json_path = upload_folder / "map_points.json"
    if not json_path.exists():
        return []

    with json_path.open("r", encoding="utf-8") as points_file:
        return json.load(points_file)



