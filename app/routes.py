from pathlib import Path

from flask import Blueprint, current_app, jsonify, render_template, request, send_file, send_from_directory, url_for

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
    return render_template("index.html")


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
    output_dat = convert_to_sygic(input_path, current_app.config["UPLOAD_FOLDER"])

    if output_dat is None:
        return jsonify({"message": "Aucun radar valide trouvé dans le fichier."}), 400

    current_app.logger.info("Conversion success: %s", output_dat)
    return jsonify({"message": "Conversion terminée. Le fichier est prêt au téléchargement."})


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
        "UE37A": url_for("main.assets", filename="Sygic-Icons/0-RADAR_SYMBOL.png"),
        "UE37B": url_for("main.assets", filename="Sygic-Icons/1-RADAR_STATIC_SPEED.png"),
        "UE37C": url_for("main.assets", filename="Sygic-Icons/4-RADAR_STATIC_AVERAGE_SPEED.png"),
        "UE37D": url_for("main.assets", filename="Sygic-Icons/9-RADAR_FAV_COPS_PLACE.png"),
        "UE37E": url_for("main.assets", filename="Sygic-Icons/2-RADAR_STATIC_RED_LIGHT.png"),
        "UE37F": url_for("main.assets", filename="Sygic-Icons/12-RADAR_CONGESTION.png"),
        "UE02E": url_for("main.assets", filename="Sygic-Icons/16-RADAR_SCHOOLZONE.png"),
        "UE030": url_for("main.assets", filename="Sygic-Icons/15-RADAR_CLOSURE.png"),
    }
    return render_template("map.html", points=points, icon_urls=icon_urls)
