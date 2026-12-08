from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Ingredient, InventoryPurchase, StockMovement, Recipe
from app.utils.auth import auth_required, get_current_user, log_activity

inventory_bp = Blueprint("inventory", __name__, url_prefix="/api/inventory")


@inventory_bp.route("", methods=["GET"])
@auth_required()
def list_ingredients():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    category = request.args.get("category")
    low_only = request.args.get("low_only") == "true"

    q = Ingredient.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(Ingredient.is_sample_data.is_(False))
    if category and category != "all":
        q = q.filter_by(category=category)

    items = q.order_by(Ingredient.name.asc()).all()
    if low_only:
        items = [i for i in items if i.is_low_stock]

    purchases_q = InventoryPurchase.query.filter_by(business_id=user.business_id)
    movements_q = StockMovement.query.filter_by(business_id=user.business_id)
    if not include_sample:
        purchases_q = purchases_q.filter(InventoryPurchase.is_sample_data.is_(False))
        movements_q = movements_q.filter(StockMovement.is_sample_data.is_(False))

    return jsonify({
        "ingredients": [i.to_dict() for i in items],
        "low_stock_count": sum(1 for i in items if i.is_low_stock),
        "total_inventory_value": round(sum(i.stock_value for i in items), 2),
        "recent_purchases": [p.to_dict() for p in purchases_q.order_by(InventoryPurchase.purchased_at.desc()).limit(25).all()],
        "recent_movements": [m.to_dict() for m in movements_q.order_by(StockMovement.created_at.desc()).limit(30).all()],
    })


@inventory_bp.route("", methods=["POST"])
@auth_required(permission="manage_inventory")
def create_ingredient():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Ingredient name is required"}), 400

    ing = Ingredient(
        business_id=user.business_id,
        name=name,
        category=(data.get("category") or "Baking").strip(),
        unit=(data.get("unit") or "kg").strip(),
        current_stock=max(0.0, float(data.get("current_stock") or 0)),
        reorder_level=max(0.0, float(data.get("reorder_level") or 5)),
        unit_cost=max(0.0, float(data.get("unit_cost") or 0)),
        supplier_name=(data.get("supplier_name") or "").strip(),
        supplier_contact=(data.get("supplier_contact") or "").strip(),
        is_sample_data=False,
    )
    db.session.add(ing)
    db.session.flush()
    if ing.current_stock > 0:
        db.session.add(
            StockMovement(
                business_id=user.business_id,
                ingredient_id=ing.id,
                movement_type="adjustment",
                quantity_change=ing.current_stock,
                unit_cost=ing.unit_cost,
                balance_after=ing.current_stock,
                reason="Initial opening stock",
                recorded_by_id=user.id,
                is_sample_data=False,
            )
        )
    log_activity(user, "create_ingredient", "ingredient", f"Added ingredient '{ing.name}' ({ing.current_stock} {ing.unit})", ing.id)
    db.session.commit()
    return jsonify({"ingredient": ing.to_dict()}), 201


@inventory_bp.route("/<int:ingredient_id>", methods=["PUT"])
@auth_required(permission="manage_inventory")
def update_ingredient(ingredient_id: int):
    user = get_current_user()
    ing = Ingredient.query.filter_by(id=ingredient_id, business_id=user.business_id).first()
    if not ing:
        return jsonify({"error": "Ingredient not found"}), 404
    data = request.get_json(silent=True) or {}
    for f in ("name", "category", "unit", "supplier_name", "supplier_contact"):
        if f in data:
            setattr(ing, f, str(data[f] or "").strip())
    if "reorder_level" in data:
        ing.reorder_level = max(0.0, float(data["reorder_level"]))
    if "unit_cost" in data:
        ing.unit_cost = max(0.0, float(data["unit_cost"]))
    log_activity(user, "update_ingredient", "ingredient", f"Updated ingredient '{ing.name}'", ing.id)
    db.session.commit()
    return jsonify({"ingredient": ing.to_dict()})


@inventory_bp.route("/<int:ingredient_id>/purchase", methods=["POST"])
@auth_required(permission="manage_inventory")
def record_purchase(ingredient_id: int):
    """Records an ingredient stock purchase, recalculates weighted-average unit cost, and updates linked recipe unit costs."""
    user = get_current_user()
    ing = Ingredient.query.filter_by(id=ingredient_id, business_id=user.business_id).first()
    if not ing:
        return jsonify({"error": "Ingredient not found"}), 404

    data = request.get_json(silent=True) or {}
    qty = float(data.get("quantity") or 0)
    unit_cost = float(data.get("unit_cost") if data.get("unit_cost") is not None else ing.unit_cost)
    if qty <= 0 or unit_cost < 0:
        return jsonify({"error": "Quantity must be positive and unit cost non-negative"}), 400

    total_cost = round(qty * unit_cost, 2)
    old_stock = max(0.0, float(ing.current_stock or 0))
    old_val = old_stock * float(ing.unit_cost or 0)
    new_stock = old_stock + qty
    new_avg_cost = round((old_val + total_cost) / new_stock, 4) if new_stock > 0 else unit_cost

    ing.current_stock = round(new_stock, 3)
    ing.unit_cost = new_avg_cost
    supplier = (data.get("supplier_name") or ing.supplier_name or "").strip()
    if supplier:
        ing.supplier_name = supplier

    purchase = InventoryPurchase(
        business_id=user.business_id,
        ingredient_id=ing.id,
        quantity=qty,
        unit_cost=unit_cost,
        total_cost=total_cost,
        supplier_name=supplier,
        payment_method=(data.get("payment_method") or "cash").strip(),
        invoice_ref=(data.get("invoice_ref") or "").strip(),
        notes=(data.get("notes") or "").strip(),
        recorded_by_id=user.id,
        is_sample_data=False,
    )
    db.session.add(purchase)
    db.session.flush()

    db.session.add(
        StockMovement(
            business_id=user.business_id,
            ingredient_id=ing.id,
            movement_type="purchase",
            quantity_change=qty,
            unit_cost=unit_cost,
            balance_after=ing.current_stock,
            reason=f"Purchased from {supplier or 'Supplier'}",
            reference_type="inventory_purchase",
            reference_id=purchase.id,
            recorded_by_id=user.id,
            is_sample_data=False,
        )
    )

    # Refresh product costs for recipes using this ingredient
    for recipe in Recipe.query.filter_by(business_id=user.business_id).all():
        if any(ri.ingredient_id == ing.id for ri in recipe.items) and recipe.product:
            recipe.product.unit_cost = recipe.estimated_unit_cost

    log_activity(
        user,
        "record_purchase",
        "inventory_purchase",
        f"Purchased {qty} {ing.unit} of {ing.name} for FRW {total_cost:,.0f}",
        purchase.id,
    )
    db.session.commit()
    return jsonify({"ingredient": ing.to_dict(), "purchase": purchase.to_dict()}), 201


@inventory_bp.route("/<int:ingredient_id>/usage", methods=["POST"])
@auth_required(permission="manage_inventory")
def record_usage(ingredient_id: int):
    user = get_current_user()
    ing = Ingredient.query.filter_by(id=ingredient_id, business_id=user.business_id).first()
    if not ing:
        return jsonify({"error": "Ingredient not found"}), 404

    data = request.get_json(silent=True) or {}
    qty = float(data.get("quantity") or 0)
    movement_type = (data.get("movement_type") or "manual_use").strip()
    if qty <= 0:
        return jsonify({"error": "Usage quantity must be greater than 0"}), 400
    if qty > float(ing.current_stock or 0):
        return jsonify({"error": f"Insufficient stock. Available: {ing.current_stock} {ing.unit}"}), 400

    ing.current_stock = round(float(ing.current_stock) - qty, 3)
    mv = StockMovement(
        business_id=user.business_id,
        ingredient_id=ing.id,
        movement_type=movement_type if movement_type in ("manual_use", "waste", "adjustment") else "manual_use",
        quantity_change=-qty,
        unit_cost=ing.unit_cost,
        balance_after=ing.current_stock,
        reason=(data.get("reason") or "Bakery kitchen usage").strip(),
        recorded_by_id=user.id,
        is_sample_data=False,
    )
    db.session.add(mv)
    log_activity(
        user,
        "record_stock_usage",
        "ingredient",
        f"Recorded {qty} {ing.unit} {mv.movement_type} of {ing.name} (remaining: {ing.current_stock} {ing.unit})",
        ing.id,
    )
    db.session.commit()
    return jsonify({"ingredient": ing.to_dict(), "movement": mv.to_dict()})
