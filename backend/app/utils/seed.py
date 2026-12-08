import random
from datetime import datetime, timedelta, timezone
from app.extensions import db
from app.models import (
    Business,
    User,
    ActivityLog,
    ProductCategory,
    Product,
    Customer,
    CustomOrder,
    OrderPayment,
    Sale,
    SaleItem,
    Ingredient,
    InventoryPurchase,
    StockMovement,
    Recipe,
    RecipeItem,
    ProductionBatch,
    Expense,
    DEFAULT_ROLE_PERMISSIONS,
)


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def ensure_real_owner_and_remove_company_email():
    """Migrates any previously seeded database off placeholder @estellabakery.com emails to Gideon's real account."""
    changed = False
    business = Business.query.first()
    if business and business.email and "estellabakery.com" in business.email.lower():
        business.email = ""
        changed = True

    old_owner = User.query.filter_by(email="owner@estellabakery.com").first()
    gideon = User.query.filter_by(email="gideonsafi@gmail.com").first()
    if old_owner and not gideon:
        old_owner.full_name = "Gideon"
        old_owner.email = "gideonsafi@gmail.com"
        old_owner.job_title = "Owner"
        old_owner.set_password("Estella123@")
        changed = True

    old_mgr = User.query.filter_by(email="manager@estellabakery.com").first()
    if old_mgr and not User.query.filter_by(email="grace.manager@gmail.com").first():
        old_mgr.email = "grace.manager@gmail.com"
        changed = True

    old_staff = User.query.filter_by(email="staff@estellabakery.com").first()
    if old_staff and not User.query.filter_by(email="daniel.staff@gmail.com").first():
        old_staff.email = "daniel.staff@gmail.com"
        changed = True

    if changed:
        db.session.commit()


def seed_initial_data():
    """Creates Estella Bakery business, owner Gideon, and realistic sample demonstration data."""
    if Business.query.first():
        ensure_real_owner_and_remove_company_email()
        return

    rng = random.Random(42)
    now = utcnow()

    # 1. Business Profile (No company email)
    business = Business(
        name="Estella Bakery",
        slug="estella-bakery",
        business_type="bakery",
        tagline="Sweet Moments, Always",
        currency_code="RWF",
        currency_symbol="FRW ",
        phone="+250 788 284 991",
        email="",
        address="KG 14 Ave, Kimihurura, Kigali",
        logo_url="/estella-logo.jpg",
        settings_json={
            "specialties": ["Cakes", "Cupcakes", "Cookies"],
            "produces_bread": False,
            "tax_rate": 0.0,
            "demo_mode_active": True,
        },
    )
    db.session.add(business)
    db.session.flush()

    # 2. Accounts (Owner: Gideon + sample Manager & Employee)
    owner = User(
        business_id=business.id,
        full_name="Gideon",
        email="gideonsafi@gmail.com",
        phone="+250 788 284 991",
        role="owner",
        job_title="Owner",
        permissions=DEFAULT_ROLE_PERMISSIONS["owner"],
        is_active=True,
    )
    owner.set_password("Estella123@")

    manager = User(
        business_id=business.id,
        full_name="Grace Kamau",
        email="grace.manager@gmail.com",
        phone="+250 788 284 992",
        role="manager",
        job_title="Bakery Operations Manager",
        permissions=DEFAULT_ROLE_PERMISSIONS["manager"],
        is_active=True,
    )
    manager.set_password("Manager2026!")

    baker = User(
        business_id=business.id,
        full_name="Daniel Osei",
        email="daniel.staff@gmail.com",
        phone="+250 788 284 993",
        role="employee",
        job_title="Pastry Chef & Counter Associate",
        permissions=DEFAULT_ROLE_PERMISSIONS["employee"],
        is_active=True,
    )
    baker.set_password("Staff2026!")

    db.session.add_all([owner, manager, baker])
    db.session.flush()

    # 3. Categories (Strictly Cakes, Cupcakes, Cookies - NO Bread)
    cat_cakes = ProductCategory(
        business_id=business.id,
        name="Cakes",
        description="Handcrafted celebration, layer, and bespoke custom cakes",
        display_order=1,
    )
    cat_cupcakes = ProductCategory(
        business_id=business.id,
        name="Cupcakes",
        description="Signature buttercream-swirled gourmet cupcakes & gift boxes",
        display_order=2,
    )
    cat_cookies = ProductCategory(
        business_id=business.id,
        name="Cookies",
        description="Artisan soft-baked cookies, chocolate chunk & decorated cookie sets",
        display_order=3,
    )
    db.session.add_all([cat_cakes, cat_cupcakes, cat_cookies])
    db.session.flush()

    # 4. Ingredients (Flour, Sugar, Eggs, Butter, Milk, Chocolate, Baking Powder, Packaging, etc.)
    ingredients_spec = [
        ("All-Purpose Cake Flour", "Baking", "kg", 18.5, 20.0, 1600, "Kigali Golden Mill"),
        ("Caster Sugar", "Baking", "kg", 26.0, 15.0, 1800, "SweetHarvest Rwanda"),
        ("Fresh Farm Eggs", "Dairy", "trays", 6.0, 8.0, 4800, "Bugesera Poultry Farm"),
        ("Unsalted European Butter", "Dairy", "kg", 11.5, 10.0, 9500, "Inyange & Creamery Direct"),
        ("Whole Fresh Milk", "Dairy", "liters", 14.0, 12.0, 1200, "Inyange & Creamery Direct"),
        ("Belgian Dark Chocolate Couverture", "Chocolate & Flavours", "kg", 4.2, 6.0, 16500, "ChocoCraft Imports"),
        ("Baking Powder", "Baking", "kg", 3.4, 1.5, 6500, "Kigali Golden Mill"),
        ("Madagascar Vanilla Extract", "Chocolate & Flavours", "liters", 1.8, 1.0, 28000, "Aroma Gourmet Co."),
        ("Dutch Cocoa Powder", "Chocolate & Flavours", "kg", 6.5, 3.0, 11000, "ChocoCraft Imports"),
        ("Whipped Cream Cheese", "Dairy", "kg", 7.2, 5.0, 8800, "Inyange & Creamery Direct"),
        ("Gold-Ribbon Cake Boxes (8-10 in)", "Packaging", "pcs", 22.0, 30.0, 1500, "LuxePack Kigali"),
        ("Cupcake 6-Slot Window Boxes", "Packaging", "pcs", 68.0, 40.0, 950, "LuxePack Kigali"),
        ("Cookie Kraft Gift Pouches", "Packaging", "pcs", 110.0, 50.0, 400, "LuxePack Kigali"),
    ]
    ingredients = {}
    for name, cat, unit, stock, reorder, cost, supplier in ingredients_spec:
        ing = Ingredient(
            business_id=business.id,
            name=name,
            category=cat,
            unit=unit,
            current_stock=stock,
            reorder_level=reorder,
            unit_cost=cost,
            supplier_name=supplier,
            supplier_contact="+1 (555) 410-2200",
            is_sample_data=True,
        )
        db.session.add(ing)
        ingredients[name] = ing
    db.session.flush()

    # Historical ingredient purchases over last 30 days
    for days_ago, ing_name, qty, method in [
        (28, "All-Purpose Cake Flour", 40, "bank_transfer"),
        (25, "Unsalted European Butter", 20, "bank_transfer"),
        (22, "Belgian Dark Chocolate Couverture", 12, "mobile_money"),
        (19, "Fresh Farm Eggs", 18, "cash"),
        (15, "Caster Sugar", 35, "bank_transfer"),
        (12, "Gold-Ribbon Cake Boxes (8-10 in)", 60, "mobile_money"),
        (8, "Whole Fresh Milk", 25, "cash"),
        (5, "Unsalted European Butter", 12, "mobile_money"),
        (3, "Fresh Farm Eggs", 10, "cash"),
    ]:
        ing = ingredients[ing_name]
        p_date = now - timedelta(days=days_ago, hours=rng.randint(1, 6))
        total = round(qty * ing.unit_cost, 2)
        pur = InventoryPurchase(
            business_id=business.id,
            ingredient_id=ing.id,
            quantity=qty,
            unit_cost=ing.unit_cost,
            total_cost=total,
            supplier_name=ing.supplier_name,
            payment_method=method,
            invoice_ref=f"INV-{1000 + days_ago}",
            notes="Scheduled bakery stock replenishment",
            recorded_by_id=manager.id,
            is_sample_data=True,
            purchased_at=p_date,
        )
        db.session.add(pur)
        db.session.flush()
        db.session.add(
            StockMovement(
                business_id=business.id,
                ingredient_id=ing.id,
                movement_type="purchase",
                quantity_change=qty,
                unit_cost=ing.unit_cost,
                balance_after=ing.current_stock,
                reason=f"Purchase #{pur.invoice_ref}",
                reference_type="inventory_purchase",
                reference_id=pur.id,
                recorded_by_id=manager.id,
                is_sample_data=True,
                created_at=p_date,
            )
        )

    # 5. Products (Cakes, Cupcakes, Cookies ONLY - Realistic FRW pricing)
    products_spec = [
        (cat_cakes, "Estella Signature Chocolate Fudge Cake (8\")", "CAK-001", "Rich triple-layer Belgian dark chocolate sponge with velvety ganache", 48000, 16500, 9, True),
        (cat_cakes, "Royal Red Velvet Cream Cheese Cake (8\")", "CAK-002", "Classic cocoa-kissed red velvet sponge with whipped Madagascar cream cheese", 52000, 17500, 7, True),
        (cat_cakes, "Golden Vanilla Bean Celebration Cake (8\")", "CAK-003", "Buttery vanilla bean sponge finished with golden buttercream rosettes", 42000, 14000, 11, True),
        (cat_cakes, "Salted Caramel Espresso Layer Cake (6\")", "CAK-004", "Warm caramel-infused layers with espresso buttercream drip", 36000, 12500, 6, True),
        (cat_cupcakes, "Starlight Vanilla Buttercream Cupcakes (Box of 6)", "CUP-001", "Our iconic gold-star crowned vanilla cupcakes with silky buttercream", 18000, 5800, 16, False),
        (cat_cupcakes, "Belgian Triple Chocolate Cupcakes (Box of 6)", "CUP-002", "Decadent dark chocolate cupcakes filled with molten fudge center", 20000, 6500, 14, False),
        (cat_cupcakes, "Red Velvet Swirl Cupcakes (Box of 6)", "CUP-003", "Velvety crimson cupcakes topped with cream cheese frosting", 21000, 6800, 12, False),
        (cat_cupcakes, "Lemon Zest Berry Cupcakes (Box of 6)", "CUP-004", "Refreshing citrus sponge with berry compote swirl", 19000, 6000, 5, False),
        (cat_cookies, "Brown Butter Dark Chocolate Chunk Cookies (Pack of 6)", "COK-001", "Crisp golden edges, gooey Belgian dark chocolate chunks, flaky sea salt", 14000, 4400, 22, False),
        (cat_cookies, "Double Cocoa Fudge Crinkle Cookies (Pack of 6)", "COK-002", "Intense Dutch cocoa soft-baked cookies dusted with powdered sugar", 13000, 4100, 18, False),
        (cat_cookies, "Classic Butter Shortbread Stars (Pack of 8)", "COK-003", "Melt-in-your-mouth European butter star cookies dipped in gold-sprinkled glaze", 15000, 4700, 15, False),
        (cat_cookies, "White Chocolate Macadamia Cookies (Pack of 6)", "COK-004", "Caramelized white chocolate & roasted macadamia nut cookies", 16500, 5600, 8, False),
    ]
    products = {}
    for cat, name, sku, desc, price, cost, stock, customizable in products_spec:
        prod = Product(
            business_id=business.id,
            category_id=cat.id,
            name=name,
            sku=sku,
            description=desc,
            selling_price=price,
            unit_cost=cost,
            stock_quantity=stock,
            low_stock_threshold=5,
            is_available=True,
            is_customizable=customizable,
            is_sample_data=True,
        )
        db.session.add(prod)
        products[sku] = prod
    db.session.flush()

    # 6. Recipes linked to products & ingredients
    recipes_spec = [
        ("CAK-001", 1, 75, [
            ("All-Purpose Cake Flour", 0.55),
            ("Caster Sugar", 0.45),
            ("Unsalted European Butter", 0.35),
            ("Belgian Dark Chocolate Couverture", 0.40),
            ("Fresh Farm Eggs", 0.20),
            ("Whole Fresh Milk", 0.30),
            ("Gold-Ribbon Cake Boxes (8-10 in)", 1.0),
        ]),
        ("CAK-002", 1, 80, [
            ("All-Purpose Cake Flour", 0.55),
            ("Caster Sugar", 0.45),
            ("Unsalted European Butter", 0.30),
            ("Whipped Cream Cheese", 0.55),
            ("Dutch Cocoa Powder", 0.08),
            ("Fresh Farm Eggs", 0.20),
            ("Gold-Ribbon Cake Boxes (8-10 in)", 1.0),
        ]),
        ("CUP-001", 2, 45, [
            ("All-Purpose Cake Flour", 0.45),
            ("Caster Sugar", 0.40),
            ("Unsalted European Butter", 0.35),
            ("Fresh Farm Eggs", 0.20),
            ("Madagascar Vanilla Extract", 0.04),
            ("Cupcake 6-Slot Window Boxes", 2.0),
        ]),
        ("COK-001", 3, 35, [
            ("All-Purpose Cake Flour", 0.50),
            ("Caster Sugar", 0.35),
            ("Unsalted European Butter", 0.35),
            ("Belgian Dark Chocolate Couverture", 0.30),
            ("Fresh Farm Eggs", 0.10),
            ("Cookie Kraft Gift Pouches", 3.0),
        ]),
    ]
    for sku, yld, mins, ing_list in recipes_spec:
        prod = products[sku]
        rec = Recipe(
            business_id=business.id,
            product_id=prod.id,
            yield_quantity=yld,
            prep_time_minutes=mins,
            instructions="Preheat convection oven to 175°C. Follow Estella standard creaming and folding method.",
            is_sample_data=True,
        )
        db.session.add(rec)
        db.session.flush()
        for ing_name, qty_req in ing_list:
            db.session.add(
                RecipeItem(
                    recipe_id=rec.id,
                    ingredient_id=ingredients[ing_name].id,
                    quantity_required=qty_req,
                )
            )
        db.session.flush()
        prod.unit_cost = rec.estimated_unit_cost

    # 7. Customers
    customers_spec = [
        ("Sophia Mensah", "+1 (555) 301-4412", "sophia.m@example.com", "18 Rose Garden Ln"),
        ("David Chen", "+1 (555) 301-8821", "d.chen@example.com", "904 Maple Crest Ave"),
        ("Amara Okafor", "+1 (555) 301-6734", "amara.okafor@example.com", "52 Lakeside Blvd"),
        ("Rachel Goldstein", "+1 (555) 301-1190", "rachel.g@example.com", "210 Oakwood Terr"),
        ("Liam Patel", "+1 (555) 301-5509", "liam.patel@example.com", "77 Harbor View Rd"),
        ("Nadia Benali", "+1 (555) 301-7745", "nadia.b@example.com", "145 Sunset Park"),
    ]
    customers = []
    for full_name, phone, email, addr in customers_spec:
        c = Customer(
            business_id=business.id,
            full_name=full_name,
            phone=phone,
            email=email,
            address=addr,
            notes="Regular Estella Bakery celebration client",
            is_sample_data=True,
        )
        db.session.add(c)
        customers.append(c)
    db.session.flush()

    # 8. Historical Walk-in Sales (40 days of realistic bakery sales with weekend peaks + declining trend on Lemon Cupcakes for ML!)
    all_products = list(products.values())
    payment_methods = ["cash", "mobile_money", "mobile_money", "bank_transfer", "card", "cash"]
    receipt_seq = 1001
    for day_offset in range(38, -1, -1):
        sale_day = (now - timedelta(days=day_offset)).replace(hour=10, minute=0, second=0, microsecond=0)
        is_weekend = sale_day.weekday() >= 4  # Fri-Sun peak
        num_sales = rng.randint(5, 9) if is_weekend else rng.randint(3, 6)
        if day_offset == 0:
            num_sales = 4  # Today's active sales

        for s_idx in range(num_sales):
            sale_time = sale_day + timedelta(hours=rng.randint(0, 8), minutes=rng.randint(0, 55))
            if sale_time > now:
                sale_time = now - timedelta(minutes=rng.randint(10, 120))

            # Pick 1-3 items; make CAK-001, CUP-001, COK-001 top sellers, and CUP-004 decline in last 14 days
            weights = []
            for p in all_products:
                w = 1.0
                if p.sku in ("CAK-001", "CUP-001", "COK-001"):
                    w = 3.2
                elif p.sku in ("CAK-002", "CUP-002"):
                    w = 2.2
                elif p.sku == "CUP-004":
                    w = 2.6 if day_offset > 14 else 0.3  # intentionally declining for AI insights!
                elif p.sku == "COK-004":
                    w = 1.8 if day_offset > 14 else 0.45
                weights.append(w)

            chosen_items = rng.choices(all_products, weights=weights, k=rng.randint(1, 3))
            # Deduplicate items in one receipt
            item_map = {}
            for p in chosen_items:
                item_map[p.id] = (p, item_map.get(p.id, (p, 0))[1] + rng.randint(1, 2))

            subtotal = 0.0
            total_cost = 0.0
            sale = Sale(
                business_id=business.id,
                receipt_number=f"EST-S{receipt_seq}",
                customer_name="Walk-in Customer",
                cashier_id=baker.id if s_idx % 2 == 0 else manager.id,
                payment_method=rng.choice(payment_methods),
                status="completed",
                is_sample_data=True,
                sold_at=sale_time,
            )
            receipt_seq += 1
            db.session.add(sale)
            db.session.flush()

            for p, qty in item_map.values():
                line_total = round(p.selling_price * qty, 2)
                subtotal += line_total
                total_cost += round(p.unit_cost * qty, 2)
                db.session.add(
                    SaleItem(
                        sale_id=sale.id,
                        product_id=p.id,
                        product_name=p.name,
                        quantity=qty,
                        unit_price=p.selling_price,
                        unit_cost=p.unit_cost,
                        line_total=line_total,
                    )
                )

            discount = 2000.0 if subtotal >= 65000 and rng.random() < 0.2 else 0.0
            sale.subtotal = round(subtotal, 2)
            sale.discount_amount = discount
            sale.total_amount = round(subtotal - discount, 2)
            sale.total_cost = round(total_cost, 2)

    # 9. Custom Cake & Celebration Orders (Completed + Active Pending/In-Production - FRW)
    orders_spec = [
        (customers[0], products["CAK-001"], "Custom Cake", "2-Tier (8\" + 6\")", "Belgian Chocolate & Raspberry", "Gold leaf drip with buttercream stars", "Happy 30th Sophia!", 1, "delivery", "completed", 165000, 54000, 165000, -9),
        (customers[1], products["CAK-002"], "Custom Cake", "10 inch", "Red Velvet Cream Cheese", "Ivory ruffles with fresh strawberries", "Congrats Class of 2026", 1, "collection", "completed", 95000, 32000, 95000, -4),
        (customers[2], products["CUP-001"], "Cupcake Tower", "36 Cupcakes", "Vanilla Bean & Chocolate Swirl", "Gold ribbon theme with star toppers", "Baby Shower", 36, "delivery", "completed", 110000, 36000, 110000, -2),
        (customers[3], products["CAK-003"], "Custom Cake", "3-Tier Wedding Cake", "Vanilla Bean & Salted Caramel", "Minimalist pearl buttercream & gold florals", "Mr & Mrs Goldstein", 1, "delivery", "in_production", 350000, 112000, 175000, 2),
        (customers[4], products["CAK-001"], "Custom Cake", "8 inch", "Belgian Dark Chocolate", "Golden crown topper with chocolate shards", "Happy Birthday Maya!", 1, "collection", "confirmed", 75000, 25000, 40000, 1),
        (customers[5], products["COK-003"], "Cookie Gift Platter", "48 Decorated Stars", "European Butter Vanilla", "Individually boxed with gold satin ribbon", "Corporate Thank You", 48, "delivery", "pending", 120000, 38000, 60000, 4),
        (customers[0], products["CAK-002"], "Custom Cake", "8 inch", "Red Velvet", "Classic gold star piping", "Happy Anniversary", 1, "collection", "ready", 68000, 23000, 35000, 0),
    ]
    for idx, (cust, prod, itype, size, flav, design, inscr, qty, ftype, status, total, est_cost, paid, due_delta) in enumerate(orders_spec, start=1):
        created_at = now - timedelta(days=max(1, abs(due_delta) + 3))
        due_dt = now + timedelta(days=due_delta, hours=4)
        order = CustomOrder(
            business_id=business.id,
            order_number=f"EST-ORD-{200 + idx}",
            customer_id=cust.id,
            product_id=prod.id,
            recorded_by_id=manager.id,
            item_type=itype,
            cake_size=size,
            flavour=flav,
            design_details=design,
            inscription=inscr,
            quantity=qty,
            special_instructions="Handle chilled; call customer 30 mins before handover.",
            fulfillment_type=ftype,
            delivery_address=cust.address if ftype == "delivery" else "",
            due_date=due_dt,
            status=status,
            total_price=total,
            estimated_cost=est_cost,
            deposit_amount=min(paid, total),
            amount_paid=paid,
            is_sample_data=True,
            created_at=created_at,
        )
        db.session.add(order)
        db.session.flush()

        if paid > 0:
            pay_date = created_at + timedelta(hours=2)
            db.session.add(
                OrderPayment(
                    business_id=business.id,
                    order_id=order.id,
                    receipt_number=f"EST-OP-{300 + idx}",
                    amount=paid,
                    payment_method="mobile_money" if idx % 2 == 0 else "bank_transfer",
                    payment_type="final" if paid >= total else "deposit",
                    reference=f"TXN-{7000 + idx}",
                    notes="Order payment recorded",
                    recorded_by_id=manager.id,
                    is_sample_data=True,
                    paid_at=pay_date if status != "completed" else (due_dt - timedelta(hours=3)),
                )
            )

    # 10. Production Batches (with realistic waste tracking)
    batches_spec = [
        ("CAK-001", 8, 8, 0, "", "completed", -5),
        ("CUP-001", 16, 15, 1, "Frosting smudged during boxing", "completed", -3),
        ("COK-001", 24, 23, 1, "Over-baked corner tray", "completed", -2),
        ("CAK-002", 6, 6, 0, "", "completed", -1),
        ("CUP-002", 14, 0, 0, "", "in_progress", 0),
        ("CAK-003", 10, 0, 0, "", "planned", 1),
    ]
    for b_idx, (sku, planned, produced, waste, w_reason, status, d_delta) in enumerate(batches_spec, start=1):
        prod = products[sku]
        sched = now + timedelta(days=d_delta)
        ing_cost = round((produced or planned) * prod.unit_cost, 2)
        w_cost = round(waste * prod.unit_cost, 2)
        db.session.add(
            ProductionBatch(
                business_id=business.id,
                batch_code=f"BATCH-{500 + b_idx}",
                product_id=prod.id,
                planned_quantity=planned,
                produced_quantity=produced,
                waste_quantity=waste,
                waste_reason=w_reason,
                ingredient_cost=ing_cost,
                waste_cost=w_cost,
                status=status,
                notes="Morning bake schedule",
                scheduled_for=sched,
                completed_at=sched + timedelta(hours=2) if status == "completed" else None,
                recorded_by_id=baker.id,
                is_sample_data=True,
                created_at=sched - timedelta(hours=3),
            )
        )

    # 11. Operating Expenses (FRW - including 1 intentional unusual electricity spike for AI anomaly detection!)
    expenses_spec = [
        ("rent", "Monthly Bakery Shop Rent", 650000, "bank_transfer", "Kimihurura Properties", 26),
        ("salaries", "Staff Payroll - Bakers & Counter Team", 1150000, "bank_transfer", "Estella Payroll", 20),
        ("electricity", "Bakery Oven Electricity (EUCL Normal)", 185000, "mobile_money", "EUCL Rwanda", 24),
        ("water", "WASAC Water & Sanitation Utility", 58000, "mobile_money", "WASAC", 18),
        ("transportation", "Cake Delivery Rider & Van Fuel", 72000, "cash", "Kigali Fuel Station", 14),
        ("packaging", "Branded Gold Ribbon & Tissue Restock", 88000, "mobile_money", "LuxePack Kigali", 11),
        ("marketing", "Instagram & Local Event Promotion", 95000, "card", "Meta Ads", 9),
        ("transportation", "Weekend Custom Cake Delivery Courier", 55000, "cash", "Express Chilled Couriers", 6),
        ("electricity", "Emergency Generator Fuel & Peak Electricity Surge", 620000, "mobile_money", "EUCL / Generator Fuel", 3),  # Unusual anomaly!
        ("maintenance", "Stand Mixer Servicing & Calibration", 65000, "cash", "ProBake Tech Kigali", 2),
    ]
    for cat, title, amt, method, vendor, days_ago in expenses_spec:
        db.session.add(
            Expense(
                business_id=business.id,
                category=cat,
                title=title,
                description=f"{title} for Estella Bakery operations",
                amount=amt,
                payment_method=method,
                vendor=vendor,
                counts_as_opex=True,
                recorded_by_id=manager.id if days_ago < 15 else owner.id,
                is_sample_data=True,
                incurred_at=now - timedelta(days=days_ago, hours=3),
            )
        )

    # 12. Recent Activity Logs
    activities = [
        (owner, "system_initialized", "business", "Initialized Estella Bakery AI Management System (Currency: FRW)", 4),
        (manager, "create_order", "custom_order", "Created 3-Tier Wedding Cake order EST-ORD-204 for Rachel Goldstein (FRW 350,000)", 2),
        (baker, "complete_production", "production_batch", "Completed batch BATCH-504: 6x Royal Red Velvet Cakes (0 waste)", 1),
        (manager, "record_expense", "expense", "Recorded FRW 620,000 electricity & generator fuel expense", 1),
        (baker, "record_sale", "sale", "Recorded walk-in counter sale at Estella Bakery POS", 0),
    ]
    for u, act, etype, summ, hrs in activities:
        db.session.add(
            ActivityLog(
                business_id=business.id,
                user_id=u.id,
                user_name=u.full_name,
                user_role=u.role,
                action=act,
                entity_type=etype,
                summary=summ,
                ip_address="127.0.0.1",
                is_sample_data=True,
                created_at=now - timedelta(hours=hrs, minutes=15),
            )
        )

    db.session.commit()
