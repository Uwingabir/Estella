from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Recipe(db.Model):
    __tablename__ = "recipes"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id"), unique=True, nullable=False)
    yield_quantity = db.Column(db.Integer, nullable=False, default=1)  # how many product units one batch makes
    instructions = db.Column(db.Text, default="")
    prep_time_minutes = db.Column(db.Integer, default=45)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    product = db.relationship("Product", backref=db.backref("recipe", uselist=False, lazy=True))
    items = db.relationship("RecipeItem", backref="recipe", lazy=True, cascade="all, delete-orphan")

    @property
    def estimated_batch_cost(self) -> float:
        total = 0.0
        for item in self.items:
            unit_cost = float(item.ingredient.unit_cost or 0) if item.ingredient else 0.0
            total += float(item.quantity_required or 0) * unit_cost
        return round(total, 2)

    @property
    def estimated_unit_cost(self) -> float:
        y = max(1, int(self.yield_quantity or 1))
        return round(self.estimated_batch_cost / y, 2)

    def to_dict(self):
        return {
            "id": self.id,
            "product_id": self.product_id,
            "product_name": self.product.name if self.product else "Unknown",
            "selling_price": round(float(self.product.selling_price or 0), 2) if self.product else 0.0,
            "yield_quantity": self.yield_quantity,
            "instructions": self.instructions,
            "prep_time_minutes": self.prep_time_minutes,
            "estimated_batch_cost": self.estimated_batch_cost,
            "estimated_unit_cost": self.estimated_unit_cost,
            "items": [i.to_dict() for i in self.items],
            "is_sample_data": self.is_sample_data,
        }


class RecipeItem(db.Model):
    __tablename__ = "recipe_items"

    id = db.Column(db.Integer, primary_key=True)
    recipe_id = db.Column(db.Integer, db.ForeignKey("recipes.id"), nullable=False, index=True)
    ingredient_id = db.Column(db.Integer, db.ForeignKey("ingredients.id"), nullable=False, index=True)
    quantity_required = db.Column(db.Float, nullable=False)  # in ingredient's base unit

    ingredient = db.relationship("Ingredient")

    def to_dict(self):
        unit_cost = float(self.ingredient.unit_cost or 0) if self.ingredient else 0.0
        return {
            "id": self.id,
            "ingredient_id": self.ingredient_id,
            "ingredient_name": self.ingredient.name if self.ingredient else "Unknown",
            "unit": self.ingredient.unit if self.ingredient else "",
            "quantity_required": round(float(self.quantity_required or 0), 4),
            "unit_cost": round(unit_cost, 4),
            "line_cost": round(float(self.quantity_required or 0) * unit_cost, 2),
        }


class ProductionBatch(db.Model):
    __tablename__ = "production_batches"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    batch_code = db.Column(db.String(40), unique=True, nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id"), nullable=False, index=True)
    planned_quantity = db.Column(db.Integer, nullable=False, default=1)
    produced_quantity = db.Column(db.Integer, nullable=False, default=0)
    waste_quantity = db.Column(db.Integer, nullable=False, default=0)
    waste_reason = db.Column(db.String(255), default="")

    ingredient_cost = db.Column(db.Float, nullable=False, default=0.0)
    waste_cost = db.Column(db.Float, nullable=False, default=0.0)
    status = db.Column(db.String(30), nullable=False, default="planned")  # planned, in_progress, completed, cancelled
    notes = db.Column(db.Text, default="")
    scheduled_for = db.Column(db.DateTime, default=utcnow, nullable=False)
    completed_at = db.Column(db.DateTime, nullable=True)
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    product = db.relationship("Product")
    recorded_by = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "batch_code": self.batch_code,
            "product_id": self.product_id,
            "product_name": self.product.name if self.product else "Unknown",
            "planned_quantity": self.planned_quantity,
            "produced_quantity": self.produced_quantity,
            "waste_quantity": self.waste_quantity,
            "waste_reason": self.waste_reason,
            "ingredient_cost": round(float(self.ingredient_cost or 0), 2),
            "waste_cost": round(float(self.waste_cost or 0), 2),
            "unit_production_cost": round(
                float(self.ingredient_cost or 0) / max(1, self.produced_quantity or self.planned_quantity), 2
            ),
            "status": self.status,
            "notes": self.notes,
            "scheduled_for": self.scheduled_for.isoformat() if self.scheduled_for else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
