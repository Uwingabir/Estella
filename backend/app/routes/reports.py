import io
from flask import Blueprint, request, jsonify, send_file
from app.extensions import db
from app.models import Business
from app.utils.auth import auth_required, get_current_user, log_activity
from app.services.analytics_ml import (
    forecast_sales,
    analyze_product_performance,
    detect_expense_anomalies,
    get_restock_recommendations,
)
from app.services.reports_export import build_report_data, generate_pdf_report, generate_excel_report

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.route("/overview", methods=["GET"])
@auth_required(permission="view_reports")
def report_overview():
    user = get_current_user()
    period = request.args.get("period", "month")
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")
    include_sample = request.args.get("include_sample", "true").lower() != "false"

    report = build_report_data(user.business_id, period, start_date, end_date, include_sample)
    forecast = forecast_sales(user.business_id, horizon_days=7, include_sample=include_sample)
    anomalies = detect_expense_anomalies(user.business_id, include_sample=include_sample)
    restock = get_restock_recommendations(user.business_id, include_sample=include_sample)

    return jsonify({
        "period": report["period"],
        "start": report["start"].isoformat(),
        "end": report["end"].isoformat(),
        "financials": report["financials"],
        "product_performance": report["product_performance"],
        "sales_count": len(report["sales"]),
        "orders_count": len(report["orders"]),
        "expenses_count": len(report["expenses"]),
        "production_count": len(report["production"]),
        "forecast_7d": forecast,
        "expense_anomalies": anomalies,
        "restock_recommendations": restock,
    })


@reports_bp.route("/export/pdf", methods=["GET"])
@auth_required(permission="export_reports")
def export_pdf():
    user = get_current_user()
    business = db.session.get(Business, user.business_id)
    period = request.args.get("period", "month")
    include_sample = request.args.get("include_sample", "true").lower() != "false"

    report = build_report_data(user.business_id, period, request.args.get("start_date"), request.args.get("end_date"), include_sample)
    pdf_bytes = generate_pdf_report(business, report)
    log_activity(user, "export_pdf_report", "report", f"Exported {period} PDF performance report")
    db.session.commit()

    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"estella-bakery-{period}-report.pdf",
    )


@reports_bp.route("/export/excel", methods=["GET"])
@auth_required(permission="export_reports")
def export_excel():
    user = get_current_user()
    business = db.session.get(Business, user.business_id)
    period = request.args.get("period", "month")
    include_sample = request.args.get("include_sample", "true").lower() != "false"

    report = build_report_data(user.business_id, period, request.args.get("start_date"), request.args.get("end_date"), include_sample)
    xlsx_bytes = generate_excel_report(business, report)
    log_activity(user, "export_excel_report", "report", f"Exported {period} Excel performance workbook")
    db.session.commit()

    return send_file(
        io.BytesIO(xlsx_bytes),
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        as_attachment=True,
        download_name=f"estella-bakery-{period}-report.xlsx",
    )
