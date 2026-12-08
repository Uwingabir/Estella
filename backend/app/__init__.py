import os
from pathlib import Path
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from app.config import Config
from app.extensions import db, jwt
from app.routes import ALL_BLUEPRINTS
from app.utils.seed import seed_initial_data


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    CORS(
        app,
        resources={r"/api/*": {"origins": "*"}},
        supports_credentials=False,
    )
    db.init_app(app)
    jwt.init_app(app)

    for bp in ALL_BLUEPRINTS:
        app.register_blueprint(bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "ok",
            "service": "Estella Bakery AI Management System",
            "database": "postgresql" if "postgresql" in app.config["SQLALCHEMY_DATABASE_URI"] else "sqlite",
        })

    # Serve built React frontend in single-container deployments (e.g. Railway / Docker)
    frontend_dist = Path(__file__).resolve().parent.parent / "frontend_dist"
    if frontend_dist.is_dir():
        @app.route("/", defaults={"path": ""})
        @app.route("/<path:path>")
        def serve_spa(path: str):
            if path.startswith("api/"):
                return jsonify({"error": "API endpoint not found"}), 404
            target = frontend_dist / path
            if path and target.is_file():
                return send_from_directory(str(frontend_dist), path)
            return send_from_directory(str(frontend_dist), "index.html")

    @jwt.unauthorized_loader
    def missing_token_callback(reason):
        return jsonify({"error": "Authentication required", "detail": reason}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(reason):
        return jsonify({"error": "Invalid session token", "detail": reason}), 401

    @jwt.expired_token_loader
    def expired_token_callback(_hdr, _payload):
        return jsonify({"error": "Session expired. Please sign in again."}), 401

    with app.app_context():
        db.create_all()
        if not app.config.get("TESTING"):
            seed_initial_data()

    return app
