import React, { useEffect, useState, useCallback } from "react";
import { Plus, Trash2, ShieldCheck, Wallet, TrendingUp, DollarSign } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatAxisCurrency, formatDateTime, formatPaymentMethod } from "../utils/format";
import type { Expense, FinancialSummary } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";
import { StatCard } from "../components/common/StatCard";

export const ExpensesFinancePage: React.FC = () => {
  const { includeSample, currencySymbol, hasPermission } = useAuth();
  const [period, setPeriod] = useState<"day" | "week" | "month" | "all">("month");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [pnl, setPnl] = useState<FinancialSummary | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    category: "electricity",
    title: "",
    amount: "",
    payment_method: "mobile_money",
    vendor: "",
    description: "",
  });

  const loadData = useCallback(async () => {
    const res = await apiFetch(`/api/expenses?period=${period}&include_sample=${includeSample}`);
    setExpenses(res.expenses || []);
    setCategories(res.categories || []);
    setPnl(res.financial_summary || null);
  }, [period, includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      setModalOpen(false);
      setForm({ category: "electricity", title: "", amount: "", payment_method: "mobile_money", vendor: "", description: "" });
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this expense record?")) return;
    await apiFetch(`/api/expenses/${id}`, { method: "DELETE" });
    await loadData();
  };

  const opexChartData = pnl
    ? Object.entries(pnl.opex_by_category || {}).map(([name, amount]) => ({
        name: name.replace("_", " "),
        amount,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Expenses &amp; Profit / Loss Financials
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Automated P&amp;L calculation with built-in double-counting prevention between COGS and ingredient purchases
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
            {(["day", "week", "month", "all"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  period === p ? "bg-espresso-900 text-gold-300" : "text-espresso-600"
                }`}
              >
                {p === "day" ? "Today" : p === "week" ? "7 Days" : p === "month" ? "30 Days" : "All Time"}
              </button>
            ))}
          </div>
          {hasPermission("manage_expenses") && (
            <button onClick={() => setModalOpen(true)} className="estella-btn-gold">
              <Plus className="h-4 w-4" /> Record Expense
            </button>
          )}
        </div>
      </div>

      {/* Accounting Integrity Guard Banner */}
      {pnl && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold">Accounting Integrity Guard Active:</strong> {pnl.accounting_note}
          </div>
        </div>
      )}

      {/* Top Financial KPIs */}
      {pnl && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard title="Total Revenue" value={formatCurrency(pnl.total_revenue, currencySymbol)} subtitle={`Walk-in: ${formatCurrency(pnl.walkin_revenue, currencySymbol)} + Orders: ${formatCurrency(pnl.order_revenue, currencySymbol)}`} icon={<DollarSign className="h-5 w-5" />} accent="gold" />
          <StatCard title="Gross Profit" value={formatCurrency(pnl.gross_profit, currencySymbol)} subtitle={`COGS: ${formatCurrency(pnl.cogs, currencySymbol)} · ${pnl.gross_margin_pct}% margin`} icon={<TrendingUp className="h-5 w-5" />} accent="espresso" />
          <StatCard title="Operating Expenses" value={formatCurrency(pnl.operating_expenses, currencySymbol)} subtitle={`Excludes ${formatCurrency(pnl.ingredient_purchases_cash, currencySymbol)} stock purchases`} icon={<Wallet className="h-5 w-5" />} accent="amber" />
          <StatCard title="Net Profit" value={formatCurrency(pnl.net_profit, currencySymbol)} subtitle={`Net Margin: ${pnl.net_margin_pct}%`} icon={<TrendingUp className="h-5 w-5" />} accent={pnl.net_profit >= 0 ? "emerald" : "rose"} />
        </div>
      )}

      {/* P&L Statement + Opex Chart */}
      {pnl && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="estella-card p-6">
            <h2 className="font-display text-lg font-bold text-espresso-900 mb-4">
              Income Statement (Profit &amp; Loss)
            </h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-cream-200">
                <span className="text-espresso-600">Walk-in Counter Sales</span>
                <span className="font-semibold tabular-nums">{formatCurrency(pnl.walkin_revenue, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-cream-200">
                <span className="text-espresso-600">Custom Cake &amp; Event Order Payments</span>
                <span className="font-semibold tabular-nums">{formatCurrency(pnl.order_revenue, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-2 rounded-lg bg-cream-100 px-3 font-bold text-espresso-900">
                <span>Total Recognized Revenue</span>
                <span className="tabular-nums">{formatCurrency(pnl.total_revenue, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-cream-200 text-rose-700">
                <span>Less: Cost of Goods Sold (COGS + {formatCurrency(pnl.waste_cost, currencySymbol)} waste)</span>
                <span className="font-semibold tabular-nums">-{formatCurrency(pnl.cogs, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-2 rounded-lg bg-gold-50 px-3 font-bold text-espresso-900">
                <span>Gross Profit ({pnl.gross_margin_pct}%)</span>
                <span className="tabular-nums">{formatCurrency(pnl.gross_profit, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-cream-200 text-rose-700">
                <span>Less: Operating Expenses (Rent, Utilities, Salaries, etc.)</span>
                <span className="font-semibold tabular-nums">-{formatCurrency(pnl.operating_expenses, currencySymbol)}</span>
              </div>
              <div className="flex justify-between py-2.5 rounded-xl bg-espresso-900 px-3.5 text-sm font-bold text-gold-300">
                <span>Net Profit ({pnl.net_margin_pct}%)</span>
                <span className="tabular-nums">{formatCurrency(pnl.net_profit, currencySymbol)}</span>
              </div>
              <div className="pt-2 flex justify-between text-[11px] text-espresso-500">
                <span>Cash Flow Memo: Ingredient Stock Purchases</span>
                <span className="tabular-nums">{formatCurrency(pnl.ingredient_purchases_cash, currencySymbol)}</span>
              </div>
            </div>
          </div>

          <div className="estella-card p-6">
            <h2 className="font-display text-lg font-bold text-espresso-900 mb-4">
              Operating Expenses by Category
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={opexChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADBC8" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#6F3A24" }} />
                  <YAxis width={78} tick={{ fontSize: 11, fill: "#6F3A24" }} tickFormatter={(v) => formatAxisCurrency(Number(v), currencySymbol)} />
                  <Tooltip formatter={(v: any) => formatCurrency(Number(v), currencySymbol)} />
                  <Bar dataKey="amount" fill="#3A1A0E" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Expense Ledger Table */}
      <div className="estella-card overflow-hidden">
        <div className="px-5 py-4 border-b border-cream-200">
          <h3 className="font-display text-base font-bold text-espresso-900">Recorded Expenses</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">P&amp;L Class</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {expenses.map((e) => (
                <tr key={e.id} className="hover:bg-cream-50">
                  <td className="px-4 py-3 text-espresso-500">{formatDateTime(e.incurred_at)}</td>
                  <td className="px-4 py-3 capitalize font-semibold">{e.category.replace("_", " ")}</td>
                  <td className="px-4 py-3 font-medium text-espresso-900">
                    {e.title} {e.is_sample_data && <Badge tone="gold">Demo</Badge>}
                  </td>
                  <td className="px-4 py-3 text-espresso-600">{e.vendor || "—"}</td>
                  <td className="px-4 py-3"><Badge>{formatPaymentMethod(e.payment_method)}</Badge></td>
                  <td className="px-4 py-3">
                    {e.counts_as_opex ? <Badge tone="amber">OPEX</Badge> : <Badge tone="emerald">Inventory Asset</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(e.amount, currencySymbol)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleDelete(e.id)} className="text-rose-500 hover:text-rose-700">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Expense Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Business Expense">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="estella-input capitalize">
                {(categories.length ? categories : ["rent", "electricity", "water", "salaries", "transportation", "packaging", "ingredient_purchase", "marketing", "maintenance", "other"]).map((c) => (
                  <option key={c} value={c}>{c.replace("_", " ")}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="estella-label">Amount ({currencySymbol})</label>
              <input type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="estella-input" />
            </div>
          </div>
          <div>
            <label className="estella-label">Title</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="estella-input" placeholder="e.g. Monthly Electricity Bill" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Vendor / Payee</label>
              <input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Payment Method</label>
              <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="estella-input">
                <option value="cash">Cash</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>
          {form.category === "ingredient_purchase" && (
            <p className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              Ingredient purchases are automatically excluded from OPEX so they are never double-counted alongside COGS.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setModalOpen(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
