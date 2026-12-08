import uuid
from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Sale, SaleItem, Product, OrderPayment
from app.utils.auth import auth_required, get_current_user, log_activity
from app.utils.finance import get_period_range

sales_bp = Blueprint("sales", __name__, url_prefix="/api/sales")


@sales_bp.route("", methods=["GET"])
@auth_required()
def list_sales():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    period = request.args.get("period", "month")
    payment_method = request.args.get("payment_method")
    start, end = get_period_range(period, request.args.get("start_date"), request.args.get("end_date"))

    q = Sale.query.filter(
        Sale.business_id == user.business_id,
        Sale.sold_at >= start,
        Sale.sold_at < end,
    )
    if not include_sample:
        q = q.filter(Sale.is_sample_data.is_(False))
    if payment_method and payment_method != "all":
        q = q.filter_by(payment_method=payment_method)

    sales = q.order_by(Sale.sold_at.desc()).all()

    # Also return order payments in same period so cashier/owner sees full payment ledger
    op_q = OrderPayment.query.filter(
        OrderPayment.business_id == user.business_id,
        OrderPayment.paid_at >= start,
        OrderPayment.paid_at < end,
    )
    if not include_sample:
        op_q = op_q.filter(OrderPayment.is_sample_data.is_(False))
    if payment_method and payment_method != "all":
        op_q = op_q.filter_by(payment_method=payment_method)
    order_payments = op_q.order_by(OrderPayment.paid_at.desc()).all()

    return jsonify({
        "sales": [s.to_dict() for s in sales],
        "order_payments": [
            {
                **p.to_dict(),
                "order_number": p.order.order_number if p.order else "",
                "customer_name": p.order.customer.full_name if p.order and p.order.customer else "Customer",
            }
            for p in order_payments
        ],
    })


@sales_bp.route("", methods=["POST"])
@auth_required(permission="record_sales")
def create_sale():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    items = data.get("items") or []
    if not items:
        return jsonify({"error": "At least one product item is required to record a sale"}), 400

    discount_amount = max(0.0, float(data.get("discount_amount") or 0))
    payment_method = (data.get("payment_method") or "cash").strip()

    sale = Sale(
        business_id=user.business_id,
        receipt_number=f"EST-S{uuid.uuid4().hex[:6].upper()}",
        customer_id=data.get("customer_id"),
        customer_name=(data.get("customer_name") or "Walk-in Customer").strip(),
        cashier_id=user.id,
        payment_method=payment_method,
        payment_reference=(data.get("payment_reference") or "").strip(),
        notes=(data.get("notes") or "").strip(),
        status="completed",
        is_sample_data=False,
    )
    db.session.add(sale)
    db.session.flush()

    subtotal = 0.0
    total_cost = 0.0
    for row in items:
        prod_id = int(row.get("product_id"))
        qty = max(1, int(row.get("quantity") or 1))
        prod = Product.query.filter_by(id=prod_id, business_id=user.business_id).first()
        if not prod:
            db.session.rollback()
            return jsonify({"error": f"Product #{prod_id} not found"}), 404

        unit_price = float(row.get("unit_price") if row.get("unit_price") is not None else prod.selling_price)
        unit_cost = float(prod.unit_cost or 0)
        line_total = round(unit_price * qty, 2)
        subtotal += line_total
        total_cost += round(unit_cost * qty, 2)

        # Deduct finished goods stock cleanly (floor at 0)
        prod.stock_quantity = max(0, int(prod.stock_quantity or 0) - qty)

        db.session.add(
            SaleItem(
                sale_id=sale.id,
                product_id=prod.id,
                product_name=prod.name,
                quantity=qty,
                unit_price=unit_price,
                unit_cost=unit_cost,
                line_total=line_total,
            )
        )

    if discount_amount > subtotal:
        discount_amount = subtotal
    sale.subtotal = round(subtotal, 2)
    sale.discount_amount = round(discount_amount, 2)
    sale.total_amount = round(subtotal - discount_amount, 2)
    sale.total_cost = round(total_cost, 2)

    log_activity(
        user,
        "record_sale",
        "sale",
        f"Recorded POS sale {sale.receipt_number} (FRW {sale.total_amount:,.0f} via {payment_method})",
        sale.id,
    )
    db.session.commit()
    return jsonify({"sale": sale.to_dict()}), 201


@sales_bp.route("/<int:sale_id>/refund", methods=["POST"])
@auth_required(roles=["owner", "manager"])
def refund_sale(sale_id: int):
    user = get_current_user()
    sale = Sale.query.filter_by(id=sale_id, business_id=user.business_id).first()
    if not sale:
        return jsonify({"error": "Sale not found"}), 404
    if sale.status == "refunded":
        return jsonify({"error": "Sale is already refunded"}), 400
    sale.status = "refunded"
    for item in sale.items:
        if item.product:
            item.product.stock_quantity = int(item.product.stock_quantity or 0) + item.quantity
    log_activity(user, "refund_sale", "sale", f"Refunded sale {sale.receipt_number} (FRW {sale.total_amount:,.0f})", sale.id)
    db.session.commit()
    return jsonify({"sale": sale.to_dict()})
