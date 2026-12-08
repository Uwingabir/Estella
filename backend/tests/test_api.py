import pytest
from app import create_app
from app.config import TestingConfig
from app.extensions import db
from app.utils.seed import seed_initial_data


@pytest.fixture
def client():
    app = create_app(TestingConfig)
    with app.app_context():
        db.create_all()
        seed_initial_data()
    with app.test_client() as c:
        yield c


def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.get_json()
    return resp.get_json()["access_token"]


def test_health_and_rbac(client):
    assert client.get("/api/health").status_code == 200
    owner_token = _login(client, "gideonsafi@gmail.com", "Estella123@")
    staff_token = _login(client, "daniel.staff@gmail.com", "Staff2026!")

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {owner_token}"}).get_json()
    assert me["user"]["full_name"] == "Gideon"
    assert me["business"]["email"] == ""

    # Owner can view employees and financials
    assert client.get("/api/employees", headers={"Authorization": f"Bearer {owner_token}"}).status_code == 200
    assert client.get("/api/expenses", headers={"Authorization": f"Bearer {owner_token}"}).status_code == 200

    # Staff cannot view employees or financials
    assert client.get("/api/employees", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 403
    assert client.get("/api/expenses", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 403
    # Staff CAN access dashboard & record sales
    assert client.get("/api/dashboard", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 200


def test_no_bread_rule_and_product_crud(client):
    token = _login(client, "gideonsafi@gmail.com", "Estella123@")
    hdr = {"Authorization": f"Bearer {token}"}
    cats = client.get("/api/products/categories", headers=hdr).get_json()["categories"]
    assert all("bread" not in c["name"].lower() for c in cats)

    bad = client.post("/api/products", headers=hdr, json={"name": "Sourdough Bread", "category_id": cats[0]["id"], "selling_price": 8})
    assert bad.status_code == 400

    good = client.post("/api/products", headers=hdr, json={
        "name": "Pistachio Rose Celebration Cake",
        "category_id": cats[0]["id"],
        "selling_price": 56.0,
        "unit_cost": 18.0,
        "stock_quantity": 4,
    })
    assert good.status_code == 201
    assert good.get_json()["product"]["profit_margin_pct"] > 60


def test_accounting_no_double_counting(client):
    token = _login(client, "gideonsafi@gmail.com", "Estella123@")
    hdr = {"Authorization": f"Bearer {token}"}

    before = client.get("/api/expenses?period=month", headers=hdr).get_json()["financial_summary"]

    # Record an ingredient purchase expense — must NOT increase Operating Expenses!
    r = client.post("/api/expenses", headers=hdr, json={
        "category": "ingredient_purchase",
        "title": "Bulk Flour Order",
        "amount": 250.0,
        "payment_method": "bank_transfer",
    })
    assert r.status_code == 201
    assert r.get_json()["expense"]["counts_as_opex"] is False

    after = client.get("/api/expenses?period=month", headers=hdr).get_json()["financial_summary"]
    assert after["operating_expenses"] == before["operating_expenses"]
    assert after["net_profit"] == before["net_profit"]
    assert after["ingredient_purchases_cash"] >= before["ingredient_purchases_cash"] + 250.0


def test_production_consumes_ingredients_and_updates_stock(client):
    token = _login(client, "gideonsafi@gmail.com", "Estella123@")
    hdr = {"Authorization": f"Bearer {token}"}

    prods = client.get("/api/products", headers=hdr).get_json()["products"]
    choc_cake = next(p for p in prods if p["sku"] == "CAK-001")
    stock_before = choc_cake["stock_quantity"]

    batch = client.post("/api/production/batches", headers=hdr, json={
        "product_id": choc_cake["id"],
        "planned_quantity": 5,
    }).get_json()["batch"]

    done = client.post(f"/api/production/batches/{batch['id']}/complete", headers=hdr, json={
        "produced_quantity": 5,
        "waste_quantity": 1,
        "waste_reason": "Damaged edge",
    })
    assert done.status_code == 200
    assert len(done.get_json()["consumed_ingredients"]) > 0

    prods_after = client.get("/api/products", headers=hdr).get_json()["products"]
    choc_after = next(p for p in prods_after if p["sku"] == "CAK-001")
    assert choc_after["stock_quantity"] == stock_before + 4  # 5 produced - 1 waste


def test_reports_ml_and_stella_ai_action_confirmation(client):
    token = _login(client, "gideonsafi@gmail.com", "Estella123@")
    hdr = {"Authorization": f"Bearer {token}"}

    # Reports + ML
    rep = client.get("/api/reports/overview?period=month", headers=hdr)
    assert rep.status_code == 200
    body = rep.get_json()
    assert len(body["forecast_7d"]["forecast"]) == 7
    assert len(body["expense_anomalies"]) >= 1  # detects our $690 electricity surge

    # PDF & Excel exports
    pdf = client.get("/api/reports/export/pdf?period=month", headers=hdr)
    assert pdf.status_code == 200 and pdf.data[:4] == b"%PDF"
    xlsx = client.get("/api/reports/export/excel?period=month", headers=hdr)
    assert xlsx.status_code == 200 and xlsx.data[:2] == b"PK"

    # Stella grounded query
    chat1 = client.post("/api/ai/chat", headers=hdr, json={"message": "Give me a business summary and restock recommendations"})
    assert chat1.status_code == 200
    assert "Financial Performance" in chat1.get_json()["assistant_message"]["content"]

    # Stella confirmation-gated action (FRW)
    chat2 = client.post("/api/ai/chat", headers=hdr, json={"message": "Record an electricity expense of 95,000 FRW paid via mobile money"})
    assert chat2.status_code == 200
    pending = chat2.get_json()["assistant_message"]["pending_action"]
    assert pending is not None and pending["status"] == "pending"
    assert pending["payload"]["amount"] == 95000.0

    confirm = client.post(f"/api/ai/actions/{pending['id']}/confirm", headers=hdr)
    assert confirm.status_code == 200
    assert confirm.get_json()["action"]["status"] == "confirmed"
