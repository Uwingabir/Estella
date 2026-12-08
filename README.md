# Estella Bakery — AI-Powered Business Management System

> **Sweet Moments, Always** — A full-stack, AI-powered bakery management & remote monitoring platform built specifically for **Estella Bakery** (specializing in **Cakes, Cupcakes, and Cookies** — no bread), designed with a multi-business schema extensible to restaurants, agriculture, retail, and electronics.

## Highlights

- **Executive Live Dashboard & Remote Monitoring:** Auto-syncing every 15 seconds so the bakery owner can monitor daily/weekly/monthly sales, net profit, pending custom orders, low-stock alerts, and staff activity from phone or desktop.
- **Luxury Estella Branding:** Warm whipped buttercream, rich dark espresso, and luminous gold palette anchored by the official Estella Bakery logo.
- **Complete Operational Modules:**
  - **Products Catalog:** Cakes, Cupcakes & Cookies CRUD, image uploads, live profit margins, availability controls.
  - **Customers & Custom Cake Orders:** Bespoke cake sizes, flavours, design details, inscriptions, delivery/collection dates, deposit & installment tracking, and order status workflow.
  - **Walk-in POS & Branded Receipts:** Fast counter checkout with automatic stock deduction, multi-payment support (Cash, Mobile Money, Bank Transfer, Card), and printable receipts featuring Estella Bakery's logo.
  - **Ingredients & Inventory:** Flour, sugar, eggs, butter, milk, chocolate, baking powder, packaging, weighted-average unit costing, purchases, usage ledger, and low-stock alerts.
  - **Production & Recipe Costing:** Recipe builder that calculates unit cost & margins, production batch scheduling, automatic ingredient deduction on completion, and waste/spoilage tracking.
  - **Double-Count-Free Financials & P&L:** Ingredient purchases are recorded as Inventory Assets in Cash Flow and recognized in P&L via COGS—never double-counted as Operating Expenses.
  - **Team RBAC & Audit Log:** Owner, Manager, and Employee roles with granular per-user permissions and full activity logging.
  - **ML Analytics & Exports:** Scikit-learn 7-day sales forecasting, Pandas product trend analysis (best sellers & declining products), statistical expense anomaly detection, smart restock planner, plus branded **PDF** and multi-sheet **Excel (.xlsx)** exports.
  - **Stella — AI Business Partner:** Friendly, professional female AI virtual partner strictly grounded in live database records (zero invented numbers) with confirmation-gated actions for recording expenses, creating orders, and restocking ingredients.
- **Clear Sample Data Separation:** Initial demonstration records are flagged `is_sample_data=True` with a `Demo` badge, a one-click filter toggle, and an Owner-only **Clear Demo Data** button to switch cleanly to real records.

## Default Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| **Owner** | `owner@estellabakery.com` | `EstellaOwner2026!` |
| **Manager** | `manager@estellabakery.com` | `Manager2026!` |
| **Employee** | `staff@estellabakery.com` | `Staff2026!` |

## Local Quick Start (Windows PowerShell)

```powershell
# 1. Start Backend & Frontend together
.\start-dev.ps1
```

Or manually:
```powershell
# Backend (Flask + SQLAlchemy + Scikit-learn)
cd backend
.\.venv\Scripts\python.exe run.py

# Frontend (React + TypeScript + Tailwind + Vite)
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

## Production Deployment (PostgreSQL + Docker)

1. Copy `.env.example` to `.env` and set `SECRET_KEY`, `JWT_SECRET_KEY`, and optionally `GEMINI_API_KEY` or `OPENAI_API_KEY`.
2. Run:
```bash
docker compose up -d --build
```
- PostgreSQL runs on port `5432`
- Flask Gunicorn API runs on port `5000`
- Nginx + React Frontend runs on port `8080`
