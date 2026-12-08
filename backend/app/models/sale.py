from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Sale(db.Model):
    """Walk-in POS Sales (custom order payments live separately in OrderPayment to avoid double-counting)."""
    __tablename__ = "sales"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    receipt_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("customers.id"), nullable=True)
    customer_name = db.Column(db.String(140), default="Walk-in Customer")
    cashier_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)

    subtotal = db.Column(db.Float, nullable=False, default=0.0)
    discount_amount = db.Column(db.Float, nullable=False, default=0.0)
    total_amount = db.Column(db.Float, nullable=False, default=0.0)
    total_cost = db.Column(db.Float, nullable=False, default=0.0)

    payment_method = db.Column(db.String(40), nullable=False, default="cash")  # cash, mobile_money, bank_transfer, card, other
    payment_reference = db.Column(db.String(100), default="")
    notes = db.Column(db.String(300), default="")
    status = db.Column(db.String(20), nullable=False, default="completed")  # completed, refunded
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    sold_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    cashier = db.relationship("User")
    customer = db.relationship("Customer")
    items = db.relationship("SaleItem", backref="sale", lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "receipt_number": self.receipt_number,
            "customer_id": self.customer_id,
            "customer_name": self.customer.full_name if self.customer else (self.customer_name or "Walk-in Customer"),
            "cashier_id": self.cashier_id,
            "cashier_name": self.cashier.full_name if self.cashier else "System",
            "subtotal": round(float(self.subtotal or 0), 2),
            "discount_amount": round(float(self.discount_amount or 0), 2),
            "total_amount": round(float(self.total_amount or 0), 2),
            "total_cost": round(float(self.total_cost or 0), 2),
            "gross_profit": round(float(self.total_amount or 0) - float(self.total_cost or 0), 2),
            "payment_method": self.payment_method,
            "payment_reference": self.payment_reference,
            "notes": self.notes,
            "status": self.status,
            "items": [item.to_dict() for item in self.items],
            "is_sample_data": self.is_sample_data,
            "sold_at": self.sold_at.isoformat() if self.sold_at else None,
        }


class SaleItem(db.Model):
    __tablename__ = "sale_items"

    id = db.Column(db.Integer, primary_key=True)
    sale_id = db.Column(db.Integer, db.ForeignKey("sales.id"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id"), nullable=False, index=True)
    product_name = db.Column(db.String(150), nullable=False)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    unit_price = db.Column(db.Float, nullable=False, default=0.0)
    unit_cost = db.Column(db.Float, nullable=False, default=0.0)
    line_total = db.Column(db.Float, nullable=False, default=0.0)

    product = db.relationship("Product")

    def to_dict(self):
        return {
            "id": self.id,
            "product_id": self.product_id,
            "product_name": self.product_name,
            "quantity": self.quantity,
            "unit_price": round(float(self.unit_price or 0), 2),
            "unit_cost": round(float(self.unit_cost or 0), 2),
            "line_total": round(float(self.line_total or 0), 2),
        }
