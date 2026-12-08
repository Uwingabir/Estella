import React, { useEffect, useState, useCallback } from "react";
import { FileDown, FileSpreadsheet, TrendingUp, TrendingDown, AlertTriangle, PackageCheck, Sparkles } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { apiFetch, apiDownload } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatAxisCurrency } from "../utils/format";
import { Badge } from "../components/common/Badge";

export const ReportsPage: React.FC = () => {
  const { includeSample, currencySymbol, hasPermission } = useAuth();
  const [period, setPeriod] = useState<"day" | "week" | "month">("month");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/reports/overview?period=${period}&include_sample=${includeSample}`);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [period, includeSample]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (type: "pdf" | "excel") => {
    setExporting(type);
    try {
      await apiDownload(
        `/api/reports/export/${type}?period=${period}&include_sample=${includeSample}`,
        `estella-bakery-${period}-report.${type === "pdf" ? "pdf" : "xlsx"}`
      );
    } catch (err: any) {
      alert(err.message);
    } finally {
      setExporting(null);
    }
  };

  if (loading || !data) {
    return <div className="py-12 text-center text-sm text-espresso-500">Generating analytics &amp; ML forecasts...</div>;
  }

  const fin = data.financials || {};
  const fc = data.forecast_7d || {};
  const perf = data.product_performance || {};
  const anomalies = data.expense_anomalies || [];
  const restock = data.restock_recommendations || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Reports, ML Forecasting &amp; Exports
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Powered by Pandas, NumPy &amp; Scikit-learn — download branded PDF reports or multi-sheet Excel workbooks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
            {(["day", "week", "month"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${period === p ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
              >
                {p === "day" ? "Daily" : p === "week" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>
          {hasPermission("export_reports") && (
            <>
              <button onClick={() => handleExport("pdf")} disabled={exporting !== null} className="estella-btn-primary text-xs py-2">
                <FileDown className="h-4 w-4" />
                {exporting === "pdf" ? "Generating PDF..." : "Export PDF"}
              </button>
              <button onClick={() => handleExport("excel")} disabled={exporting !== null} className="estella-btn-gold text-xs py-2">
                <FileSpreadsheet className="h-4 w-4" />
                {exporting === "excel" ? "Generating Excel..." : "Export Excel"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Period Summary Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="estella-card p-4">
          <p className="text-[10px] font-bold uppercase text-espresso-500">Revenue</p>
          <p className="mt-1 text-xl font-bold text-espresso-900 tabular-nums">{formatCurrency(fin.total_revenue, currencySymbol)}</p>
        </div>
        <div className="estella-card p-4">
          <p className="text-[10px] font-bold uppercase text-espresso-500">COGS</p>
          <p className="mt-1 text-xl font-bold text-espresso-900 tabular-nums">{formatCurrency(fin.cogs, currencySymbol)}</p>
        </div>
        <div className="estella-card p-4">
          <p className="text-[10px] font-bold uppercase text-espresso-500">Gross Profit</p>
          <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">{formatCurrency(fin.gross_profit, currencySymbol)}</p>
        </div>
        <div className="estella-card p-4">
          <p className="text-[10px] font-bold uppercase text-espresso-500">Operating Exp.</p>
          <p className="mt-1 text-xl font-bold text-amber-700 tabular-nums">{formatCurrency(fin.operating_expenses, currencySymbol)}</p>
        </div>
        <div className="estella-card p-4 bg-espresso-900 text-gold-300 border-espresso-800">
          <p className="text-[10px] font-bold uppercase text-gold-200/80">Net Profit</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(fin.net_profit, currencySymbol)}</p>
        </div>
      </div>

      {/* Scikit-learn 7-Day Sales Forecast */}
      <div className="estella-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-espresso-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-gold-600" />
              7-Day Machine Learning Sales Forecast
            </h2>
            <p className="text-xs text-espresso-500 mt-0.5">
              Model: {fc.model} · Trained on {fc.training_days || 0} active trading days
            </p>
          </div>
          <div className="rounded-xl bg-gold-50 border border-gold-300 px-4 py-2 text-right">
            <p className="text-[10px] font-bold uppercase text-gold-700">Projected Next 7 Days</p>
            <p className="text-xl font-bold text-espresso-900 tabular-nums">
              {formatCurrency(fc.predicted_total, currencySymbol)}
            </p>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={fc.forecast || []}>
              <defs>
                <linearGradient id="fcGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D49B2A" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#D49B2A" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EADBC8" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6F3A24" }} />
              <YAxis width={78} tick={{ fontSize: 11, fill: "#6F3A24" }} tickFormatter={(v) => formatAxisCurrency(Number(v), currencySymbol)} />
              <Tooltip formatter={(v: any) => formatCurrency(Number(v), currencySymbol)} />
              <Area type="monotone" dataKey="confidence_high" name="Upper Range" stroke="#EADBC8" fill="#FDF3D7" />
              <Area type="monotone" dataKey="predicted_revenue" name="Forecasted Sales" stroke="#B67D1B" strokeWidth={2.5} fill="url(#fcGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Product Intelligence Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Best Sellers */}
        <div className="estella-card p-5">
          <h3 className="font-display text-base font-bold text-espresso-900 flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-emerald-600" /> Best-Selling Products (30 Days)
          </h3>
          <div className="space-y-2.5">
            {(perf.best_sellers || []).map((p: any, i: number) => (
              <div key={p.product_id} className="flex items-center justify-between rounded-xl bg-cream-50 border border-cream-200 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-bold text-espresso-900">#{i + 1} {p.product_name}</p>
                  <p className="text-[11px] text-espresso-500">{p.units_sold} units sold · {p.margin_pct}% gross margin</p>
                </div>
                <span className="font-bold tabular-nums text-espresso-900">{formatCurrency(p.revenue, currencySymbol)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Declining Products + Expense Anomalies */}
        <div className="space-y-5">
          <div className="estella-card p-5">
            <h3 className="font-display text-base font-bold text-espresso-900 flex items-center gap-2 mb-3">
              <TrendingDown className="h-4 w-4 text-amber-600" /> Products With Declining Demand
            </h3>
            {(perf.declining_products || []).length === 0 ? (
              <p className="text-xs text-espresso-500">No products show significant sales decline right now.</p>
            ) : (
              <div className="space-y-2">
                {perf.declining_products.map((p: any) => (
                  <div key={p.product_id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-espresso-900">{p.product_name}</p>
                      <p className="text-[11px] text-espresso-500">Prior 15d: {p.prior_15d_units} → Recent 15d: {p.recent_15d_units} units</p>
                    </div>
                    <Badge tone="rose">{p.trend_pct}%</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="estella-card p-5">
            <h3 className="font-display text-base font-bold text-espresso-900 flex items-center gap-2 mb-3">
              <AlertTriangle className="h-4 w-4 text-rose-600" /> Unusual Expense Anomaly Alerts
            </h3>
            {anomalies.length === 0 ? (
              <p className="text-xs text-emerald-700">No unusual spending anomalies detected.</p>
            ) : (
              <div className="space-y-2">
                {anomalies.map((a: any) => (
                  <div key={a.id} className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 text-xs">
                    <div className="flex justify-between font-bold text-rose-900">
                      <span>{a.title} ({a.category})</span>
                      <span className="tabular-nums">{formatCurrency(a.amount, currencySymbol)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-rose-700">{a.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smart Restock Planner */}
      <div className="estella-card p-5">
        <h3 className="font-display text-base font-bold text-espresso-900 flex items-center gap-2 mb-3">
          <PackageCheck className="h-4 w-4 text-gold-700" /> AI Ingredient Restock Recommendations
        </h3>
        {restock.length === 0 ? (
          <p className="text-xs text-emerald-700">All ingredients have healthy stock runway.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Ingredient</th>
                  <th className="px-3 py-2.5">Urgency</th>
                  <th className="px-3 py-2.5 text-right">Current</th>
                  <th className="px-3 py-2.5 text-right">Est. Runway</th>
                  <th className="px-3 py-2.5 text-right">Suggested Order</th>
                  <th className="px-3 py-2.5 text-right">Est. Cost</th>
                  <th className="px-3 py-2.5">Supplier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {restock.map((r: any) => (
                  <tr key={r.ingredient_id}>
                    <td className="px-3 py-2.5 font-semibold text-espresso-900">{r.name}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={r.urgency === "critical" ? "rose" : "amber"}>{r.urgency}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.current_stock} {r.unit}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">~{r.estimated_days_left} days</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-espresso-900">
                      +{r.suggested_order_qty} {r.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(r.estimated_restock_cost, currencySymbol)}</td>
                    <td className="px-3 py-2.5 text-espresso-600">{r.supplier_name || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
