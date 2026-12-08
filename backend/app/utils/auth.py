from functools import wraps
from flask import jsonify, request, g
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity
from app.extensions import db
from app.models import User, ActivityLog


def get_current_user() -> User | None:
    if hasattr(g, "current_user") and g.current_user is not None:
        return g.current_user
    identity = get_jwt_identity()
    if not identity:
        return None
    user = db.session.get(User, int(identity))
    if user and user.is_active:
        g.current_user = user
        return user
    return None


def auth_required(permission: str | None = None, roles: list[str] | None = None):
    """Decorator enforcing JWT authentication + optional role/permission check."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = get_current_user()
            if not user:
                return jsonify({"error": "Invalid or deactivated user account"}), 401
            if roles and user.role not in roles:
                return jsonify({"error": "Insufficient role privileges for this action"}), 403
            if permission and not user.has_permission(permission):
                return jsonify({
                    "error": f"Permission '{permission}' is required. Contact the bakery owner."
                }), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def log_activity(
    user: User,
    action: str,
    entity_type: str,
    summary: str,
    entity_id: int | None = None,
    details: dict | None = None,
    is_sample_data: bool = False,
):
    ip = ""
    try:
        ip = request.headers.get("X-Forwarded-For", request.remote_addr or "")
    except RuntimeError:
        ip = "system"
    entry = ActivityLog(
        business_id=user.business_id,
        user_id=user.id,
        user_name=user.full_name,
        user_role=user.role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
        details_json=details or {},
        ip_address=ip[:60],
        is_sample_data=is_sample_data,
    )
    db.session.add(entry)
    return entry
