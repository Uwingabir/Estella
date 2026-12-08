from datetime import datetime, timedelta, timezone
from app.models import Sale, OrderPayment, CustomOrder, Expense, InventoryPurchase, ProductionBatch


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_period_range(period: str = "month", start_date: str | None = None, end_date: str | None = None):
    now = utcnow()
    if start_date and end_date:
        start = datetime.fromisoformat(start_date[:10])
        end = datetime.fromisoformat(end_date[:10]) + timedelta(days=1)
        return start, end

    p = (period or "month").lower()
    if p == "day" or p == "today" or p == "daily":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        end = start + timedelta(days=1)
    elif p == "week" or p == "weekly":
        start = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
        end = now + timedelta(seconds=1)
    elif p == "all":
        start = datetime(2020, 1, 1)
        end = now + timedelta(days=1)
    else:  # month / monthly (last 30 days)
        start = (now - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
        end = now + timedelta(seconds=1)
    return start, end


def compute_financial_summary(
    business_id: int,
    start: datetime,
    end: datetime,
    include_sample: bool = True,
) -> dict:
    """
    Single source of truth for Estella Bakery's financial reporting.

    DOUBLE-COUNTING PREVENTION RULES:
    1. Walk-in sales come strictly from `sales` (status == 'completed').
    2. Custom order revenue comes strictly from `order_payments` (never duplicated into `sales`).
    3. COGS = Walk-in SaleItem costs + Proportional Custom Order ingredient costs + Production waste cost.
    4. Operating Expenses (OPEX) = Expenses where `counts_as_opex == True`.
       Ingredient purchases (`category == 'ingredient_purchase'` or `inventory_purchases`) are tracked
       separately under Cash Flow / Inventory Asset Purchases and NEVER deducted again in OPEX.
    """
    sales_q = Sale.query.filter(
        Sale.business_id == business_id,
        Sale.status == "completed",
        Sale.sold_at >= start,
        Sale.sold_at < end,
    )
    order_pay_q = OrderPayment.query.filter(
        OrderPayment.business_id == business_id,
        OrderPayment.paid_at >= start,
        OrderPayment.paid_at < end,
    )
    expenses_q = Expense.query.filter(
        Expense.business_id == business_id,
        Expense.incurred_at >= start,
        Expense.incurred_at < end,
    )
    purchases_q = InventoryPurchase.query.filter(
        InventoryPurchase.business_id == business_id,
        InventoryPurchase.purchased_at >= start,
        InventoryPurchase.purchased_at < end,
    )
    batches_q = ProductionBatch.query.filter(
        ProductionBatch.business_id == business_id,
        ProductionBatch.status == "completed",
        ProductionBatch.completed_at >= start,
        ProductionBatch.completed_at < end,
    )

    if not include_sample:
        sales_q = sales_q.filter(Sale.is_sample_data.is_(False))
        order_pay_q = order_pay_q.filter(OrderPayment.is_sample_data.is_(False))
        expenses_q = expenses_q.filter(Expense.is_sample_data.is_(False))
        purchases_q = purchases_q.filter(InventoryPurchase.is_sample_data.is_(False))
        batches_q = batches_q.filter(ProductionBatch.is_sample_data.is_(False))

    sales = sales_q.all()
    order_payments = order_pay_q.all()
    expenses = expenses_q.all()
    purchases = purchases_q.all()
    batches = batches_q.all()

    walkin_revenue = sum(float(s.total_amount or 0) for s in sales)
    order_revenue = sum(float(p.amount or 0) for p in order_payments)
    total_revenue = walkin_revenue + order_revenue

    # COGS calculation
    walkin_cogs = sum(float(s.total_cost or 0) for s in sales)
    order_cogs = 0.0
    for p in order_payments:
        if p.order and float(p.order.total_price or 0) > 0:
            ratio = min(1.0, float(p.amount or 0) / float(p.order.total_price))
            order_cogs += float(p.order.estimated_cost or 0) * ratio
        else:
            order_cogs += float(p.amount or 0) * 0.35

    waste_cost = sum(float(b.waste_cost or 0) for b in batches)
    total_cogs = walkin_cogs + order_cogs + waste_cost

    # Operating expenses (strictly excluding inventory purchases so no double counting!)
    opex_by_category: dict[str, float] = {}
    operating_expenses = 0.0
    non_opex_ingredient_expenses = 0.0
    for e in expenses:
        amt = float(e.amount or 0)
        if e.counts_as_opex and e.category != "ingredient_purchase":
            operating_expenses += amt
            opex_by_category[e.category] = round(opex_by_category.get(e.category, 0.0) + amt, 2)
        else:
            non_opex_ingredient_expenses += amt

    # Inventory purchases cash outflow (deduplicated if linked to Expense)
    linked_purchase_ids = {e.linked_purchase_id for e in expenses if e.linked_purchase_id}
    inventory_purchase_cash = sum(float(p.total_cost or 0) for p in purchases)
    standalone_ing_expense = sum(
        float(e.amount or 0)
        for e in expenses
        if (not e.counts_as_opex or e.category == "ingredient_purchase")
        and e.linked_purchase_id not in linked_purchase_ids
    )
    total_ingredient_cash_outflow = inventory_purchase_cash + standalone_ing_expense

    gross_profit = total_revenue - total_cogs
    net_profit = gross_profit - operating_expenses
    gross_margin_pct = round((gross_profit / total_revenue) * 100, 1) if total_revenue > 0 else 0.0
    net_margin_pct = round((net_profit / total_revenue) * 100, 1) if total_revenue > 0 else 0.0

    # Payment methods breakdown across walk-in + order payments
    payment_methods: dict[str, float] = {}
    for s in sales:
        pm = s.payment_method or "cash"
        payment_methods[pm] = round(payment_methods.get(pm, 0.0) + float(s.total_amount or 0), 2)
    for p in order_payments:
        pm = p.payment_method or "cash"
        payment_methods[pm] = round(payment_methods.get(pm, 0.0) + float(p.amount or 0), 2)

    total_cash_outflows = operating_expenses + total_ingredient_cash_outflow
    net_cash_flow = total_revenue - total_cash_outflows

    return {
        "period_start": start.isoformat(),
        "period_end": end.isoformat(),
        "walkin_sales_count": len(sales),
        "order_payments_count": len(order_payments),
        "walkin_revenue": round(walkin_revenue, 2),
        "order_revenue": round(order_revenue, 2),
        "total_revenue": round(total_revenue, 2),
        "walkin_cogs": round(walkin_cogs, 2),
        "order_cogs": round(order_cogs, 2),
        "waste_cost": round(waste_cost, 2),
        "cogs": round(total_cogs, 2),
        "gross_profit": round(gross_profit, 2),
        "gross_margin_pct": gross_margin_pct,
        "operating_expenses": round(operating_expenses, 2),
        "opex_by_category": opex_by_category,
        "net_profit": round(net_profit, 2),
        "net_margin_pct": net_margin_pct,
        "ingredient_purchases_cash": round(total_ingredient_cash_outflow, 2),
        "total_cash_outflows": round(total_cash_outflows, 2),
        "net_cash_flow": round(net_cash_flow, 2),
        "payment_methods": payment_methods,
        "accounting_note": (
            "Ingredient purchases are recorded as Inventory Assets in Cash Flow and recognized in P&L "
            "through Cost of Goods Sold (COGS) when baked/sold—never double-counted as Operating Expenses."
        ),
    }


def get_pending_balances_summary(business_id: int, include_sample: bool = True) -> dict:
    q = CustomOrder.query.filter(
        CustomOrder.business_id == business_id,
        CustomOrder.status.notin_(["cancelled"]),
    )
    if not include_sample:
        q = q.filter(CustomOrder.is_sample_data.is_(False))
    orders = q.all()
    outstanding = sum(o.balance_due for o in orders)
    pending_orders = [o for o in orders if o.status in ("pending", "confirmed", "in_production", "ready")]
    completed_orders = [o for o in orders if o.status == "completed"]
    return {
        "pending_orders_count": len(pending_orders),
        "completed_orders_count": len(completed_orders),
        "total_outstanding_payments": round(outstanding, 2),
    }
