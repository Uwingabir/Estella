from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Ingredient(db.Model):
    __tablename__ = "ingredients"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    name = db.Column(db.String(140), nullable=False)
    category = db.Column(db.String(60), nullable=False, default="Baking")  # Baking, Dairy, Chocolate & Flavours, Packaging, Other
    unit = db.Column(db.String(30), nullable=False, default="kg")  # kg, g, liters, pcs, boxes, trays
    current_stock = db.Column(db.Float, nullable=False, default=0.0)
    reorder_level = db.Column(db.Float, nullable=False, default=5.0)
    unit_cost = db.Column(db.Float, nullable=False, default=0.0)  # weighted avg cost per unit
    supplier_name = db.Column(db.String(140), default="")
    supplier_contact = db.Column(db.String(80), default="")
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    @property
    def is_low_stock(self) -> bool:
        return float(self.current_stock or 0) <= float(self.reorder_level or 0)

    @property
    def stock_value(self) -> float:
        return round(float(self.current_stock or 0) * float(self.unit_cost or 0), 2)

    def to_dict(self):
        return {
            "id": self.id,
            "business_id": self.business_id,
            "name": self.name,
            "category": self.category,
            "unit": self.unit,
            "current_stock": round(float(self.current_stock or 0), 3),
            "reorder_level": round(float(self.reorder_level or 0), 3),
            "unit_cost": round(float(self.unit_cost or 0), 4),
            "stock_value": self.stock_value,
            "is_low_stock": self.is_low_stock,
            "supplier_name": self.supplier_name,
            "supplier_contact": self.supplier_contact,
            "is_sample_data": self.is_sample_data,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class InventoryPurchase(db.Model):
    """Records ingredient/supply purchases (cash outflow -> Inventory Asset, NOT double-counted as OPEX)."""
    __tablename__ = "inventory_purchases"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    ingredient_id = db.Column(db.Integer, db.ForeignKey("ingredients.id"), nullable=False, index=True)
    quantity = db.Column(db.Float, nullable=False)
    unit_cost = db.Column(db.Float, nullable=False)
    total_cost = db.Column(db.Float, nullable=False)
    supplier_name = db.Column(db.String(140), default="")
    payment_method = db.Column(db.String(40), default="cash")
    invoice_ref = db.Column(db.String(80), default="")
    notes = db.Column(db.String(255), default="")
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    purchased_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    ingredient = db.relationship("Ingredient")
    recorded_by = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "ingredient_id": self.ingredient_id,
            "ingredient_name": self.ingredient.name if self.ingredient else "Unknown",
            "unit": self.ingredient.unit if self.ingredient else "",
            "quantity": round(float(self.quantity or 0), 3),
            "unit_cost": round(float(self.unit_cost or 0), 4),
            "total_cost": round(float(self.total_cost or 0), 2),
            "supplier_name": self.supplier_name,
            "payment_method": self.payment_method,
            "invoice_ref": self.invoice_ref,
            "notes": self.notes,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "is_sample_data": self.is_sample_data,
            "purchased_at": self.purchased_at.isoformat() if self.purchased_at else None,
        }


class StockMovement(db.Model):
    __tablename__ = "stock_movements"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    ingredient_id = db.Column(db.Integer, db.ForeignKey("ingredients.id"), nullable=False, index=True)
    movement_type = db.Column(db.String(30), nullable=False)  # purchase, production_use, manual_use, waste, adjustment
    quantity_change = db.Column(db.Float, nullable=False)  # positive for inflow, negative for outflow
    unit_cost = db.Column(db.Float, nullable=False, default=0.0)
    balance_after = db.Column(db.Float, nullable=False, default=0.0)
    reason = db.Column(db.String(255), default="")
    reference_type = db.Column(db.String(40), default="")
    reference_id = db.Column(db.Integer, nullable=True)
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    ingredient = db.relationship("Ingredient")
    recorded_by = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "ingredient_id": self.ingredient_id,
            "ingredient_name": self.ingredient.name if self.ingredient else "Unknown",
            "unit": self.ingredient.unit if self.ingredient else "",
            "movement_type": self.movement_type,
            "quantity_change": round(float(self.quantity_change or 0), 3),
            "unit_cost": round(float(self.unit_cost or 0), 4),
            "balance_after": round(float(self.balance_after or 0), 3),
            "reason": self.reason,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
