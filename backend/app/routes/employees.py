from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import User, ActivityLog, DEFAULT_ROLE_PERMISSIONS
from app.utils.auth import auth_required, get_current_user, log_activity

employees_bp = Blueprint("employees", __name__, url_prefix="/api/employees")


@employees_bp.route("", methods=["GET"])
@auth_required(permission="manage_employees")
def list_employees():
    user = get_current_user()
    users = User.query.filter_by(business_id=user.business_id).order_by(User.created_at.asc()).all()
    return jsonify({
        "employees": [u.to_dict() for u in users],
        "permission_templates": DEFAULT_ROLE_PERMISSIONS,
    })


@employees_bp.route("", methods=["POST"])
@auth_required(roles=["owner"])
def create_employee():
    owner = get_current_user()
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "employee").strip().lower()

    if not full_name or not email or len(password) < 6:
        return jsonify({"error": "Full name, valid email, and password (min 6 chars) are required"}), 400
    if role not in ("manager", "employee"):
        return jsonify({"error": "Role must be 'manager' or 'employee'"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists"}), 409

    base_perms = dict(DEFAULT_ROLE_PERMISSIONS[role])
    if isinstance(data.get("permissions"), dict):
        base_perms.update(data["permissions"])

    emp = User(
        business_id=owner.business_id,
        full_name=full_name,
        email=email,
        phone=(data.get("phone") or "").strip(),
        role=role,
        job_title=(data.get("job_title") or ("Operations Manager" if role == "manager" else "Bakery Associate")).strip(),
        permissions=base_perms,
        is_active=True,
    )
    emp.set_password(password)
    db.session.add(emp)
    db.session.flush()
    log_activity(owner, "create_employee", "user", f"Created {role} account for {emp.full_name} ({emp.email})", emp.id)
    db.session.commit()
    return jsonify({"employee": emp.to_dict()}), 201


@employees_bp.route("/<int:employee_id>", methods=["PUT"])
@auth_required(roles=["owner"])
def update_employee(employee_id: int):
    owner = get_current_user()
    emp = User.query.filter_by(id=employee_id, business_id=owner.business_id).first()
    if not emp:
        return jsonify({"error": "Employee not found"}), 404
    if emp.id == owner.id and request.json.get("is_active") is False:
        return jsonify({"error": "Owner account cannot deactivate itself"}), 400

    data = request.get_json(silent=True) or {}
    for f in ("full_name", "phone", "job_title"):
        if f in data:
            setattr(emp, f, str(data[f] or "").strip())
    if "role" in data and emp.role != "owner":
        if data["role"] in ("manager", "employee"):
            emp.role = data["role"]
    if "permissions" in data and isinstance(data["permissions"], dict) and emp.role != "owner":
        perms = dict(emp.effective_permissions())
        perms.update(data["permissions"])
        emp.permissions = perms
    if "is_active" in data and emp.role != "owner":
        emp.is_active = bool(data["is_active"])
    if data.get("password") and len(str(data["password"])) >= 6:
        emp.set_password(str(data["password"]))

    log_activity(owner, "update_employee", "user", f"Updated account & permissions for {emp.full_name}", emp.id)
    db.session.commit()
    return jsonify({"employee": emp.to_dict()})


@employees_bp.route("/activity-logs", methods=["GET"])
@auth_required(permission="view_activity_logs")
def list_activity_logs():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    user_id = request.args.get("user_id")
    entity_type = request.args.get("entity_type")
    limit = min(200, int(request.args.get("limit") or 80))

    q = ActivityLog.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(ActivityLog.is_sample_data.is_(False))
    if user_id:
        q = q.filter_by(user_id=int(user_id))
    if entity_type and entity_type != "all":
        q = q.filter_by(entity_type=entity_type)

    logs = q.order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return jsonify({"logs": [l.to_dict() for l in logs]})
