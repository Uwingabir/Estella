from datetime import timedelta
from flask import Blueprint, request, jsonify
from app.models import (
    Sale,
    SaleItem,
    OrderPayment,
    CustomOrder,
    Ingredient,
    Product,
    ActivityLog,
)
from app.utils.auth import auth_required, get_current_user
from app.utils.finance import (
    utcnow,
    get_period_range,
    compute_financial_summary,
    get_pending_balances_summary,
)

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")


@dashboard_bp.route("", methods=["GET"])
@auth_required(permission="view_dashboard")
def get_dashboard():
    user = get_current_user()
    bid = user.business_id
    period = request.args.get("period", "month")
    include_sample = request.args.get("include_sample", "true").lower() != "false"

    now = utcnow()
    # Always compute daily, weekly, monthly snapshots for executive overview
    day_start, day_end = get_period_range("day")
    week_start, week_end = get_period_range("week")
    month_start, month_end = get_period_range("month")
    active_start, active_end = get_period_range(period)

    daily_fin = compute_financial_summary(bid, day_start, day_end, include_sample)
    weekly_fin = compute_financial_summary(bid, week_start, week_end, include_sample)
    monthly_fin = compute_financial_summary(bid, month_start, month_end, include_sample)
    active_fin = compute_financial_summary(bid, active_start, active_end, include_sample)

    order_stats = get_pending_balances_summary(bid, include_sample)

    # Ingredients & Low stock alerts
    ing_q = Ingredient.query.filter_by(business_id=bid)
    if not include_sample:
        ing_q = ing_q.filter(Ingredient.is_sample_data.is_(False))
    ingredients = ing_q.all()
    low_stock_ingredients = [i.to_dict() for i in ingredients if i.is_low_stock]

    # Low stock finished products
    prod_q = Product.query.filter_by(business_id=bid, is_available=True)
    if not include_sample:
        prod_q = prod_q.filter(Product.is_sample_data.is_(False))
    products = prod_q.all()
    low_stock_products = [p.to_dict() for p in products if p.stock_quantity <= p.low_stock_threshold]

    # 14-day sales trend chart (walk-in + custom order revenue)
    days_window = 14 if period in ("day", "week") else 30
    chart_start = (now - timedelta(days=days_window - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    daily_buckets = {}
    for d in range(days_window):
        day_dt = chart_start + timedelta(days=d)
        key = day_dt.strftime("%Y-%m-%d")
        daily_buckets[key] = {
            "date": key,
            "label": day_dt.strftime("%b %d"),
            "walkin_sales": 0.0,
            "order_revenue": 0.0,
            "total_sales": 0.0,
            "profit": 0.0,
        }

    s_q = Sale.query.filter(Sale.business_id == bid, Sale.status == "completed", Sale.sold_at >= chart_start)
    op_q = OrderPayment.query.filter(OrderPayment.business_id == bid, OrderPayment.paid_at >= chart_start)
    if not include_sample:
        s_q = s_q.filter(Sale.is_sample_data.is_(False))
        op_q = op_q.filter(OrderPayment.is_sample_data.is_(False))

    for s in s_q.all():
        key = s.sold_at.strftime("%Y-%m-%d")
        if key in daily_buckets:
            daily_buckets[key]["walkin_sales"] = round(daily_buckets[key]["walkin_sales"] + float(s.total_amount or 0), 2)
            daily_buckets[key]["total_sales"] = round(daily_buckets[key]["total_sales"] + float(s.total_amount or 0), 2)
            daily_buckets[key]["profit"] = round(
                daily_buckets[key]["profit"] + (float(s.total_amount or 0) - float(s.total_cost or 0)), 2
            )

    for p in op_q.all():
        key = p.paid_at.strftime("%Y-%m-%d")
        if key in daily_buckets:
            amt = float(p.amount or 0)
            daily_buckets[key]["order_revenue"] = round(daily_buckets[key]["order_revenue"] + amt, 2)
            daily_buckets[key]["total_sales"] = round(daily_buckets[key]["total_sales"] + amt, 2)
            est_cost = amt * 0.32
            if p.order and p.order.total_price > 0:
                est_cost = (amt / p.order.total_price) * float(p.order.estimated_cost or 0)
            daily_buckets[key]["profit"] = round(daily_buckets[key]["profit"] + (amt - est_cost), 2)

    # Category revenue breakdown for active period
    category_totals = {}
    period_sales = Sale.query.filter(
        Sale.business_id == bid,
        Sale.status == "completed",
        Sale.sold_at >= active_start,
        Sale.sold_at < active_end,
    )
    if not include_sample:
        period_sales = period_sales.filter(Sale.is_sample_data.is_(False))
    for s in period_sales.all():
        for item in s.items:
            cat_name = item.product.category.name if item.product and item.product.category else "Cakes"
            category_totals[cat_name] = round(category_totals.get(cat_name, 0.0) + float(item.line_total or 0), 2)

    category_chart = [{"name": k, "value": v} for k, v in category_totals.items()]

    # Upcoming custom orders
    upcoming_q = CustomOrder.query.filter(
        CustomOrder.business_id == bid,
        CustomOrder.status.in_(["pending", "confirmed", "in_production", "ready"]),
    )
    if not include_sample:
        upcoming_q = upcoming_q.filter(CustomOrder.is_sample_data.is_(False))
    upcoming_orders = [o.to_dict() for o in upcoming_q.order_by(CustomOrder.due_date.asc()).limit(6).all()]

    # Recent business activities
    act_q = ActivityLog.query.filter_by(business_id=bid)
    if not include_sample:
        act_q = act_q.filter(ActivityLog.is_sample_data.is_(False))
    recent_activities = [a.to_dict() for a in act_q.order_by(ActivityLog.created_at.desc()).limit(10).all()]

    can_view_fin = user.has_permission("view_financials")
    return jsonify({
        "synced_at": now.isoformat(),
        "period": period,
        "sales_snapshots": {
            "daily": daily_fin["total_revenue"],
            "weekly": weekly_fin["total_revenue"],
            "monthly": monthly_fin["total_revenue"],
            "daily_orders_count": daily_fin["walkin_sales_count"] + daily_fin["order_payments_count"],
        },
        "financials": active_fin if can_view_fin else {
            "total_revenue": active_fin["total_revenue"],
            "walkin_revenue": active_fin["walkin_revenue"],
            "order_revenue": active_fin["order_revenue"],
            "walkin_sales_count": active_fin["walkin_sales_count"],
            "order_payments_count": active_fin["order_payments_count"],
            "restricted": True,
        },
        "orders_summary": order_stats,
        "inventory_summary": {
            "total_ingredients": len(ingredients),
            "low_stock_count": len(low_stock_ingredients),
            "total_stock_value": round(sum(i.stock_value for i in ingredients), 2),
            "low_stock_ingredients": low_stock_ingredients,
            "low_stock_products": low_stock_products,
        },
        "sales_chart": list(daily_buckets.values()),
        "category_chart": category_chart,
        "upcoming_orders": upcoming_orders,
        "recent_activities": recent_activities,
    })
