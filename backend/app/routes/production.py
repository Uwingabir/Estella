import uuid
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Recipe, RecipeItem, ProductionBatch, Product, Ingredient, StockMovement
from app.utils.auth import auth_required, get_current_user, log_activity

production_bp = Blueprint("production", __name__, url_prefix="/api/production")


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


@production_bp.route("/recipes", methods=["GET"])
@auth_required()
def list_recipes():
    user = get_current_user()
    recipes = Recipe.query.filter_by(business_id=user.business_id).all()
    return jsonify({"recipes": [r.to_dict() for r in recipes]})


@production_bp.route("/recipes", methods=["POST"])
@auth_required(permission="manage_production")
def save_recipe():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    product_id = data.get("product_id")
    items = data.get("items") or []
    if not product_id or not items:
        return jsonify({"error": "Product and at least one recipe ingredient are required"}), 400

    prod = Product.query.filter_by(id=int(product_id), business_id=user.business_id).first()
    if not prod:
        return jsonify({"error": "Product not found"}), 404

    recipe = Recipe.query.filter_by(product_id=prod.id, business_id=user.business_id).first()
    if not recipe:
        recipe = Recipe(business_id=user.business_id, product_id=prod.id, is_sample_data=False)
        db.session.add(recipe)
        db.session.flush()
    else:
        RecipeItem.query.filter_by(recipe_id=recipe.id).delete()

    recipe.yield_quantity = max(1, int(data.get("yield_quantity") or 1))
    recipe.prep_time_minutes = max(5, int(data.get("prep_time_minutes") or 45))
    recipe.instructions = (data.get("instructions") or "").strip()

    for row in items:
        ing_id = int(row.get("ingredient_id"))
        qty_req = float(row.get("quantity_required") or 0)
        if qty_req > 0:
            db.session.add(RecipeItem(recipe_id=recipe.id, ingredient_id=ing_id, quantity_required=qty_req))

    db.session.flush()
    # Sync product estimated unit cost from live recipe cost
    prod.unit_cost = recipe.estimated_unit_cost
    log_activity(
        user,
        "save_recipe",
        "recipe",
        f"Saved recipe for '{prod.name}' (est. unit cost: FRW {recipe.estimated_unit_cost:,.0f})",
        recipe.id,
    )
    db.session.commit()
    return jsonify({"recipe": recipe.to_dict()}), 201


@production_bp.route("/batches", methods=["GET"])
@auth_required()
def list_batches():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    q = ProductionBatch.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(ProductionBatch.is_sample_data.is_(False))
    batches = q.order_by(ProductionBatch.created_at.desc()).all()
    return jsonify({"batches": [b.to_dict() for b in batches]})


@production_bp.route("/batches", methods=["POST"])
@auth_required(permission="manage_production")
def create_batch():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    product_id = data.get("product_id")
    planned_qty = max(1, int(data.get("planned_quantity") or 1))
    if not product_id:
        return jsonify({"error": "Product is required"}), 400

    prod = Product.query.filter_by(id=int(product_id), business_id=user.business_id).first()
    if not prod:
        return jsonify({"error": "Product not found"}), 404

    est_unit_cost = prod.recipe.estimated_unit_cost if prod.recipe else float(prod.unit_cost or 0)
    sched_str = data.get("scheduled_for")
    sched_dt = datetime.fromisoformat(sched_str.replace("Z", "")) if sched_str else _utcnow()

    batch = ProductionBatch(
        business_id=user.business_id,
        batch_code=f"BATCH-{uuid.uuid4().hex[:6].upper()}",
        product_id=prod.id,
        planned_quantity=planned_qty,
        ingredient_cost=round(est_unit_cost * planned_qty, 2),
        status="planned",
        notes=(data.get("notes") or "").strip(),
        scheduled_for=sched_dt,
        recorded_by_id=user.id,
        is_sample_data=False,
    )
    db.session.add(batch)
    db.session.flush()
    log_activity(
        user,
        "plan_production",
        "production_batch",
        f"Planned production batch {batch.batch_code}: {planned_qty}x {prod.name}",
        batch.id,
    )
    db.session.commit()
    return jsonify({"batch": batch.to_dict()}), 201


@production_bp.route("/batches/<int:batch_id>/complete", methods=["POST"])
@auth_required(permission="manage_production")
def complete_batch(batch_id: int):
    """
    Completes a production batch:
    1. Automatically deducts recipe ingredients from inventory (creating StockMovements).
    2. Adds finished sellable units (produced - waste) to Product.stock_quantity.
    3. Records waste quantity and waste cost for COGS/analytics accuracy.
    """
    user = get_current_user()
    batch = ProductionBatch.query.filter_by(id=batch_id, business_id=user.business_id).first()
    if not batch:
        return jsonify({"error": "Production batch not found"}), 404
    if batch.status == "completed":
        return jsonify({"error": "This batch is already completed"}), 400

    data = request.get_json(silent=True) or {}
    produced_qty = max(1, int(data.get("produced_quantity") or batch.planned_quantity))
    waste_qty = max(0, int(data.get("waste_quantity") or 0))
    if waste_qty > produced_qty:
        return jsonify({"error": "Waste quantity cannot exceed produced quantity"}), 400

    prod = batch.product
    recipe = prod.recipe if prod else None
    actual_ingredient_cost = 0.0
    consumed_summary = []

    if recipe and recipe.items:
        scale = produced_qty / max(1, int(recipe.yield_quantity or 1))
        for item in recipe.items:
            ing = item.ingredient
            if not ing:
                continue
            used = round(float(item.quantity_required) * scale, 3)
            actual_cost = used * float(ing.unit_cost or 0)
            actual_ingredient_cost += actual_cost
            ing.current_stock = round(max(0.0, float(ing.current_stock or 0) - used), 3)
            consumed_summary.append(f"{used} {ing.unit} {ing.name}")
            db.session.add(
                StockMovement(
                    business_id=user.business_id,
                    ingredient_id=ing.id,
                    movement_type="production_use",
                    quantity_change=-used,
                    unit_cost=ing.unit_cost,
                    balance_after=ing.current_stock,
                    reason=f"Consumed in batch {batch.batch_code} ({produced_qty}x {prod.name})",
                    reference_type="production_batch",
                    reference_id=batch.id,
                    recorded_by_id=user.id,
                    is_sample_data=False,
                )
            )
    else:
        actual_ingredient_cost = round(produced_qty * float(prod.unit_cost or 0), 2)

    unit_cost = actual_ingredient_cost / max(1, produced_qty)
    waste_cost = round(waste_qty * unit_cost, 2)
    sellable_qty = produced_qty - waste_qty

    batch.produced_quantity = produced_qty
    batch.waste_quantity = waste_qty
    batch.waste_reason = (data.get("waste_reason") or "").strip()
    batch.ingredient_cost = round(actual_ingredient_cost, 2)
    batch.waste_cost = waste_cost
    batch.status = "completed"
    batch.completed_at = _utcnow()

    if prod:
        prod.stock_quantity = int(prod.stock_quantity or 0) + sellable_qty
        if unit_cost > 0:
            prod.unit_cost = round(unit_cost, 2)

    log_activity(
        user,
        "complete_production",
        "production_batch",
        f"Completed {batch.batch_code}: +{sellable_qty} {prod.name} to stock ({waste_qty} waste, cost FRW {batch.ingredient_cost:,.0f})",
        batch.id,
        details={"consumed": consumed_summary},
    )
    db.session.commit()
    return jsonify({"batch": batch.to_dict(), "consumed_ingredients": consumed_summary})
