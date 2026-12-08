import base64
import os
import uuid
from flask import Blueprint, request, jsonify, current_app, send_from_directory
from werkzeug.utils import secure_filename
from app.extensions import db
from app.models import Product, ProductCategory
from app.utils.auth import auth_required, get_current_user, log_activity

products_bp = Blueprint("products", __name__, url_prefix="/api/products")


def _allowed_image(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in current_app.config["ALLOWED_IMAGE_EXTENSIONS"]


@products_bp.route("/categories", methods=["GET"])
@auth_required()
def list_categories():
    user = get_current_user()
    cats = ProductCategory.query.filter_by(business_id=user.business_id, is_active=True).order_by(ProductCategory.display_order).all()
    return jsonify({"categories": [c.to_dict() for c in cats]})


@products_bp.route("/categories", methods=["POST"])
@auth_required(permission="manage_products")
def create_category():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Category name is required"}), 400
    if "bread" in name.lower():
        return jsonify({"error": "Estella Bakery specializes exclusively in cakes, cupcakes, and cookies (no bread)."}), 400
    cat = ProductCategory(
        business_id=user.business_id,
        name=name,
        description=(data.get("description") or "").strip(),
        display_order=int(data.get("display_order") or 10),
    )
    db.session.add(cat)
    db.session.flush()
    log_activity(user, "create_category", "product_category", f"Created product category '{cat.name}'", cat.id)
    db.session.commit()
    return jsonify({"category": cat.to_dict()}), 201


@products_bp.route("", methods=["GET"])
@auth_required()
def list_products():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    category_id = request.args.get("category_id")
    search = (request.args.get("search") or "").strip().lower()
    only_available = request.args.get("available") == "true"

    q = Product.query.filter_by(business_id=user.business_id)
    if not include_sample:
        q = q.filter(Product.is_sample_data.is_(False))
    if category_id:
        q = q.filter_by(category_id=int(category_id))
    if only_available:
        q = q.filter_by(is_available=True)

    items = q.order_by(Product.created_at.desc()).all()
    if search:
        items = [p for p in items if search in p.name.lower() or search in (p.sku or "").lower() or search in (p.description or "").lower()]
    return jsonify({"products": [p.to_dict() for p in items]})


@products_bp.route("", methods=["POST"])
@auth_required(permission="manage_products")
def create_product():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    category_id = data.get("category_id")
    if not name or not category_id:
        return jsonify({"error": "Product name and category are required"}), 400
    if "bread" in name.lower():
        return jsonify({"error": "Estella Bakery does not produce bread—please add Cakes, Cupcakes, or Cookies."}), 400

    sku = (data.get("sku") or "").strip() or f"EST-{uuid.uuid4().hex[:6].upper()}"
    prod = Product(
        business_id=user.business_id,
        category_id=int(category_id),
        name=name,
        sku=sku,
        description=(data.get("description") or "").strip(),
        selling_price=float(data.get("selling_price") or 0),
        unit_cost=float(data.get("unit_cost") or 0),
        stock_quantity=int(data.get("stock_quantity") or 0),
        low_stock_threshold=int(data.get("low_stock_threshold") or 5),
        image_url=(data.get("image_url") or "").strip(),
        is_available=bool(data.get("is_available", True)),
        is_customizable=bool(data.get("is_customizable", False)),
        is_sample_data=False,
    )
    db.session.add(prod)
    db.session.flush()
    log_activity(user, "create_product", "product", f"Added product '{prod.name}' at FRW {prod.selling_price:,.0f}", prod.id)
    db.session.commit()
    return jsonify({"product": prod.to_dict()}), 201


@products_bp.route("/<int:product_id>", methods=["PUT"])
@auth_required(permission="manage_products")
def update_product(product_id: int):
    user = get_current_user()
    prod = Product.query.filter_by(id=product_id, business_id=user.business_id).first()
    if not prod:
        return jsonify({"error": "Product not found"}), 404

    data = request.get_json(silent=True) or {}
    if "name" in data:
        if "bread" in str(data["name"]).lower():
            return jsonify({"error": "Estella Bakery does not produce bread."}), 400
        prod.name = str(data["name"]).strip()
    if "category_id" in data:
        prod.category_id = int(data["category_id"])
    if "description" in data:
        prod.description = str(data["description"]).strip()
    if "selling_price" in data:
        prod.selling_price = float(data["selling_price"])
    if "unit_cost" in data:
        prod.unit_cost = float(data["unit_cost"])
    if "stock_quantity" in data:
        prod.stock_quantity = int(data["stock_quantity"])
    if "low_stock_threshold" in data:
        prod.low_stock_threshold = int(data["low_stock_threshold"])
    if "is_available" in data:
        prod.is_available = bool(data["is_available"])
    if "is_customizable" in data:
        prod.is_customizable = bool(data["is_customizable"])
    if "image_url" in data:
        prod.image_url = str(data["image_url"]).strip()

    log_activity(user, "update_product", "product", f"Updated product '{prod.name}'", prod.id)
    db.session.commit()
    return jsonify({"product": prod.to_dict()})


@products_bp.route("/<int:product_id>", methods=["DELETE"])
@auth_required(permission="manage_products")
def delete_product(product_id: int):
    user = get_current_user()
    prod = Product.query.filter_by(id=product_id, business_id=user.business_id).first()
    if not prod:
        return jsonify({"error": "Product not found"}), 404
    name = prod.name
    # Soft-disable if referenced in sales/orders, otherwise delete cleanly
    try:
        db.session.delete(prod)
        log_activity(user, "delete_product", "product", f"Deleted product '{name}'", product_id)
        db.session.commit()
        return jsonify({"message": f"Deleted '{name}'"})
    except Exception:
        db.session.rollback()
        prod = Product.query.filter_by(id=product_id, business_id=user.business_id).first()
        prod.is_available = False
        log_activity(user, "archive_product", "product", f"Archived product '{name}' (linked to sales history)", product_id)
        db.session.commit()
        return jsonify({"message": f"Product '{name}' has sales history, so it was marked unavailable instead."})


@products_bp.route("/<int:product_id>/image", methods=["POST"])
@auth_required(permission="manage_products")
def upload_product_image(product_id: int):
    user = get_current_user()
    prod = Product.query.filter_by(id=product_id, business_id=user.business_id).first()
    if not prod:
        return jsonify({"error": "Product not found"}), 404
    if "image" not in request.files:
        return jsonify({"error": "No image file provided"}), 400
    file = request.files["image"]
    if not file.filename or not _allowed_image(file.filename):
        return jsonify({"error": "Invalid image format. Allowed: png, jpg, jpeg, webp, gif"}), 400

    ext = file.filename.rsplit(".", 1)[1].lower()
    if os.getenv("VERCEL") or os.getenv("RAILWAY_ENVIRONMENT") or os.getenv("RAILWAY_PROJECT_ID"):
        # Cloud container filesystem is ephemeral; store image inline in DB so product photos persist across deploys
        raw_bytes = file.read()
        mime = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        prod.image_url = f"data:{mime};base64,{b64}"
    else:
        fname = secure_filename(f"prod_{product_id}_{uuid.uuid4().hex[:8]}.{ext}")
        upload_dir = current_app.config["UPLOAD_FOLDER"]
        os.makedirs(upload_dir, exist_ok=True)
        file.save(os.path.join(upload_dir, fname))
        prod.image_url = f"/api/products/uploads/{fname}"

    log_activity(user, "upload_product_image", "product", f"Uploaded image for '{prod.name}'", prod.id)
    db.session.commit()
    return jsonify({"image_url": prod.image_url, "product": prod.to_dict()})


@products_bp.route("/uploads/<path:filename>", methods=["GET"])
def serve_product_image(filename: str):
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename)
