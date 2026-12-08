from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Customer(db.Model):
    __tablename__ = "customers"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    full_name = db.Column(db.String(140), nullable=False)
    phone = db.Column(db.String(50), nullable=False)
    email = db.Column(db.String(150), default="")
    address = db.Column(db.String(255), default="")
    notes = db.Column(db.Text, default="")
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    orders = db.relationship("CustomOrder", backref="customer", lazy=True, order_by="CustomOrder.created_at.desc()")

    def to_dict(self, include_orders: bool = False):
        total_orders = len(self.orders)
        total_spent = sum(float(o.amount_paid or 0) for o in self.orders if o.status != "cancelled")
        data = {
            "id": self.id,
            "business_id": self.business_id,
            "full_name": self.full_name,
            "phone": self.phone,
            "email": self.email,
            "address": self.address,
            "notes": self.notes,
            "total_orders": total_orders,
            "total_spent": round(total_spent, 2),
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_orders:
            data["orders"] = [o.to_dict() for o in self.orders]
        return data


class CustomOrder(db.Model):
    __tablename__ = "custom_orders"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    order_number = db.Column(db.String(40), unique=True, nullable=False, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("customers.id"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id"), nullable=True)
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)

    item_type = db.Column(db.String(60), nullable=False, default="Custom Cake")  # Custom Cake, Cupcake Box, Cookie Platter
    cake_size = db.Column(db.String(60), default="8 inch")
    flavour = db.Column(db.String(100), default="Vanilla Bean")
    design_details = db.Column(db.Text, default="")
    inscription = db.Column(db.String(200), default="")
    quantity = db.Column(db.Integer, nullable=False, default=1)
    special_instructions = db.Column(db.Text, default="")

    fulfillment_type = db.Column(db.String(30), nullable=False, default="collection")  # collection | delivery
    delivery_address = db.Column(db.String(255), default="")
    due_date = db.Column(db.DateTime, nullable=False, index=True)

    status = db.Column(db.String(30), nullable=False, default="pending", index=True)
    # pending | confirmed | in_production | ready | completed | cancelled

    total_price = db.Column(db.Float, nullable=False, default=0.0)
    estimated_cost = db.Column(db.Float, nullable=False, default=0.0)
    deposit_amount = db.Column(db.Float, nullable=False, default=0.0)
    amount_paid = db.Column(db.Float, nullable=False, default=0.0)

    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    product = db.relationship("Product")
    recorded_by = db.relationship("User")
    payments = db.relationship("OrderPayment", backref="order", lazy=True, cascade="all, delete-orphan")

    @property
    def balance_due(self) -> float:
        return round(max(0.0, float(self.total_price or 0) - float(self.amount_paid or 0)), 2)

    @property
    def payment_status(self) -> str:
        if self.amount_paid <= 0:
            return "unpaid"
        if self.amount_paid + 0.01 >= self.total_price:
            return "paid"
        return "partial"

    def to_dict(self):
        return {
            "id": self.id,
            "order_number": self.order_number,
            "customer_id": self.customer_id,
            "customer_name": self.customer.full_name if self.customer else "Unknown",
            "customer_phone": self.customer.phone if self.customer else "",
            "product_id": self.product_id,
            "product_name": self.product.name if self.product else None,
            "item_type": self.item_type,
            "cake_size": self.cake_size,
            "flavour": self.flavour,
            "design_details": self.design_details,
            "inscription": self.inscription,
            "quantity": self.quantity,
            "special_instructions": self.special_instructions,
            "fulfillment_type": self.fulfillment_type,
            "delivery_address": self.delivery_address,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "status": self.status,
            "total_price": round(float(self.total_price or 0), 2),
            "estimated_cost": round(float(self.estimated_cost or 0), 2),
            "deposit_amount": round(float(self.deposit_amount or 0), 2),
            "amount_paid": round(float(self.amount_paid or 0), 2),
            "balance_due": self.balance_due,
            "payment_status": self.payment_status,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "payments": [p.to_dict() for p in self.payments],
            "is_sample_data": self.is_sample_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class OrderPayment(db.Model):
    __tablename__ = "order_payments"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    order_id = db.Column(db.Integer, db.ForeignKey("custom_orders.id"), nullable=False, index=True)
    receipt_number = db.Column(db.String(40), unique=True, nullable=False)
    amount = db.Column(db.Float, nullable=False)
    payment_method = db.Column(db.String(40), nullable=False, default="cash")  # cash, mobile_money, bank_transfer, card, other
    payment_type = db.Column(db.String(30), nullable=False, default="deposit")  # deposit, installment, final
    reference = db.Column(db.String(100), default="")
    notes = db.Column(db.String(255), default="")
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_sample_data = db.Column(db.Boolean, default=False, nullable=False)
    paid_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    recorded_by = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "order_id": self.order_id,
            "receipt_number": self.receipt_number,
            "amount": round(float(self.amount or 0), 2),
            "payment_method": self.payment_method,
            "payment_type": self.payment_type,
            "reference": self.reference,
            "notes": self.notes,
            "recorded_by": self.recorded_by.full_name if self.recorded_by else "System",
            "is_sample_data": self.is_sample_data,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
        }
