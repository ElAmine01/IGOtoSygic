from flask import Blueprint, current_app, jsonify, render_template, request, send_from_directory, url_for

from .services.conversion_service import (
    convert_to_sygic,
    is_allowed_file,
    load_map_points,
    save_uploaded_file,
    upload_file_to_dropbox,
)

main_bp = Blueprint("main", __name__)


def _masked_value(raw_value: str | None) -> str:
    if not raw_value:
        return "missing"

    cleaned_value = raw_value.strip()
    length = len(cleaned_value)

    if length <= 8:
        return f"present(len={length})"

    return f"present(len={length}, sample={cleaned_value[:4]}...{cleaned_value[-4:]})"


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

    input_path = save_uploaded_file(file, current_app.config["UPLOAD_FOLDER"])
    output_dat = convert_to_sygic(input_path, current_app.config["UPLOAD_FOLDER"])

    if output_dat is None:
        return jsonify({"message": "Aucun radar valide trouvé dans le fichier."}), 400

    access_token = current_app.config.get("DROPBOX_ACCESS_TOKEN")
    refresh_token = current_app.config.get("DROPBOX_REFRESH_TOKEN")
    app_key = current_app.config.get("DROPBOX_APP_KEY")
    app_secret = current_app.config.get("DROPBOX_APP_SECRET")
    destination_path = current_app.config.get("DROPBOX_DESTINATION_PATH", "/SpeedCams/offlinespeedcams.dat")

    current_app.logger.info(
        "Dropbox config check | access_token=%s | refresh_token=%s | app_key=%s | app_secret=%s | destination=%s",
        _masked_value(access_token),
        _masked_value(refresh_token),
        _masked_value(app_key),
        _masked_value(app_secret),
        destination_path,
    )

    try:
        uploaded_path = upload_file_to_dropbox(
            output_dat,
            access_token,
            destination_path,
            refresh_token=refresh_token,
            app_key=app_key,
            app_secret=app_secret,
        )
    except ValueError as error:
        current_app.logger.error("Dropbox upload failed: %s", error)
        return jsonify({"message": str(error)}), 500
    except Exception as error:
        current_app.logger.exception("Dropbox upload failed: %s", error)
        return jsonify({"message": f"Échec de l'envoi Dropbox: {error}"}), 500

    current_app.logger.info("Dropbox upload success: %s", uploaded_path)

    return jsonify(
        {
            "message": "Conversion terminée et fichier envoyé sur Dropbox.",
            "dropbox_path": uploaded_path,
        }
    )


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
