from flask import Flask

from .config import Config
from .routes import main_bp


def create_app() -> Flask:
    app = Flask(
        __name__,
        template_folder=str(Config.BASE_DIR / "templates"),
        static_folder=str(Config.BASE_DIR / "static"),
        static_url_path="/static",
    )
    app.config.from_object(Config)
    app.register_blueprint(main_bp)
    return app
