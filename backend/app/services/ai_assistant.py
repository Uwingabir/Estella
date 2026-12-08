import json
import re
import uuid
from datetime import datetime, timedelta, timezone
import requests
from flask import current_app
from app.extensions import db
from app.models import (
    Business,
    User,
    Expense,
    EXPENSE_CATEGORIES,
    Ingredient,
    InventoryPurchase,
    StockMovement,
    Customer,
    CustomOrder,
    OrderPayment,
    AIPendingAction,
)
from app.utils.auth import log_activity
from app.utils.finance import get_period_range, compute_financial_summary, get_pending_balances_summary
from app.services.analytics_ml import (
    forecast_sales,
    analyze_product_performance,
    detect_expense_anomalies,
    get_restock_recommendations,
)


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ============================================================
# 1. SECURE DATABASE-BACKED READ TOOLS (NEVER INVENT DATA!)
# ============================================================

def collect_live_business_context(business_id: int, include_sample: bool = True) -> dict:
    """Fetches strictly factual metrics directly from Estella Bakery's live database."""
    day_s, day_e = get_period_range("day")
    week_s, week_e = get_period_range("week")
    month_s, month_e = get_period_range("month")

    daily = compute_financial_summary(business_id, day_s, day_e, include_sample)
    weekly = compute_financial_summary(business_id, week_s, week_e, include_sample)
    monthly = compute_financial_summary(business_id, month_s, month_e, include_sample)
    orders_summary = get_pending_balances_summary(business_id, include_sample)
    product_perf = analyze_product_performance(business_id, include_sample)
    restock = get_restock_recommendations(business_id, include_sample)
    anomalies = detect_expense_anomalies(business_id, include_sample)
    forecast = forecast_sales(business_id, horizon_days=7, include_sample=include_sample)

    upcoming_q = CustomOrder.query.filter(
        CustomOrder.business_id == business_id,
        CustomOrder.status.in_(["pending", "confirmed", "in_production", "ready"]),
    )
    if not include_sample:
        upcoming_q = upcoming_q.filter(CustomOrder.is_sample_data.is_(False))
    upcoming_orders = [o.to_dict() for o in upcoming_q.order_by(CustomOrder.due_date.asc()).limit(5).all()]

    return {
        "daily": daily,
        "weekly": weekly,
        "monthly": monthly,
        "orders_summary": orders_summary,
        "upcoming_orders": upcoming_orders,
        "product_performance": product_perf,
        "restock_recommendations": restock,
        "expense_anomalies": anomalies,
        "sales_forecast_7d": forecast,
    }


def _fmt_money(amount: float, sym: str = "FRW ") -> str:
    if "FRW" in sym.upper() or "RWF" in sym.upper():
        return f"{sym.strip()} {float(amount or 0):,.0f}"
    return f"{sym}{float(amount or 0):,.2f}"


def _extract_amount(text: str) -> float | None:
    m = re.search(r"(?:frw|rwf|\$)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:frw|rwf)?", text, re.IGNORECASE)
    if not m:
        return None
    return float(m.group(1).replace(",", ""))


# ============================================================
# 2. ACTION PROPOSAL PARSER (CONFIRMATION-GATED WRITES)
# ============================================================

def _try_parse_action_request(message: str, user: User, sym: str = "FRW ") -> tuple[AIPendingAction | None, str | None]:
    low = message.lower().strip()

    # A) Record Expense intent: e.g. "Record an electricity expense of 85,000 FRW paid via mobile money"
    if any(k in low for k in ["record ", "add ", "log ", "enter ", "save "]) and any(
        w in low for w in ["expense", "bill", "rent", "electricity", "water", "salary", "salaries", "transport", "packaging", "fuel", "maintenance"]
    ) and not any(q in low for q in ["how much", "what are", "show ", "list ", "unusual", "anomal"]):
        if not (user.has_permission("ai_execute_actions") and user.has_permission("manage_expenses")):
            return None, (
                "I'd love to help with that, but your account doesn't currently have permission to record expenses via Stella. "
                "Please ask the bakery owner to enable `manage_expenses` and `ai_execute_actions` for your role."
            )
        amount = _extract_amount(message)
        if not amount or amount <= 0:
            return None, "I can prepare that expense entry for you! Please include the exact amount (for example: *Record an electricity expense of 85,000 FRW paid via mobile money*)."

        detected_cat = "other"
        cat_keywords = {
            "electricity": ["electricity", "power", "generator", "oven power"],
            "rent": ["rent", "lease"],
            "water": ["water", "sanitation"],
            "salaries": ["salary", "salaries", "payroll", "wages"],
            "transportation": ["transport", "transportation", "delivery", "fuel", "rider"],
            "packaging": ["packaging", "boxes", "ribbon"],
            "marketing": ["marketing", "ads", "instagram", "promo"],
            "maintenance": ["maintenance", "repair", "mixer", "oven service"],
        }
        for cat, kws in cat_keywords.items():
            if any(kw in low for kw in kws):
                detected_cat = cat
                break

        method = "cash"
        if "mobile money" in low or "momo" in low or "mpesa" in low:
            method = "mobile_money"
        elif "bank" in low or "transfer" in low:
            method = "bank_transfer"
        elif "card" in low:
            method = "card"

        title = f"{detected_cat.replace('_', ' ').title()} Expense"
        vendor_match = re.search(r"(?:to|from|vendor)\s+([A-Za-z0-9 &.'-]{2,40})", message, re.IGNORECASE)
        vendor = vendor_match.group(1).strip() if vendor_match else ""

        action = AIPendingAction(
            business_id=user.business_id,
            user_id=user.id,
            action_type="record_expense",
            summary=f"Record {detected_cat} expense of {_fmt_money(amount, sym)} via {method.replace('_', ' ')}",
            payload_json={
                "category": detected_cat,
                "title": title,
                "amount": round(amount, 2),
                "payment_method": method,
                "vendor": vendor,
                "description": f"Drafted via Stella AI from: {message[:180]}",
            },
            status="pending",
        )
        db.session.add(action)
        db.session.flush()
        return action, (
            f"I've drafted that expense entry for you! Before I save anything to Estella Bakery's books, "
            f"please review the details below and click **Confirm & Execute**:\n\n"
            f"- **Category:** {detected_cat.title()}\n"
            f"- **Amount:** {_fmt_money(amount, sym)}\n"
            f"- **Payment Method:** {method.replace('_', ' ').title()}\n"
            f"- **Accounting Impact:** Counted as an Operating Expense (OPEX) with zero double-counting."
        )

    # B) Create Custom Cake Order intent
    if any(k in low for k in ["create order", "create a custom", "new order", "add order", "book a cake", "book cake"]):
        if not (user.has_permission("ai_execute_actions") and user.has_permission("manage_orders")):
            return None, "Your account doesn't have permission to create orders via Stella. Please check with the bakery owner."
        name_match = re.search(r"for\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)", message)
        customer_name = name_match.group(1).strip() if name_match else "Walk-in Order Client"
        total_price = _extract_amount(message) or 55000.0
        deposit_match = re.search(r"deposit\s+(?:of\s+)?(?:frw|rwf|\$)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)", low)
        deposit = float(deposit_match.group(1).replace(",", "")) if deposit_match else round(total_price * 0.5, 2)
        flavour = "Belgian Chocolate" if "chocolate" in low else ("Red Velvet" if "velvet" in low else ("Lemon" if "lemon" in low else "Vanilla Bean"))
        size_match = re.search(r"(\d+\s*(?:inch|in|\"|tier))", low)
        cake_size = size_match.group(1) if size_match else "8 inch"
        due_date = (_utcnow() + timedelta(days=3)).replace(hour=14, minute=0, second=0, microsecond=0).isoformat()

        action = AIPendingAction(
            business_id=user.business_id,
            user_id=user.id,
            action_type="create_order",
            summary=f"Create Custom Cake Order for {customer_name} ({flavour}, {cake_size}) — {_fmt_money(total_price, sym)}",
            payload_json={
                "customer_name": customer_name,
                "customer_phone": "+250 788 000 000",
                "item_type": "Custom Cake",
                "cake_size": cake_size,
                "flavour": flavour,
                "design_details": message[:180],
                "total_price": round(total_price, 2),
                "deposit_amount": min(round(deposit, 2), round(total_price, 2)),
                "due_date": due_date,
                "fulfillment_type": "delivery" if "deliver" in low else "collection",
            },
            status="pending",
        )
        db.session.add(action)
        db.session.flush()
        return action, (
            f"I've prepared a custom cake order draft! Please double-check these details and click **Confirm & Execute** to save it:\n\n"
            f"- **Customer:** {customer_name}\n"
            f"- **Cake:** {cake_size} {flavour}\n"
            f"- **Total Price:** {_fmt_money(total_price, sym)} (Deposit: {_fmt_money(min(deposit, total_price), sym)})\n"
            f"- **Scheduled Due Date:** {due_date[:10]}"
        )

    # C) Restock Ingredient intent
    if any(k in low for k in ["restock", "purchase ingredient", "buy ingredient", "record purchase"]):
        if not (user.has_permission("ai_execute_actions") and user.has_permission("manage_inventory")):
            return None, "Your account doesn't have permission to record inventory purchases via Stella."
        ingredients = Ingredient.query.filter_by(business_id=user.business_id).all()
        matched_ing = None
        for ing in ingredients:
            tokens = [t for t in ing.name.lower().split() if len(t) > 3]
            if ing.name.lower() in low or any(t in low for t in tokens):
                matched_ing = ing
                break
        qty_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|liters|trays|pcs|boxes|units)?", low)
        if matched_ing and qty_match:
            qty = float(qty_match.group(1))
            total_cost = round(qty * float(matched_ing.unit_cost or 0), 2)
            action = AIPendingAction(
                business_id=user.business_id,
                user_id=user.id,
                action_type="restock_ingredient",
                summary=f"Restock {qty} {matched_ing.unit} of {matched_ing.name} (~{_fmt_money(total_cost, sym)})",
                payload_json={
                    "ingredient_id": matched_ing.id,
                    "ingredient_name": matched_ing.name,
                    "quantity": qty,
                    "unit_cost": round(float(matched_ing.unit_cost or 0), 4),
                    "supplier_name": matched_ing.supplier_name,
                    "payment_method": "mobile_money" if "mobile" in low else "cash",
                },
                status="pending",
            )
            db.session.add(action)
            db.session.flush()
            return action, (
                f"I've prepared a stock replenishment order for **{matched_ing.name}**. Please confirm to update inventory:\n\n"
                f"- **Quantity:** +{qty} {matched_ing.unit}\n"
                f"- **Estimated Unit Cost:** {_fmt_money(matched_ing.unit_cost, sym)} / {matched_ing.unit}\n"
                f"- **Total Cash Outflow:** {_fmt_money(total_cost, sym)} (recorded cleanly as Inventory Asset)"
            )

    return None, None


def execute_confirmed_action(action: AIPendingAction, user: User) -> tuple[bool, str]:
    """Executes an explicitly confirmed pending action with strict role/permission checks."""
    if action.status != "pending":
        return False, f"Action has already been {action.status}."
    if action.user_id != user.id and user.role != "owner":
        return False, "Only the requesting user or bakery owner can confirm this action."

    p = action.payload_json or {}
    if action.action_type == "record_expense":
        if not user.has_permission("manage_expenses"):
            return False, "Permission denied for manage_expenses."
        cat = p.get("category", "other")
        if cat not in EXPENSE_CATEGORIES:
            cat = "other"
        exp = Expense(
            business_id=user.business_id,
            category=cat,
            title=p.get("title", "AI Recorded Expense"),
            description=p.get("description", ""),
            amount=float(p.get("amount", 0)),
            payment_method=p.get("payment_method", "cash"),
            vendor=p.get("vendor", ""),
            counts_as_opex=(cat != "ingredient_purchase"),
            recorded_by_id=user.id,
            is_sample_data=False,
        )
        db.session.add(exp)
        db.session.flush()
        log_activity(user, "ai_record_expense", "expense", f"[Via Stella AI] Recorded {cat} expense ({_fmt_money(exp.amount)})", exp.id)
        action.status = "confirmed"
        action.resolved_at = _utcnow()
        action.result_summary = f"Expense #{exp.id} saved: {exp.title} ({_fmt_money(exp.amount)})"
        db.session.commit()
        return True, action.result_summary

    if action.action_type == "create_order":
        if not user.has_permission("manage_orders"):
            return False, "Permission denied for manage_orders."
        cust = Customer(
            business_id=user.business_id,
            full_name=p.get("customer_name", "Walk-in Client"),
            phone=p.get("customer_phone", "N/A"),
            is_sample_data=False,
        )
        db.session.add(cust)
        db.session.flush()
        total = float(p.get("total_price", 65.0))
        dep = float(p.get("deposit_amount", 0.0))
        order = CustomOrder(
            business_id=user.business_id,
            order_number=f"EST-ORD-{uuid.uuid4().hex[:6].upper()}",
            customer_id=cust.id,
            recorded_by_id=user.id,
            item_type=p.get("item_type", "Custom Cake"),
            cake_size=p.get("cake_size", "8 inch"),
            flavour=p.get("flavour", "Vanilla Bean"),
            design_details=p.get("design_details", ""),
            fulfillment_type=p.get("fulfillment_type", "collection"),
            due_date=datetime.fromisoformat(p["due_date"]) if p.get("due_date") else (_utcnow() + timedelta(days=3)),
            status="confirmed" if dep > 0 else "pending",
            total_price=total,
            estimated_cost=round(total * 0.34, 2),
            deposit_amount=dep,
            amount_paid=dep,
            is_sample_data=False,
        )
        db.session.add(order)
        db.session.flush()
        if dep > 0:
            db.session.add(
                OrderPayment(
                    business_id=user.business_id,
                    order_id=order.id,
                    receipt_number=f"EST-OP-{uuid.uuid4().hex[:6].upper()}",
                    amount=dep,
                    payment_method="cash",
                    payment_type="deposit",
                    notes="Deposit via Stella AI confirmed order",
                    recorded_by_id=user.id,
                    is_sample_data=False,
                )
            )
        log_activity(user, "ai_create_order", "custom_order", f"[Via Stella AI] Created order {order.order_number} for {cust.full_name}", order.id)
        action.status = "confirmed"
        action.resolved_at = _utcnow()
        action.result_summary = f"Order {order.order_number} created for {cust.full_name} ({_fmt_money(total)})"
        db.session.commit()
        return True, action.result_summary

    if action.action_type == "restock_ingredient":
        if not user.has_permission("manage_inventory"):
            return False, "Permission denied for manage_inventory."
        ing = Ingredient.query.filter_by(id=int(p.get("ingredient_id", 0)), business_id=user.business_id).first()
        if not ing:
            action.status = "failed"
            db.session.commit()
            return False, "Ingredient not found."
        qty = float(p.get("quantity", 0))
        uc = float(p.get("unit_cost", ing.unit_cost))
        total_cost = round(qty * uc, 2)
        ing.current_stock = round(float(ing.current_stock or 0) + qty, 3)
        pur = InventoryPurchase(
            business_id=user.business_id,
            ingredient_id=ing.id,
            quantity=qty,
            unit_cost=uc,
            total_cost=total_cost,
            supplier_name=p.get("supplier_name", ing.supplier_name),
            payment_method=p.get("payment_method", "cash"),
            recorded_by_id=user.id,
            is_sample_data=False,
        )
        db.session.add(pur)
        db.session.flush()
        db.session.add(
            StockMovement(
                business_id=user.business_id,
                ingredient_id=ing.id,
                movement_type="purchase",
                quantity_change=qty,
                unit_cost=uc,
                balance_after=ing.current_stock,
                reason="Restocked via Stella AI",
                reference_type="inventory_purchase",
                reference_id=pur.id,
                recorded_by_id=user.id,
                is_sample_data=False,
            )
        )
        log_activity(user, "ai_restock", "inventory_purchase", f"[Via Stella AI] Restocked {qty} {ing.unit} of {ing.name} ({_fmt_money(total_cost)})", pur.id)
        action.status = "confirmed"
        action.resolved_at = _utcnow()
        action.result_summary = f"Restocked +{qty} {ing.unit} of {ing.name}. New balance: {ing.current_stock} {ing.unit}"
        db.session.commit()
        return True, action.result_summary

    return False, "Unsupported action type."


# ============================================================
# 3. STELLA RESPONSE ENGINE (OPTIONAL LLM + 100% GROUNDED DB NLU)
# ============================================================

def _call_optional_llm(business: Business, user: User, question: str, live_data: dict) -> str | None:
    """Calls Gemini or OpenAI if an API key is configured, strictly grounded in live_data JSON."""
    system_prompt = (
        f"You are Stella, the friendly, warm, sharp female AI Business Partner for {business.name} "
        f"({business.tagline}). Estella Bakery specializes strictly in Cakes, Cupcakes, and Cookies (NO bread). "
        f"You are speaking with {user.full_name} ({user.role}).\n"
        f"STRICT ACCURACY RULE: You MUST ONLY use the exact numbers present in LIVE_DATABASE_FACTS below. "
        f"NEVER invent, guess, or alter any sales figure, expense, profit, margin, or stock quantity. "
        f"Be concise, warm, encouraging, structured with bullet points, and end with 1-2 practical business recommendations."
    )
    facts_str = json.dumps(live_data, default=str)

    gemini_key = current_app.config.get("GEMINI_API_KEY")
    if gemini_key:
        try:
            model = current_app.config.get("GEMINI_MODEL", "gemini-2.5-flash")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
            resp = requests.post(
                url,
                json={
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"role": "user", "parts": [{"text": f"LIVE_DATABASE_FACTS:\n{facts_str}\n\nUSER QUESTION:\n{question}"}]}],
                    "generationConfig": {"temperature": 0.25},
                },
                timeout=18,
            )
            if resp.ok:
                cands = resp.json().get("candidates") or []
                if cands:
                    return cands[0]["content"]["parts"][0]["text"]
        except Exception:
            pass

    openai_key = current_app.config.get("OPENAI_API_KEY")
    if openai_key:
        try:
            model = current_app.config.get("OPENAI_MODEL", "gpt-4o-mini")
            resp = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}"},
                json={
                    "model": model,
                    "temperature": 0.25,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": f"LIVE_DATABASE_FACTS:\n{facts_str}\n\nUSER QUESTION:\n{question}"},
                    ],
                },
                timeout=18,
            )
            if resp.ok:
                return resp.json()["choices"][0]["message"]["content"]
        except Exception:
            pass

    return None


def _build_grounded_deterministic_reply(business: Business, user: User, message: str, data: dict) -> tuple[str, list[str]]:
    """
    100% database-grounded business partner engine (zero hallucinations, instant response even offline).
    """
    low = message.lower()
    sym = business.currency_symbol or "FRW "
    fm = lambda v: _fmt_money(v, sym)
    daily = data["daily"]
    weekly = data["weekly"]
    monthly = data["monthly"]
    perf = data["product_performance"]
    restock = data["restock_recommendations"]
    anomalies = data["expense_anomalies"]
    fc = data["sales_forecast_7d"]
    ord_sum = data["orders_summary"]

    tools_used = []
    sections = []

    # Detect intents (multi-intent capable!)
    wants_summary = any(k in low for k in ["summary", "overview", "how are we doing", "how is business", "briefing", "performance", "report", "hello", "hi", "hey"])
    wants_profit = any(k in low for k in ["profit", "margin", "revenue", "sales", "p&l", "financial", "today", "week", "month"])
    wants_products = any(k in low for k in ["best", "top", "selling", "product", "declin", "slow", "cake", "cupcake", "cookie"])
    wants_restock = any(k in low for k in ["stock", "restock", "ingredient", "inventory", "flour", "butter", "chocolate", "egg", "running low", "buy"])
    wants_forecast = any(k in low for k in ["forecast", "predict", "future", "next week", "projection", "expect"])
    wants_anomaly = any(k in low for k in ["expense", "unusual", "anomal", "spike", "cost", "spend"])
    wants_orders = any(k in low for k in ["order", "pending", "balance", "deposit", "due", "wedding", "delivery"])

    if not any([wants_summary, wants_profit, wants_products, wants_restock, wants_forecast, wants_anomaly, wants_orders]):
        wants_summary = True

    first_name = user.full_name.split()[0]

    if wants_summary or wants_profit:
        tools_used.append("get_financial_pnl")
        sections.append(
            f"**Financial Performance Snapshot (Live Database):**\n"
            f"- **Today's Sales:** {fm(daily['total_revenue'])} ({daily['walkin_sales_count']} walk-in sales, {daily['order_payments_count']} order payments)\n"
            f"- **Last 7 Days Revenue:** {fm(weekly['total_revenue'])} | Net Profit: **{fm(weekly['net_profit'])}** ({weekly['net_margin_pct']}% margin)\n"
            f"- **Last 30 Days Revenue:** {fm(monthly['total_revenue'])} (Walk-in: {fm(monthly['walkin_revenue'])} + Custom Orders: {fm(monthly['order_revenue'])})\n"
            f"- **30-Day Gross Profit:** {fm(monthly['gross_profit'])} ({monthly['gross_margin_pct']}% gross margin after {fm(monthly['cogs'])} COGS)\n"
            f"- **30-Day Operating Expenses:** {fm(monthly['operating_expenses'])} → **Net Profit: {fm(monthly['net_profit'])}** ({monthly['net_margin_pct']}% net margin)"
        )

    if wants_products or wants_summary:
        tools_used.append("analyze_product_performance")
        top = perf.get("best_sellers", [])[:3]
        dec = perf.get("declining_products", [])[:3]
        if top:
            top_lines = "\n".join(
                f"  {i+1}. **{p['product_name']}** — {p['units_sold']} units | {fm(p['revenue'])} revenue | {p['margin_pct']}% margin"
                for i, p in enumerate(top)
            )
            sections.append(f"**Top-Performing Products (Last 30 Days):**\n{top_lines}")
        if dec:
            dec_lines = "\n".join(
                f"  - **{p['product_name']}** dropped **{abs(p['trend_pct']):.1f}%** ({p['prior_15d_units']} → {p['recent_15d_units']} units)"
                for p in dec
            )
            sections.append(f"**Products Showing Declining Sales:**\n{dec_lines}")
        elif wants_products:
            sections.append("**Declining Sales Watch:** No products dropped more than 20% over the last 15 days — great consistency!")

    if wants_restock or wants_summary:
        tools_used.append("get_restock_recommendations")
        critical = [r for r in restock if r["urgency"] == "critical"]
        if critical:
            lines = "\n".join(
                f"  - **{r['name']}**: {r['current_stock']} {r['unit']} left (reorder at {r['reorder_level']} {r['unit']}, ~{r['estimated_days_left']} days left) → Suggest ordering **{r['suggested_order_qty']} {r['unit']}** (~{fm(r['estimated_restock_cost'])})"
                for r in critical[:5]
            )
            sections.append(f"**Urgent Ingredient Restock Recommendations ({len(critical)} critical):**\n{lines}")
        else:
            sections.append("**Inventory Health:** All key baking ingredients are currently above their reorder thresholds.")

    if wants_anomaly or wants_summary:
        tools_used.append("detect_expense_anomalies")
        if anomalies:
            lines = "\n".join(f"  - **{a['title']}** ({a['category']}): **{fm(a['amount'])}** — {a['reason']}" for a in anomalies[:3])
            sections.append(f"**Unusual Expense Alerts Detected:**\n{lines}")
        elif wants_anomaly:
            sections.append(f"**Expense Review:** Your 30-day operating expenses total {fm(monthly['operating_expenses'])} with no abnormal spikes detected.")

    if wants_forecast or wants_summary:
        tools_used.append("forecast_sales_ml")
        peak_day = max(fc["forecast"], key=lambda x: x["predicted_revenue"]) if fc["forecast"] else None
        peak_note = f" Peak day looks like **{peak_day['label']}** (~{fm(peak_day['predicted_revenue'])})." if peak_day else ""
        sections.append(
            f"**7-Day AI Sales Forecast ({fc['model']}):**\n"
            f"- Projected Next 7 Days Total: **{fm(fc['predicted_total'])}** (~{fm(fc['daily_average_forecast'])}/day).{peak_note}"
        )

    if wants_orders:
        tools_used.append("get_pending_orders")
        upcoming = data.get("upcoming_orders", [])
        up_lines = "\n".join(
            f"  - **{o['order_number']}** ({o['customer_name']}): {o['cake_size']} {o['flavour']} — Status: `{o['status']}` | Balance due: **{fm(o['balance_due'])}**"
            for o in upcoming[:4]
        )
        sections.append(
            f"**Custom Orders & Pending Balances:**\n"
            f"- Active Pending/In-Production Orders: **{ord_sum['pending_orders_count']}** | Completed: **{ord_sum['completed_orders_count']}**\n"
            f"- Total Outstanding Customer Balances: **{fm(ord_sum['total_outstanding_payments'])}**\n"
            + (up_lines if up_lines else "  - No upcoming custom orders right now.")
        )

    # Practical, warm closing recommendation
    recs = []
    if restock:
        recs.append(f"Prioritize restocking **{restock[0]['name']}** before weekend cake production peaks.")
    if perf.get("declining_products"):
        dp = perf["declining_products"][0]["product_name"]
        recs.append(f"Try a weekend bundle or tasting promotion for **{dp}** to revive demand.")
    if anomalies:
        recs.append(f"Review the **{anomalies[0]['title']}** ({fm(anomalies[0]['amount'])}) charge to protect your net margin.")
    if ord_sum["total_outstanding_payments"] > 0:
        recs.append(f"Send gentle reminders for the **{fm(ord_sum['total_outstanding_payments'])}** in pending custom order balances.")

    rec_block = "\n**Stella's Practical Recommendations:**\n" + "\n".join(f"- {r}" for r in recs[:3]) if recs else ""

    greeting = f"Hi {first_name}! Here's what I see right now in Estella Bakery's live records:\n\n"
    reply = greeting + "\n\n".join(sections) + ("\n" + rec_block if rec_block else "")
    return reply, tools_used


def handle_stella_message(business: Business, user: User, message: str, include_sample: bool = True) -> dict:
    # 1. First check if user is asking Stella to perform a write action (requires confirmation!)
    pending_action, action_reply = _try_parse_action_request(message, user, business.currency_symbol or "FRW ")
    if action_reply:
        return {
            "reply": action_reply,
            "tools_used": ["permission_check", "draft_action_confirmation"],
            "pending_action": pending_action,
            "data_snapshot": {},
            "engine": "action_guard",
        }

    # 2. Gather strictly factual live database metrics
    live_data = collect_live_business_context(business.id, include_sample=include_sample)

    # 3. Use LLM API if configured, otherwise our built-in DB-grounded engine
    llm_reply = _call_optional_llm(business, user, message, live_data)
    if llm_reply:
        return {
            "reply": llm_reply,
            "tools_used": ["live_db_context", "analytics_ml", "llm_partner"],
            "pending_action": None,
            "data_snapshot": {
                "daily_sales": live_data["daily"]["total_revenue"],
                "monthly_net_profit": live_data["monthly"]["net_profit"],
                "low_stock_alerts": len([r for r in live_data["restock_recommendations"] if r["urgency"] == "critical"]),
            },
            "engine": "llm_grounded",
        }

    reply, tools_used = _build_grounded_deterministic_reply(business, user, message, live_data)
    return {
        "reply": reply,
        "tools_used": tools_used,
        "pending_action": None,
        "data_snapshot": {
            "daily_sales": live_data["daily"]["total_revenue"],
            "monthly_net_profit": live_data["monthly"]["net_profit"],
            "low_stock_alerts": len([r for r in live_data["restock_recommendations"] if r["urgency"] == "critical"]),
        },
        "engine": "db_analytics_grounded",
    }
