import os
import logging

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

    gunicorn_logger = logging.getLogger("gunicorn.error")
    if gunicorn_logger.handlers:
        app.logger.handlers = gunicorn_logger.handlers
    app.logger.setLevel(gunicorn_logger.level or logging.INFO)

    app.register_blueprint(main_bp)
    return app
