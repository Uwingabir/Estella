import uuid
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Customer, CustomOrder, OrderPayment, Product
from app.utils.auth import auth_required, get_current_user, log_activity

orders_bp = Blueprint("orders", __name__, url_prefix="/api")


def _parse_dt(val: str | None) -> datetime:
    if not val:
        return datetime.now(timezone.utc).replace(tzinfo=None)
    cleaned = val.replace("Z", "")
    return datetime.fromisoformat(cleaned)


# ---- CUSTOMERS ----

@orders_bp.route("/customers", methods=["GET"])
@auth_required()
def list_customers():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    search = (request.args.get("search") or "").strip().lower()
    q = Customer.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(Customer.is_sample_data.is_(False))
    customers = q.order_by(Customer.created_at.desc()).all()
    if search:
        customers = [
            c for c in customers
            if search in c.full_name.lower() or search in (c.phone or "").lower() or search in (c.email or "").lower()
        ]
    return jsonify({"customers": [c.to_dict(include_orders=False) for c in customers]})


@orders_bp.route("/customers/<int:customer_id>", methods=["GET"])
@auth_required()
def get_customer(customer_id: int):
    user = get_current_user()
    cust = Customer.query.filter_by(id=customer_id, business_id=user.business_id).first()
    if not cust:
        return jsonify({"error": "Customer not found"}), 404
    return jsonify({"customer": cust.to_dict(include_orders=True)})


@orders_bp.route("/customers", methods=["POST"])
@auth_required(permission="manage_orders")
def create_customer():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    if not full_name or not phone:
        return jsonify({"error": "Customer full name and phone number are required"}), 400
    cust = Customer(
        business_id=user.business_id,
        full_name=full_name,
        phone=phone,
        email=(data.get("email") or "").strip(),
        address=(data.get("address") or "").strip(),
        notes=(data.get("notes") or "").strip(),
        is_sample_data=False,
    )
    db.session.add(cust)
    db.session.flush()
    log_activity(user, "create_customer", "customer", f"Registered customer '{cust.full_name}' ({cust.phone})", cust.id)
    db.session.commit()
    return jsonify({"customer": cust.to_dict()}), 201


@orders_bp.route("/customers/<int:customer_id>", methods=["PUT"])
@auth_required(permission="manage_orders")
def update_customer(customer_id: int):
    user = get_current_user()
    cust = Customer.query.filter_by(id=customer_id, business_id=user.business_id).first()
    if not cust:
        return jsonify({"error": "Customer not found"}), 404
    data = request.get_json(silent=True) or {}
    for f in ("full_name", "phone", "email", "address", "notes"):
        if f in data:
            setattr(cust, f, str(data[f] or "").strip())
    log_activity(user, "update_customer", "customer", f"Updated customer '{cust.full_name}'", cust.id)
    db.session.commit()
    return jsonify({"customer": cust.to_dict()})


# ---- CUSTOM ORDERS ----

@orders_bp.route("/orders", methods=["GET"])
@auth_required()
def list_orders():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    status = request.args.get("status")
    search = (request.args.get("search") or "").strip().lower()

    q = CustomOrder.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(CustomOrder.is_sample_data.is_(False))
    if status and status != "all":
        q = q.filter_by(status=status)

    orders = q.order_by(CustomOrder.due_date.asc()).all()
    if search:
        orders = [
            o for o in orders
            if search in o.order_number.lower()
            or (o.customer and search in o.customer.full_name.lower())
            or search in (o.flavour or "").lower()
            or search in (o.design_details or "").lower()
        ]
    return jsonify({"orders": [o.to_dict() for o in orders]})


@orders_bp.route("/orders", methods=["POST"])
@auth_required(permission="manage_orders")
def create_order():
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    customer_id = data.get("customer_id")
    # Support inline quick customer creation
    if not customer_id and data.get("customer_name"):
        cust = Customer(
            business_id=user.business_id,
            full_name=str(data["customer_name"]).strip(),
            phone=str(data.get("customer_phone") or "N/A").strip(),
            email=str(data.get("customer_email") or "").strip(),
            address=str(data.get("delivery_address") or "").strip(),
            is_sample_data=False,
        )
        db.session.add(cust)
        db.session.flush()
        customer_id = cust.id

    if not customer_id:
        return jsonify({"error": "Customer is required for an order"}), 400

    total_price = float(data.get("total_price") or 0)
    if total_price <= 0:
        return jsonify({"error": "Total order price must be greater than 0"}), 400

    deposit_amount = max(0.0, float(data.get("deposit_amount") or 0))
    if deposit_amount > total_price:
        deposit_amount = total_price

    product_id = data.get("product_id")
    est_cost = data.get("estimated_cost")
    if est_cost is None or float(est_cost) <= 0:
        if product_id:
            prod = db.session.get(Product, int(product_id))
            est_cost = (prod.unit_cost * int(data.get("quantity") or 1)) if prod else total_price * 0.34
        else:
            est_cost = total_price * 0.34

    order_num = f"EST-ORD-{uuid.uuid4().hex[:6].upper()}"
    order = CustomOrder(
        business_id=user.business_id,
        order_number=order_num,
        customer_id=int(customer_id),
        product_id=int(product_id) if product_id else None,
        recorded_by_id=user.id,
        item_type=(data.get("item_type") or "Custom Cake").strip(),
        cake_size=(data.get("cake_size") or "8 inch").strip(),
        flavour=(data.get("flavour") or "Vanilla Bean").strip(),
        design_details=(data.get("design_details") or "").strip(),
        inscription=(data.get("inscription") or "").strip(),
        quantity=max(1, int(data.get("quantity") or 1)),
        special_instructions=(data.get("special_instructions") or "").strip(),
        fulfillment_type=(data.get("fulfillment_type") or "collection").strip(),
        delivery_address=(data.get("delivery_address") or "").strip(),
        due_date=_parse_dt(data.get("due_date")),
        status="confirmed" if deposit_amount > 0 else "pending",
        total_price=total_price,
        estimated_cost=round(float(est_cost), 2),
        deposit_amount=deposit_amount,
        amount_paid=deposit_amount,
        is_sample_data=False,
    )
    db.session.add(order)
    db.session.flush()

    if deposit_amount > 0:
        payment = OrderPayment(
            business_id=user.business_id,
            order_id=order.id,
            receipt_number=f"EST-OP-{uuid.uuid4().hex[:6].upper()}",
            amount=deposit_amount,
            payment_method=(data.get("payment_method") or "cash").strip(),
            payment_type="final" if deposit_amount >= total_price else "deposit",
            reference=(data.get("payment_reference") or "").strip(),
            notes="Initial order deposit",
            recorded_by_id=user.id,
            is_sample_data=False,
        )
        db.session.add(payment)

    log_activity(
        user,
        "create_order",
        "custom_order",
        f"Created order {order.order_number} ({order.flavour}, {order.cake_size}) for FRW {order.total_price:,.0f}",
        order.id,
    )
    db.session.commit()
    return jsonify({"order": order.to_dict()}), 201


@orders_bp.route("/orders/<int:order_id>", methods=["PUT"])
@auth_required(permission="manage_orders")
def update_order(order_id: int):
    user = get_current_user()
    order = CustomOrder.query.filter_by(id=order_id, business_id=user.business_id).first()
    if not order:
        return jsonify({"error": "Order not found"}), 404

    data = request.get_json(silent=True) or {}
    valid_statuses = {"pending", "confirmed", "in_production", "ready", "completed", "cancelled"}
    if "status" in data:
        if data["status"] not in valid_statuses:
            return jsonify({"error": "Invalid order status"}), 400
        order.status = data["status"]
    for f in ("item_type", "cake_size", "flavour", "design_details", "inscription", "special_instructions", "fulfillment_type", "delivery_address"):
        if f in data:
            setattr(order, f, str(data[f] or "").strip())
    if "quantity" in data:
        order.quantity = max(1, int(data["quantity"]))
    if "total_price" in data:
        order.total_price = float(data["total_price"])
    if "due_date" in data and data["due_date"]:
        order.due_date = _parse_dt(data["due_date"])

    log_activity(user, "update_order", "custom_order", f"Updated order {order.order_number} (status: {order.status})", order.id)
    db.session.commit()
    return jsonify({"order": order.to_dict()})


@orders_bp.route("/orders/<int:order_id>/payments", methods=["POST"])
@auth_required(permission="record_sales")
def record_order_payment(order_id: int):
    user = get_current_user()
    order = CustomOrder.query.filter_by(id=order_id, business_id=user.business_id).first()
    if not order:
        return jsonify({"error": "Order not found"}), 404

    data = request.get_json(silent=True) or {}
    amount = float(data.get("amount") or 0)
    if amount <= 0:
        return jsonify({"error": "Payment amount must be greater than 0"}), 400
    if amount > order.balance_due + 0.01:
        return jsonify({"error": f"Amount exceeds outstanding balance of FRW {order.balance_due:,.0f}"}), 400

    new_paid = round(float(order.amount_paid or 0) + amount, 2)
    payment_type = "final" if new_paid + 0.01 >= float(order.total_price or 0) else "installment"
    payment = OrderPayment(
        business_id=user.business_id,
        order_id=order.id,
        receipt_number=f"EST-OP-{uuid.uuid4().hex[:6].upper()}",
        amount=amount,
        payment_method=(data.get("payment_method") or "cash").strip(),
        payment_type=payment_type,
        reference=(data.get("reference") or "").strip(),
        notes=(data.get("notes") or "").strip(),
        recorded_by_id=user.id,
        is_sample_data=False,
    )
    order.amount_paid = new_paid
    if order.status == "pending":
        order.status = "confirmed"

    db.session.add(payment)
    db.session.flush()
    log_activity(
        user,
        "record_order_payment",
        "order_payment",
        f"Recorded FRW {amount:,.0f} ({payment.payment_method}) payment on order {order.order_number}",
        payment.id,
    )
    db.session.commit()
    return jsonify({"payment": payment.to_dict(), "order": order.to_dict()}), 201
