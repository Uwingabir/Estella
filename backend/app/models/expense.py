from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


EXPENSE_CATEGORIES = [
    "rent",
    "electricity",
    "water",
    "salaries",
    "transportation",
    "packaging",
    "ingredient_purchase",
    "marketing",
    "maintenance",
    "other",
]


class Expense(db.Model):
    """
    Business expenses table.
    IMPORTANT ACCOUNTING GUARD:
    - Operating expenses (rent, electricity, water, salaries, transportation, packaging, marketing, maintenance, other)
      have counts_as_opex = True and are deducted from Gross Profit to compute Net Profit.
    - Ingredient purchases logged here (or auto-linked from InventoryPurchase) have counts_as_opex = False
      so ingredient costs are NEVER double-counted in both COGS and Operating Expenses!
    """
    __tablename__ = "expenses"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    category = db.Column(db.String(60), nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, default="")
    amount = db.Column(db.Float, nullable=False)
    payment_method = db.Column(db.String(40), nullable=False, default="cash")
    vendor = db.Column(db.String(140), default="")
    receipt_ref = db.Column(db.String(80), default="")
    counts_as_opex = db.Column(db.Boolean, nullable=False, default=True)
    linked_purchase_id = db.Column(db.Integer, db.ForeignKey("inventory_purchases.id"), nullable=True)
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    incurred_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    recorded_by = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "description": self.description,
            "amount": round(float(self.amount or 0), 2),
            "payment_method": self.payment_method,
            "vendor": self.vendor,
            "receipt_ref": self.receipt_ref,
            "counts_as_opex": self.counts_as_opex,
            "linked_purchase_id": self.linked_purchase_id,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "is_sample_data": self.is_sample_data,
            "incurred_at": self.incurred_at.isoformat() if self.incurred_at else None,
        }
