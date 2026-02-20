import os

from flask import Flask

from .config import Config
from .routes import main_bp


def create_app() -> Flask:
    root_path = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

    app = Flask(
        __name__,
        template_folder=os.path.join(root_path, "templates"),
        static_folder=os.path.join(root_path, "static"),
        static_url_path="/static",
    )
    app.config.from_object(Config)
    app.config["UPLOAD_FOLDER"] = os.path.join(root_path, "uploads")
    app.register_blueprint(main_bp)
    return app
