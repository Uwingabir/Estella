from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Business(db.Model):
    """Multi-tenant business entity (Estella Bakery first, extensible to other verticals)."""
    __tablename__ = "businesses"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    slug = db.Column(db.String(100), unique=True, nullable=False)
    business_type = db.Column(db.String(50), nullable=False, default="bakery")
    tagline = db.Column(db.String(200), default="Sweet Moments, Always")
    currency_code = db.Column(db.String(10), nullable=False, default="RWF")
    currency_symbol = db.Column(db.String(10), nullable=False, default="FRW ")
    phone = db.Column(db.String(50), default="")
    email = db.Column(db.String(120), default="")
    address = db.Column(db.String(255), default="")
    logo_url = db.Column(db.String(255), default="/estella-logo.jpg")
    settings_json = db.Column(db.JSON, default=dict)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "business_type": self.business_type,
            "tagline": self.tagline,
            "currency_code": self.currency_code,
            "currency_symbol": self.currency_symbol,
            "phone": self.phone,
            "email": self.email,
            "address": self.address,
            "logo_url": self.logo_url,
            "settings": self.settings_json or {},
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
