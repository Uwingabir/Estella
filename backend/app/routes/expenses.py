from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Expense, EXPENSE_CATEGORIES
from app.utils.auth import auth_required, get_current_user, log_activity
from app.utils.finance import get_period_range, compute_financial_summary

expenses_bp = Blueprint("expenses", __name__, url_prefix="/api/expenses")


@expenses_bp.route("", methods=["GET"])
@auth_required(permission="view_financials")
def list_expenses():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    period = request.args.get("period", "month")
    category = request.args.get("category")
    start, end = get_period_range(period, request.args.get("start_date"), request.args.get("end_date"))

    q = Expense.query.filter(
        Expense.business_id == user.business_id,
        Expense.incurred_at >= start,
        Expense.incurred_at < end,
    )
    if not include_sample:
        q = q.filter(Expense.is_sample_data.is_(False))
    if category and category != "all":
        q = q.filter_by(category=category)

    items = q.order_by(Expense.incurred_at.desc()).all()
    pnl = compute_financial_summary(user.business_id, start, end, include_sample)
    return jsonify({
        "expenses": [e.to_dict() for e in items],
        "categories": EXPENSE_CATEGORIES,
        "financial_summary": pnl,
    })


@expenses_bp.route("", methods=["POST"])
@auth_required(permission="manage_expenses")
def create_expense():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    category = (data.get("category") or "other").strip().lower()
    if category not in EXPENSE_CATEGORIES:
        category = "other"
    title = (data.get("title") or "").strip()
    amount = float(data.get("amount") or 0)
    if not title or amount <= 0:
        return jsonify({"error": "Expense title and positive amount are required"}), 400

    # Double-counting guard: ingredient purchases never count as OPEX
    counts_as_opex = False if category == "ingredient_purchase" else bool(data.get("counts_as_opex", True))
    incurred_str = data.get("incurred_at")
    incurred_dt = (
        datetime.fromisoformat(incurred_str.replace("Z", ""))
        if incurred_str
        else datetime.now(timezone.utc).replace(tzinfo=None)
    )

    exp = Expense(
        business_id=user.business_id,
        category=category,
        title=title,
        description=(data.get("description") or "").strip(),
        amount=round(amount, 2),
        payment_method=(data.get("payment_method") or "cash").strip(),
        vendor=(data.get("vendor") or "").strip(),
        receipt_ref=(data.get("receipt_ref") or "").strip(),
        counts_as_opex=counts_as_opex,
        recorded_by_id=user.id,
        is_sample_data=False,
        incurred_at=incurred_dt,
    )
    db.session.add(exp)
    db.session.flush()
    log_activity(
        user,
        "record_expense",
        "expense",
        f"Recorded {category} expense '{exp.title}' (FRW {exp.amount:,.0f})",
        exp.id,
    )
    db.session.commit()
    return jsonify({"expense": exp.to_dict()}), 201


@expenses_bp.route("/<int:expense_id>", methods=["DELETE"])
@auth_required(roles=["owner", "manager"])
def delete_expense(expense_id: int):
    user = get_current_user()
    exp = Expense.query.filter_by(id=expense_id, business_id=user.business_id).first()
    if not exp:
        return jsonify({"error": "Expense not found"}), 404
    summary = f"Deleted expense '{exp.title}' (FRW {exp.amount:,.0f})"
    db.session.delete(exp)
    log_activity(user, "delete_expense", "expense", summary, expense_id)
    db.session.commit()
    return jsonify({"message": summary})
