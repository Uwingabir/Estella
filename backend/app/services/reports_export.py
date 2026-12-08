import io
from pathlib import Path
from datetime import datetime, timezone
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from app.models import Business, Sale, CustomOrder, Expense, Ingredient, ProductionBatch
from app.utils.finance import compute_financial_summary, get_period_range
from app.services.analytics_ml import analyze_product_performance


ESPRESSO = colors.HexColor("#2B1209")
GOLD = colors.HexColor("#C9922B")
CREAM = colors.HexColor("#FBF6EE")
SOFT_BEIGE = colors.HexColor("#EFE3D1")
MUTED = colors.HexColor("#6D4E3D")


def build_report_data(business_id: int, period: str = "month", start_date=None, end_date=None, include_sample: bool = True) -> dict:
    start, end = get_period_range(period, start_date, end_date)
    pnl = compute_financial_summary(business_id, start, end, include_sample)
    perf = analyze_product_performance(business_id, include_sample)

    sales_q = Sale.query.filter(Sale.business_id == business_id, Sale.sold_at >= start, Sale.sold_at < end)
    orders_q = CustomOrder.query.filter(CustomOrder.business_id == business_id, CustomOrder.created_at >= start, CustomOrder.created_at < end)
    exp_q = Expense.query.filter(Expense.business_id == business_id, Expense.incurred_at >= start, Expense.incurred_at < end)
    ing_q = Ingredient.query.filter_by(business_id=business_id)
    batch_q = ProductionBatch.query.filter(ProductionBatch.business_id == business_id, ProductionBatch.created_at >= start, ProductionBatch.created_at < end)

    if not include_sample:
        sales_q = sales_q.filter(Sale.is_sample_data.is_(False))
        orders_q = orders_q.filter(CustomOrder.is_sample_data.is_(False))
        exp_q = exp_q.filter(Expense.is_sample_data.is_(False))
        ing_q = ing_q.filter(Ingredient.is_sample_data.is_(False))
        batch_q = batch_q.filter(ProductionBatch.is_sample_data.is_(False))

    return {
        "period": period,
        "start": start,
        "end": end,
        "financials": pnl,
        "product_performance": perf,
        "sales": [s.to_dict() for s in sales_q.order_by(Sale.sold_at.desc()).all()],
        "orders": [o.to_dict() for o in orders_q.order_by(CustomOrder.created_at.desc()).all()],
        "expenses": [e.to_dict() for e in exp_q.order_by(Expense.incurred_at.desc()).all()],
        "inventory": [i.to_dict() for i in ing_q.order_by(Ingredient.name.asc()).all()],
        "production": [b.to_dict() for b in batch_q.order_by(ProductionBatch.created_at.desc()).all()],
    }


def generate_pdf_report(business: Business, report: dict) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, rightMargin=40, leftMargin=40, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("EstellaTitle", parent=styles["Heading1"], textColor=ESPRESSO, fontSize=18, spaceAfter=4)
    sub_style = ParagraphStyle("EstellaSub", parent=styles["Normal"], textColor=MUTED, fontSize=9.5, spaceAfter=12)
    h2_style = ParagraphStyle("EstellaH2", parent=styles["Heading2"], textColor=ESPRESSO, fontSize=13, spaceBefore=14, spaceAfter=6)
    note_style = ParagraphStyle("EstellaNote", parent=styles["Normal"], textColor=MUTED, fontSize=8.5, leading=11)

    sym = business.currency_symbol or "FRW "
    def fmt_money(val: float) -> str:
        if "FRW" in sym.upper() or "RWF" in sym.upper():
            return f"{sym.strip()} {val:,.0f}"
        return f"{sym}{val:,.2f}"
    elements = []

    # Header with Estella Bakery logo
    logo_path = Path(__file__).resolve().parent.parent / "estella-logo.jpg"
    header_left = []
    if logo_path.exists():
        img = Image(str(logo_path), width=0.85 * inch, height=0.85 * inch)
        header_left.append(img)

    title_block = [
        Paragraph(f"<b>{business.name}</b> — Business Performance Report", title_style),
        Paragraph(
            f"{business.tagline} &nbsp;|&nbsp; Period: <b>{report['period'].upper()}</b> "
            f"({report['start'].strftime('%b %d, %Y')} – {report['end'].strftime('%b %d, %Y')}) &nbsp;|&nbsp; "
            f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            sub_style,
        ),
    ]
    if header_left:
        header_tbl = Table([[header_left[0], title_block]], colWidths=[1.0 * inch, 6.2 * inch])
        header_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
        elements.append(header_tbl)
    else:
        elements.extend(title_block)

    elements.append(Spacer(1, 10))

    # 1. Profit & Loss Summary
    fin = report["financials"]
    elements.append(Paragraph("1. Profit & Loss Financial Summary", h2_style))
    pnl_rows = [
        ["Metric", "Amount", "Notes"],
        ["Walk-in POS Sales Revenue", fmt_money(fin["walkin_revenue"]), f"{fin['walkin_sales_count']} transactions"],
        ["Custom Orders Revenue Collected", fmt_money(fin["order_revenue"]), f"{fin['order_payments_count']} payments"],
        ["Total Revenue", fmt_money(fin["total_revenue"]), "Combined recognized revenue"],
        ["Less: Cost of Goods Sold (COGS)", f"-{fmt_money(fin['cogs'])}", f"Includes {fmt_money(fin['waste_cost'])} production waste"],
        ["Gross Profit", fmt_money(fin["gross_profit"]), f"Gross Margin: {fin['gross_margin_pct']}%"],
        ["Less: Operating Expenses (OPEX)", f"-{fmt_money(fin['operating_expenses'])}", "Excludes inventory purchases (no double count)"],
        ["Net Profit", fmt_money(fin["net_profit"]), f"Net Margin: {fin['net_margin_pct']}%"],
        ["Ingredient Purchases (Cash Outflow)", fmt_money(fin["ingredient_purchases_cash"]), "Recorded as inventory asset"],
    ]
    pnl_table = Table(pnl_rows, colWidths=[2.6 * inch, 1.4 * inch, 3.2 * inch])
    pnl_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), ESPRESSO),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM]),
        ("BACKGROUND", (0, 3), (-1, 3), SOFT_BEIGE),
        ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold"),
        ("BACKGROUND", (0, 7), (-1, 7), SOFT_BEIGE),
        ("FONTNAME", (0, 7), (-1, 7), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9C7B2")),
        ("ALIGN", (1, 1), (1, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    elements.append(pnl_table)
    elements.append(Spacer(1, 6))
    elements.append(Paragraph(f"<i>Accounting Note: {fin['accounting_note']}</i>", note_style))

    # 2. Top Products Performance
    elements.append(Paragraph("2. Best-Selling Products", h2_style))
    prod_rows = [["Product", "Category", "Units Sold", "Revenue", "Margin"]]
    for p in report["product_performance"]["best_sellers"][:8]:
        prod_rows.append([
            p["product_name"][:38],
            p["category"],
            str(p["units_sold"]),
            fmt_money(p["revenue"]),
            f"{p['margin_pct']}%",
        ])
    if len(prod_rows) == 1:
        prod_rows.append(["No product sales recorded in this period", "-", "0", fmt_money(0), "0%"])
    pt = Table(prod_rows, colWidths=[2.9 * inch, 1.1 * inch, 0.9 * inch, 1.2 * inch, 1.1 * inch])
    pt.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), GOLD),
        ("TEXTCOLOR", (0, 0), (-1, 0), ESPRESSO),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM]),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9C7B2")),
        ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(pt)

    # 3. Low Stock Inventory Snapshot
    elements.append(Paragraph("3. Inventory & Low-Stock Alerts", h2_style))
    inv_rows = [["Ingredient", "Category", "Stock", "Reorder Level", "Status"]]
    for i in report["inventory"][:12]:
        inv_rows.append([
            i["name"][:32],
            i["category"],
            f"{i['current_stock']} {i['unit']}",
            f"{i['reorder_level']} {i['unit']}",
            "LOW STOCK" if i["is_low_stock"] else "Healthy",
        ])
    it = Table(inv_rows, colWidths=[2.5 * inch, 1.3 * inch, 1.1 * inch, 1.2 * inch, 1.1 * inch])
    it.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), ESPRESSO),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM]),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D9C7B2")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(it)

    doc.build(elements)
    return buf.getvalue()


def generate_excel_report(business: Business, report: dict) -> bytes:
    buf = io.BytesIO()
    fin = report["financials"]

    pnl_df = pd.DataFrame([
        {"Metric": "Business", "Value": business.name},
        {"Metric": "Report Period", "Value": report["period"]},
        {"Metric": "Walk-in Revenue", "Value": fin["walkin_revenue"]},
        {"Metric": "Custom Orders Revenue", "Value": fin["order_revenue"]},
        {"Metric": "Total Revenue", "Value": fin["total_revenue"]},
        {"Metric": "Cost of Goods Sold (COGS)", "Value": fin["cogs"]},
        {"Metric": "Gross Profit", "Value": fin["gross_profit"]},
        {"Metric": "Gross Margin (%)", "Value": fin["gross_margin_pct"]},
        {"Metric": "Operating Expenses (OPEX)", "Value": fin["operating_expenses"]},
        {"Metric": "Net Profit", "Value": fin["net_profit"]},
        {"Metric": "Net Margin (%)", "Value": fin["net_margin_pct"]},
        {"Metric": "Ingredient Purchases (Cash Outflow)", "Value": fin["ingredient_purchases_cash"]},
        {"Metric": "Net Cash Flow", "Value": fin["net_cash_flow"]},
    ])

    sales_df = pd.DataFrame([
        {
            "Receipt #": s["receipt_number"],
            "Date": s["sold_at"],
            "Customer": s["customer_name"],
            "Cashier": s["cashier_name"],
            "Payment Method": s["payment_method"],
            "Subtotal": s["subtotal"],
            "Discount": s["discount_amount"],
            "Total": s["total_amount"],
            "COGS": s["total_cost"],
            "Gross Profit": s["gross_profit"],
            "Sample Data": s["is_sample_data"],
        }
        for s in report["sales"]
    ])

    orders_df = pd.DataFrame([
        {
            "Order #": o["order_number"],
            "Customer": o["customer_name"],
            "Phone": o["customer_phone"],
            "Item Type": o["item_type"],
            "Size": o["cake_size"],
            "Flavour": o["flavour"],
            "Due Date": o["due_date"],
            "Status": o["status"],
            "Total Price": o["total_price"],
            "Amount Paid": o["amount_paid"],
            "Balance Due": o["balance_due"],
        }
        for o in report["orders"]
    ])

    expenses_df = pd.DataFrame([
        {
            "Date": e["incurred_at"],
            "Category": e["category"],
            "Title": e["title"],
            "Vendor": e["vendor"],
            "Amount": e["amount"],
            "Payment Method": e["payment_method"],
            "Counts as OPEX": e["counts_as_opex"],
            "Recorded By": e["recorded_by"],
        }
        for e in report["expenses"]
    ])

    inv_df = pd.DataFrame([
        {
            "Ingredient": i["name"],
            "Category": i["category"],
            "Current Stock": i["current_stock"],
            "Unit": i["unit"],
            "Reorder Level": i["reorder_level"],
            "Unit Cost": i["unit_cost"],
            "Stock Value": i["stock_value"],
            "Low Stock": i["is_low_stock"],
            "Supplier": i["supplier_name"],
        }
        for i in report["inventory"]
    ])

    prod_df = pd.DataFrame(report["product_performance"]["all_products"])

    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pnl_df.to_excel(writer, sheet_name="P&L Summary", index=False)
        (sales_df if not sales_df.empty else pd.DataFrame([{"Notice": "No sales"}])).to_excel(writer, sheet_name="Walk-in Sales", index=False)
        (orders_df if not orders_df.empty else pd.DataFrame([{"Notice": "No orders"}])).to_excel(writer, sheet_name="Custom Orders", index=False)
        (expenses_df if not expenses_df.empty else pd.DataFrame([{"Notice": "No expenses"}])).to_excel(writer, sheet_name="Expenses", index=False)
        (inv_df if not inv_df.empty else pd.DataFrame([{"Notice": "No inventory"}])).to_excel(writer, sheet_name="Inventory", index=False)
        (prod_df if not prod_df.empty else pd.DataFrame([{"Notice": "No product sales"}])).to_excel(writer, sheet_name="Product Performance", index=False)

    return buf.getvalue()
