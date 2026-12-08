from app.routes.auth import auth_bp
from app.routes.dashboard import dashboard_bp
from app.routes.products import products_bp
from app.routes.customers_orders import orders_bp
from app.routes.sales import sales_bp
from app.routes.inventory import inventory_bp
from app.routes.production import production_bp
from app.routes.expenses import expenses_bp
from app.routes.employees import employees_bp
from app.routes.reports import reports_bp
from app.routes.ai import ai_bp

ALL_BLUEPRINTS = [
    auth_bp,
    dashboard_bp,
    products_bp,
    orders_bp,
    sales_bp,
    inventory_bp,
    production_bp,
    expenses_bp,
    employees_bp,
    reports_bp,
    ai_bp,
]
