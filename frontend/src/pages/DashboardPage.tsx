import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  ClipboardList,
  AlertTriangle,
  Package,
  RefreshCw,
  Clock,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatAxisCurrency, formatDateTime } from "../utils/format";
import { StatCard } from "../components/common/StatCard";
import { Badge } from "../components/common/Badge";

const PIE_COLORS = ["#3A1A0E", "#D49B2A", "#8C5238", "#E8B443"];

export const DashboardPage: React.FC = () => {
  const { includeSample, currencySymbol, hasPermission } = useAuth();
  const [period, setPeriod] = useState<"day" | "week" | "month">("month");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await apiFetch(
          `/api/dashboard?period=${period}&include_sample=${includeSample}`
        );
        setData(res);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period, includeSample]
  );

  useEffect(() => {
    loadDashboard(false);
    // Remote real-time auto-sync every 15 seconds
    const timer = setInterval(() => loadDashboard(true), 15000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-espresso-500">
        Loading Estella Bakery live dashboard...
      </div>
    );
  }

  const fin = data.financials || {};
  const snaps = data.sales_snapshots || {};
  const orders = data.orders_summary || {};
  const inv = data.inventory_summary || {};

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Executive Bakery Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1 flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-gold-600" />
            Last synced {formatDateTime(data.synced_at)} · Auto-updates as employees record sales &amp; production
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1 shadow-xs">
            {(["day", "week", "month"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                  period === p
                    ? "bg-espresso-900 text-gold-300 shadow-xs"
                    : "text-espresso-600 hover:text-espresso-900"
                }`}
              >
                {p === "day" ? "Today" : p === "week" ? "7 Days" : "30 Days"}
              </button>
            ))}
          </div>
          <button
            onClick={() => loadDashboard(true)}
            className="estella-btn-outline py-2 px-3 text-xs"
            disabled={refreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync Now
          </button>
          <Link to="/sales" className="estella-btn-gold py-2 text-xs">
            <ShoppingBag className="h-3.5 w-3.5" />
            New Sale
          </Link>
        </div>
      </div>

      {/* Daily / Weekly / Monthly Sales Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-espresso-950 via-espresso-900 to-espresso-800 p-5 text-cream-100 shadow-soft border border-gold-500/30">
          <div className="flex items-center justify-between text-xs text-gold-300/85 font-semibold uppercase tracking-wider">
            <span>Today&apos;s Total Sales</span>
            <Sparkles className="h-4 w-4 text-gold-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-gold-300 tabular-nums">
            {formatCurrency(snaps.daily, currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-cream-200/75">
            {snaps.daily_orders_count || 0} transactions recorded today
          </p>
        </div>

        <div className="estella-card p-5 bg-gradient-to-br from-white to-gold-50/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-espresso-500">
            Weekly Sales (7 Days)
          </p>
          <p className="mt-2 text-3xl font-bold text-espresso-900 tabular-nums">
            {formatCurrency(snaps.weekly, currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-espresso-500">Walk-in POS + Custom Order payments</p>
        </div>

        <div className="estella-card p-5 bg-gradient-to-br from-white to-cream-100">
          <p className="text-xs font-semibold uppercase tracking-wider text-espresso-500">
            Monthly Sales (30 Days)
          </p>
          <p className="mt-2 text-3xl font-bold text-espresso-900 tabular-nums">
            {formatCurrency(snaps.monthly, currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-espresso-500">Live cumulative 30-day revenue</p>
        </div>
      </div>

      {/* Core KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {!fin.restricted ? (
          <>
            <StatCard
              title="Net Profit"
              value={formatCurrency(fin.net_profit, currencySymbol)}
              subtitle={`Gross: ${formatCurrency(fin.gross_profit, currencySymbol)} (${fin.gross_margin_pct}%)`}
              icon={<TrendingUp className="h-5 w-5" />}
              accent={fin.net_profit >= 0 ? "emerald" : "rose"}
              badge={`${fin.net_margin_pct}% margin`}
            />
            <StatCard
              title="Operating Expenses"
              value={formatCurrency(fin.operating_expenses, currencySymbol)}
              subtitle={`COGS: ${formatCurrency(fin.cogs, currencySymbol)} (No double-count)`}
              icon={<DollarSign className="h-5 w-5" />}
              accent="amber"
            />
          </>
        ) : (
          <StatCard
            title="Period Revenue"
            value={formatCurrency(fin.total_revenue, currencySymbol)}
            subtitle={`${fin.walkin_sales_count || 0} walk-in sales`}
            icon={<DollarSign className="h-5 w-5" />}
            accent="gold"
          />
        )}

        <StatCard
          title="Custom Orders"
          value={`${orders.pending_orders_count || 0} Pending`}
          subtitle={`${orders.completed_orders_count || 0} completed · ${formatCurrency(orders.total_outstanding_payments, currencySymbol)} balance due`}
          icon={<ClipboardList className="h-5 w-5" />}
          accent="espresso"
        />

        <StatCard
          title="Ingredient Stock"
          value={`${inv.total_ingredients || 0} Items`}
          subtitle={
            inv.low_stock_count > 0
              ? `${inv.low_stock_count} low-stock alerts require restock`
              : "All ingredients above reorder level"
          }
          icon={inv.low_stock_count > 0 ? <AlertTriangle className="h-5 w-5" /> : <Package className="h-5 w-5" />}
          accent={inv.low_stock_count > 0 ? "rose" : "emerald"}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales & Profit Area Chart */}
        <div className="estella-card p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-espresso-900">
                Sales &amp; Gross Profit Performance
              </h2>
              <p className="text-xs text-espresso-500">
                Daily combined revenue from walk-in counter sales and custom celebration orders
              </p>
            </div>
            {hasPermission("view_reports") && (
              <Link
                to="/reports"
                className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:text-espresso-900"
              >
                Full Analytics <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.sales_chart || []}>
                <defs>
                  <linearGradient id="goldRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D49B2A" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#D49B2A" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="espressoProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3A1A0E" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#3A1A0E" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EADBC8" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6F3A24" }} />
                <YAxis width={78} tick={{ fontSize: 11, fill: "#6F3A24" }} tickFormatter={(v) => formatAxisCurrency(Number(v), currencySymbol)} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#261008",
                    borderColor: "#D49B2A",
                    borderRadius: "12px",
                    color: "#FBF7F0",
                    fontSize: "12px",
                  }}
                  formatter={(v: any) => formatCurrency(Number(v), currencySymbol)}
                />
                <Area
                  type="monotone"
                  dataKey="total_sales"
                  name="Total Sales"
                  stroke="#D49B2A"
                  strokeWidth={2.5}
                  fill="url(#goldRev)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Est. Gross Profit"
                  stroke="#3A1A0E"
                  strokeWidth={2}
                  fill="url(#espressoProfit)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Mix Donut */}
        <div className="estella-card p-6 flex flex-col">
          <h2 className="font-display text-lg font-bold text-espresso-900">
            Revenue by Specialty
          </h2>
          <p className="text-xs text-espresso-500 mb-3">Cakes, Cupcakes &amp; Cookies breakdown</p>
          <div className="h-52 flex-1">
            {data.category_chart && data.category_chart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.category_chart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {data.category_chart.map((_: any, i: number) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatCurrency(Number(v), currencySymbol)} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-espresso-400">
                No category sales in selected period
              </div>
            )}
          </div>
          <div className="mt-2 space-y-2 border-t border-cream-200 pt-3">
            {(data.category_chart || []).map((c: any, idx: number) => (
              <div key={c.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-espresso-800">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {c.name}
                </span>
                <span className="font-semibold tabular-nums text-espresso-900">
                  {formatCurrency(c.value, currencySymbol)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Operational Grids: Low Stock Alerts + Upcoming Orders + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Low Stock Alerts */}
        <div className="estella-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold text-espresso-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              Low-Stock Alerts
            </h3>
            <Link to="/inventory" className="text-xs font-semibold text-gold-700 hover:underline">
              Manage Stock
            </Link>
          </div>
          {(inv.low_stock_ingredients || []).length === 0 ? (
            <p className="rounded-xl bg-emerald-50 p-4 text-xs text-emerald-700 font-medium">
              All baking ingredients are comfortably stocked!
            </p>
          ) : (
            <div className="space-y-2.5">
              {inv.low_stock_ingredients.slice(0, 6).map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/40 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-espresso-900 truncate">{item.name}</p>
                    <p className="text-[11px] text-espresso-500">
                      Reorder level: {item.reorder_level} {item.unit}
                    </p>
                  </div>
                  <Badge tone="rose">
                    {item.current_stock} {item.unit}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Custom Orders */}
        <div className="estella-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold text-espresso-900">
              Pending Custom Orders
            </h3>
            <Link to="/orders" className="text-xs font-semibold text-gold-700 hover:underline">
              View All
            </Link>
          </div>
          {(data.upcoming_orders || []).length === 0 ? (
            <p className="text-xs text-espresso-500 py-4">No pending custom orders.</p>
          ) : (
            <div className="space-y-2.5">
              {data.upcoming_orders.slice(0, 5).map((o: any) => (
                <div
                  key={o.id}
                  className="rounded-xl border border-cream-200 bg-cream-50/60 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-espresso-900 truncate">
                      {o.customer_name} · {o.cake_size}
                    </p>
                    <Badge tone={o.status === "ready" ? "emerald" : o.status === "in_production" ? "gold" : "amber"}>
                      {o.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-espresso-600 mt-0.5 truncate">{o.flavour}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-espresso-500">
                    <span>Due {formatDateTime(o.due_date)}</span>
                    <span className="font-semibold text-espresso-900">
                      Bal: {formatCurrency(o.balance_due, currencySymbol)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Team Activity Feed */}
        <div className="estella-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-bold text-espresso-900">
              Recent Activity Feed
            </h3>
            {hasPermission("manage_employees") && (
              <Link to="/employees" className="text-xs font-semibold text-gold-700 hover:underline">
                Audit Log
              </Link>
            )}
          </div>
          <div className="space-y-2.5">
            {(data.recent_activities || []).slice(0, 6).map((a: any) => (
              <div key={a.id} className="flex items-start gap-2.5 border-b border-cream-200/80 pb-2.5 last:border-0">
                <div className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-gold-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-espresso-900 leading-snug">{a.summary}</p>
                  <p className="text-[10px] text-espresso-500 mt-0.5">
                    {a.user_name} ({a.user_role}) · {formatDateTime(a.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
