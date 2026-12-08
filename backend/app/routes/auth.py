from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from app.extensions import db
from app.models import (
    User,
    Business,
    Product,
    Customer,
    CustomOrder,
    OrderPayment,
    Sale,
    SaleItem,
    Ingredient,
    InventoryPurchase,
    StockMovement,
    Recipe,
    ProductionBatch,
    Expense,
    ActivityLog,
)
from app.utils.auth import auth_required, get_current_user, log_activity

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401
    if not user.is_active:
        return jsonify({"error": "This account has been deactivated. Contact the bakery owner."}), 403

    user.last_login_at = datetime.now(timezone.utc).replace(tzinfo=None)
    log_activity(user, "login", "user", f"{user.full_name} logged into Estella Bakery platform", user.id)
    db.session.commit()

    token = create_access_token(identity=str(user.id))
    business = db.session.get(Business, user.business_id)
    sample_count = Sale.query.filter_by(business_id=user.business_id, is_sample_data=True).count()
    return jsonify({
        "access_token": token,
        "user": user.to_dict(),
        "business": business.to_dict() if business else None,
        "has_sample_data": sample_count > 0,
    })


@auth_bp.route("/me", methods=["GET"])
@auth_required()
def me():
    user = get_current_user()
    business = db.session.get(Business, user.business_id)
    sample_count = (
        Sale.query.filter_by(business_id=user.business_id, is_sample_data=True).count()
        + CustomOrder.query.filter_by(business_id=user.business_id, is_sample_data=True).count()
        + Expense.query.filter_by(business_id=user.business_id, is_sample_data=True).count()
    )
    return jsonify({
        "user": user.to_dict(),
        "business": business.to_dict() if business else None,
        "has_sample_data": sample_count > 0,
    })


@auth_bp.route("/business", methods=["PUT"])
@auth_required(permission="manage_settings")
def update_business():
    user = get_current_user()
    business = db.session.get(Business, user.business_id)
    data = request.get_json(silent=True) or {}
    for field in ("name", "tagline", "currency_code", "currency_symbol", "phone", "email", "address"):
        if field in data and data[field] is not None:
            setattr(business, field, str(data[field]).strip())
    log_activity(user, "update_business", "business", f"Updated business profile for {business.name}", business.id)
    db.session.commit()
    return jsonify({"business": business.to_dict()})


@auth_bp.route("/clear-sample-data", methods=["POST"])
@auth_required(roles=["owner"])
def clear_sample_data():
    """Owner-only action to purge demonstration sample records and run purely on real Estella Bakery records."""
    user = get_current_user()
    bid = user.business_id

    # Delete sample transactional records in dependency order
    sample_sales = Sale.query.filter_by(business_id=bid, is_sample_data=True).all()
    for s in sample_sales:
        db.session.delete(s)

    OrderPayment.query.filter_by(business_id=bid, is_sample_data=True).delete()
    CustomOrder.query.filter_by(business_id=bid, is_sample_data=True).delete()
    Customer.query.filter_by(business_id=bid, is_sample_data=True).delete()
    ProductionBatch.query.filter_by(business_id=bid, is_sample_data=True).delete()
    Expense.query.filter_by(business_id=bid, is_sample_data=True).delete()
    StockMovement.query.filter_by(business_id=bid, is_sample_data=True).delete()
    InventoryPurchase.query.filter_by(business_id=bid, is_sample_data=True).delete()
    ActivityLog.query.filter_by(business_id=bid, is_sample_data=True).delete()

    data = request.get_json(silent=True) or {}
    if data.get("include_catalog", False):
        for r in Recipe.query.filter_by(business_id=bid, is_sample_data=True).all():
            db.session.delete(r)
        Product.query.filter_by(business_id=bid, is_sample_data=True).delete()
        Ingredient.query.filter_by(business_id=bid, is_sample_data=True).delete()

    business = db.session.get(Business, bid)
    if business:
        settings = dict(business.settings_json or {})
        settings["demo_mode_active"] = False
        business.settings_json = settings

    log_activity(
        user,
        "clear_sample_data",
        "business",
        "Cleared demonstration sample records to operate on real Estella Bakery records",
        bid,
    )
    db.session.commit()
    return jsonify({"message": "Sample demonstration data cleared successfully.", "has_sample_data": False})
