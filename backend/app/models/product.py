from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ProductCategory(db.Model):
    __tablename__ = "product_categories"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(255), default="")
    display_order = db.Column(db.Integer, default=0)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "business_id": self.business_id,
            "name": self.name,
            "description": self.description,
            "display_order": self.display_order,
            "is_active": self.is_active,
        }


class Product(db.Model):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("product_categories.id"), nullable=False, index=True)
    name = db.Column(db.String(150), nullable=False)
    sku = db.Column(db.String(60), unique=True, nullable=True)
    description = db.Column(db.Text, default="")
    selling_price = db.Column(db.Float, nullable=False, default=0.0)
    unit_cost = db.Column(db.Float, nullable=False, default=0.0)
    stock_quantity = db.Column(db.Integer, nullable=False, default=0)
    low_stock_threshold = db.Column(db.Integer, nullable=False, default=5)
    image_url = db.Column(db.String(300), default="")
    is_available = db.Column(db.Boolean, default=True, nullable=False)
    is_customizable = db.Column(db.Boolean, default=False, nullable=False)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category = db.relationship("ProductCategory", backref=db.backref("products", lazy=True))

    @property
    def profit_margin_pct(self) -> float:
        if self.selling_price <= 0:
            return 0.0
        return round(((self.selling_price - self.unit_cost) / self.selling_price) * 100, 1)

    def to_dict(self):
        return {
            "id": self.id,
            "business_id": self.business_id,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else "Uncategorized",
            "name": self.name,
            "sku": self.sku,
            "description": self.description,
            "selling_price": round(float(self.selling_price or 0), 2),
            "unit_cost": round(float(self.unit_cost or 0), 2),
            "profit_margin_pct": self.profit_margin_pct,
            "stock_quantity": int(self.stock_quantity or 0),
            "low_stock_threshold": int(self.low_stock_threshold or 5),
            "image_url": self.image_url or "",
            "is_available": self.is_available,
            "is_customizable": self.is_customizable,
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
