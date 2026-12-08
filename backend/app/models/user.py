from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


DEFAULT_ROLE_PERMISSIONS = {
    "owner": {
        "view_dashboard": True,
        "manage_products": True,
        "manage_orders": True,
        "record_sales": True,
        "manage_inventory": True,
        "manage_production": True,
        "manage_expenses": True,
        "view_financials": True,
        "manage_employees": True,
        "view_reports": True,
        "export_reports": True,
        "use_ai_assistant": True,
        "ai_execute_actions": True,
        "view_activity_logs": True,
        "manage_settings": True,
    },
    "manager": {
        "view_dashboard": True,
        "manage_products": True,
        "manage_orders": True,
        "record_sales": True,
        "manage_inventory": True,
        "manage_production": True,
        "manage_expenses": True,
        "view_financials": True,
        "manage_employees": False,
        "view_reports": True,
        "export_reports": True,
        "use_ai_assistant": True,
        "ai_execute_actions": True,
        "view_activity_logs": True,
        "manage_settings": False,
    },
    "employee": {
        "view_dashboard": True,
        "manage_products": False,
        "manage_orders": True,
        "record_sales": True,
        "manage_inventory": True,
        "manage_production": True,
        "manage_expenses": False,
        "view_financials": False,
        "manage_employees": False,
        "view_reports": False,
        "export_reports": False,
        "use_ai_assistant": False,
        "ai_execute_actions": False,
        "view_activity_logs": False,
        "manage_settings": False,
    },
}


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(50), default="")
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(30), nullable=False, default="employee")  # owner, manager, employee
    job_title = db.Column(db.String(100), default="Bakery Staff")
    permissions = db.Column(db.JSON, default=dict)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    last_login_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    business = db.relationship("Business", backref=db.backref("users", lazy=True))

    def set_password(self, raw_password: str):
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def effective_permissions(self) -> dict:
        base = dict(DEFAULT_ROLE_PERMISSIONS.get(self.role, DEFAULT_ROLE_PERMISSIONS["employee"]))
        if self.role == "owner":
            return dict(DEFAULT_ROLE_PERMISSIONS["owner"])
        if isinstance(self.permissions, dict):
            base.update(self.permissions)
        return base

    def has_permission(self, permission_key: str) -> bool:
        if self.role == "owner":
            return True
        return bool(self.effective_permissions().get(permission_key, False))

    def to_dict(self):
        return {
            "id": self.id,
            "business_id": self.business_id,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "role": self.role,
            "job_title": self.job_title,
            "permissions": self.effective_permissions(),
            "is_active": self.is_active,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True, index=True)
    user_name = db.Column(db.String(120), nullable=False)
    user_role = db.Column(db.String(30), nullable=False)
    action = db.Column(db.String(120), nullable=False)
    entity_type = db.Column(db.String(60), nullable=False)
    entity_id = db.Column(db.Integer, nullable=True)
    summary = db.Column(db.String(400), nullable=False)
    details_json = db.Column(db.JSON, default=dict)
    ip_address = db.Column(db.String(60), default="")
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "user_name": self.user_name,
            "user_role": self.user_role,
            "action": self.action,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "summary": self.summary,
            "details": self.details_json or {},
            "ip_address": self.ip_address,
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
