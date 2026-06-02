from pathlib import Path

from flask import Blueprint, current_app, jsonify, render_template, request, send_file, send_from_directory, url_for

from .constants import SYGIC_ICON_FILES
from .services.conversion_service import (
    clear_upload_folder,
    convert_to_sygic,
    is_allowed_file,
    load_map_points,
    save_uploaded_file,
)

main_bp = Blueprint("main", __name__)


@main_bp.route("/")
def index():
    return send_file(Path(current_app.root_path).parent / "index.html")


@main_bp.route("/assets/<path:filename>")
def assets(filename: str):
    return send_from_directory(current_app.config["ASSETS_FOLDER"], filename)


@main_bp.route("/favicon.ico")
def favicon():
    return send_from_directory(current_app.config["ASSETS_FOLDER"] / "Logo-Icons", "sygic.png")


@main_bp.route("/convert", methods=["POST"])
def convert():
    file = request.files.get("file")
    if file is None or not file.filename:
        return jsonify({"message": "Aucun fichier reçu."}), 400

    if not is_allowed_file(file.filename, current_app.config["ALLOWED_EXTENSIONS"]):
        return jsonify({"message": "Fichier invalide. Seul un .txt est accepté."}), 400

    clear_upload_folder(current_app.config["UPLOAD_FOLDER"])
    input_path = save_uploaded_file(file, current_app.config["UPLOAD_FOLDER"])
    result = convert_to_sygic(input_path, current_app.config["UPLOAD_FOLDER"])

    if result is None:
        return jsonify({"message": "Aucun radar valide trouvé dans le fichier."}), 400

    output_dat, stats = result
    current_app.logger.info("Conversion success: %s", output_dat)

    # Enrich stats breakdown with icon_url
    for item in stats["breakdown"]:
        type_id = item["type_id"]
        icon_file = SYGIC_ICON_FILES.get(type_id, "0-RADAR_SYMBOL.png")
        item["icon_url"] = url_for("main.assets", filename=f"Sygic-Icons/{icon_file}")

    return jsonify({
        "message": "Conversion terminée. Le fichier est prêt au téléchargement.",
        "stats": stats
    })


@main_bp.route("/download")
def download():
    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    dat_path = upload_folder / "offlinespeedcams.dat"
    if not dat_path.exists():
        return jsonify({"message": "Aucun fichier disponible. Veuillez d'abord effectuer une conversion."}), 404
    return send_file(dat_path, as_attachment=True, download_name="offlinespeedcams.dat")


@main_bp.route("/view-map")
def view_map():
    points = load_map_points(current_app.config["UPLOAD_FOLDER"])
    icon_urls = {
        "0": url_for("main.assets", filename="Sygic-Icons/0-RADAR_SYMBOL.png"),
        "1": url_for("main.assets", filename="Sygic-Icons/1-RADAR_STATIC_SPEED.png"),
        "2": url_for("main.assets", filename="Sygic-Icons/2-RADAR_STATIC_RED_LIGHT.png"),
        "3": url_for("main.assets", filename="Sygic-Icons/3-RADAR_SEMIMOBILE_SPEED.png"),
        "4": url_for("main.assets", filename="Sygic-Icons/4-RADAR_STATIC_AVERAGE_SPEED.png"),
        "5": url_for("main.assets", filename="Sygic-Icons/5-RADAR_MOBILE_SPEED.png"),
        "6": url_for("main.assets", filename="Sygic-Icons/6-RADAR_STATIC_RED_LIGHT_SPEED.png"),
        "7": url_for("main.assets", filename="Sygic-Icons/7-RADAR_MOBILE_RED_LIGHT.png"),
        "8": url_for("main.assets", filename="Sygic-Icons/8-RADAR_MOBILE_AVERAGE_SPEED.png"),
        "9": url_for("main.assets", filename="Sygic-Icons/9-RADAR_FAV_COPS_PLACE.png"),
        "10": url_for("main.assets", filename="Sygic-Icons/10-RADAR_INFO_CAMERA.png"),
        "11": url_for("main.assets", filename="Sygic-Icons/11-RADAR_DANGEROUS_PLACE.png"),
        "12": url_for("main.assets", filename="Sygic-Icons/12-RADAR_CONGESTION.png"),
        "13": url_for("main.assets", filename="Sygic-Icons/13-RADAR_WEIGHT_CHECK.png"),
        "14": url_for("main.assets", filename="Sygic-Icons/14-RADAR_DISTANCE_CHECK.png"),
        "15": url_for("main.assets", filename="Sygic-Icons/15-RADAR_CLOSURE.png"),
        "16": url_for("main.assets", filename="Sygic-Icons/16-RADAR_SCHOOLZONE.png"),
    }
    return render_template("map.html", points=points, icon_urls=icon_urls)
