import React, { useEffect, useState, useCallback } from "react";
import { Plus, ShoppingCart, ArrowDownCircle, AlertTriangle, Package } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDateTime, formatPaymentMethod } from "../utils/format";
import type { Ingredient, InventoryPurchase, StockMovement } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";
import { StatCard } from "../components/common/StatCard";

export const InventoryPage: React.FC = () => {
  const { includeSample, currencySymbol } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [purchases, setPurchases] = useState<InventoryPurchase[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [totalValue, setTotalValue] = useState(0);
  const [lowCount, setLowCount] = useState(0);
  const [tab, setTab] = useState<"stock" | "purchases" | "movements">("stock");
  const [lowOnly, setLowOnly] = useState(false);

  const [addModal, setAddModal] = useState(false);
  const [purchaseTarget, setPurchaseTarget] = useState<Ingredient | null>(null);
  const [usageTarget, setUsageTarget] = useState<Ingredient | null>(null);

  const [addForm, setAddForm] = useState({
    name: "",
    category: "Baking",
    unit: "kg",
    current_stock: "0",
    reorder_level: "5",
    unit_cost: "2000",
    supplier_name: "",
  });
  const [purForm, setPurForm] = useState({ quantity: "", unit_cost: "", supplier_name: "", payment_method: "cash", invoice_ref: "" });
  const [useForm, setUseForm] = useState({ quantity: "", movement_type: "manual_use", reason: "Daily baking prep" });

  const loadData = useCallback(async () => {
    const res = await apiFetch(`/api/inventory?include_sample=${includeSample}`);
    setIngredients(res.ingredients || []);
    setPurchases(res.recent_purchases || []);
    setMovements(res.recent_movements || []);
    setTotalValue(res.total_inventory_value || 0);
    setLowCount(res.low_stock_count || 0);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/inventory", {
        method: "POST",
        body: JSON.stringify({
          ...addForm,
          current_stock: Number(addForm.current_stock),
          reorder_level: Number(addForm.reorder_level),
          unit_cost: Number(addForm.unit_cost),
        }),
      });
      setAddModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseTarget) return;
    try {
      await apiFetch(`/api/inventory/${purchaseTarget.id}/purchase`, {
        method: "POST",
        body: JSON.stringify({
          ...purForm,
          quantity: Number(purForm.quantity),
          unit_cost: Number(purForm.unit_cost),
        }),
      });
      setPurchaseTarget(null);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usageTarget) return;
    try {
      await apiFetch(`/api/inventory/${usageTarget.id}/usage`, {
        method: "POST",
        body: JSON.stringify({ ...useForm, quantity: Number(useForm.quantity) }),
      });
      setUsageTarget(null);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const displayed = lowOnly ? ingredients.filter((i) => i.is_low_stock) : ingredients;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Ingredients &amp; Inventory
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Track flour, sugar, eggs, butter, chocolate, packaging, suppliers, purchases &amp; low-stock alerts
          </p>
        </div>
        <button onClick={() => setAddModal(true)} className="estella-btn-gold">
          <Plus className="h-4 w-4" /> Add Ingredient
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Tracked Ingredients" value={String(ingredients.length)} subtitle="Baking supplies & packaging" icon={<Package className="h-5 w-5" />} accent="espresso" />
        <StatCard title="Total Stock Asset Value" value={formatCurrency(totalValue, currencySymbol)} subtitle="Weighted average cost basis" icon={<ShoppingCart className="h-5 w-5" />} accent="gold" />
        <StatCard title="Low-Stock Alerts" value={String(lowCount)} subtitle={lowCount > 0 ? "Action needed before baking" : "All stock healthy"} icon={<AlertTriangle className="h-5 w-5" />} accent={lowCount > 0 ? "rose" : "emerald"} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
          {(["stock", "purchases", "movements"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize ${tab === t ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
            >
              {t === "stock" ? "Current Stock" : t === "purchases" ? "Purchase History" : "Stock Movements"}
            </button>
          ))}
        </div>
        {tab === "stock" && (
          <label className="flex items-center gap-2 text-xs font-semibold text-espresso-800 cursor-pointer">
            <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} className="rounded text-rose-600" />
            Show Low-Stock Alerts Only
          </label>
        )}
      </div>

      {tab === "stock" && (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Reorder Level</th>
                  <th className="px-4 py-3 text-right">Avg Unit Cost</th>
                  <th className="px-4 py-3 text-right">Stock Value</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {displayed.map((i) => (
                  <tr key={i.id} className="hover:bg-cream-50">
                    <td className="px-4 py-3 font-semibold text-espresso-900">
                      {i.name}{" "}
                      {i.is_low_stock && <Badge tone="rose">Low</Badge>}
                    </td>
                    <td className="px-4 py-3 text-espresso-600">{i.category}</td>
                    <td className={`px-4 py-3 text-right font-bold tabular-nums ${i.is_low_stock ? "text-rose-600" : "text-espresso-900"}`}>
                      {i.current_stock} {i.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-espresso-500">
                      {i.reorder_level} {i.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(i.unit_cost, currencySymbol)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCurrency(i.stock_value, currencySymbol)}</td>
                    <td className="px-4 py-3 text-espresso-600">{i.supplier_name || "—"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        onClick={() => {
                          setPurchaseTarget(i);
                          setPurForm({
                            quantity: String(Math.max(10, i.reorder_level)),
                            unit_cost: String(i.unit_cost),
                            supplier_name: i.supplier_name,
                            payment_method: "mobile_money",
                            invoice_ref: "",
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-espresso-900 px-2.5 py-1 text-[11px] font-semibold text-gold-300 hover:bg-espresso-800"
                      >
                        <ShoppingCart className="h-3 w-3" /> Restock
                      </button>
                      <button
                        onClick={() => {
                          setUsageTarget(i);
                          setUseForm({ quantity: "1", movement_type: "manual_use", reason: "Daily kitchen prep" });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-cream-400 px-2.5 py-1 text-[11px] font-semibold text-espresso-800 hover:bg-cream-200"
                      >
                        <ArrowDownCircle className="h-3 w-3" /> Use
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "purchases" && (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3 text-right">Quantity</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3 text-right">Total Cost</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 text-espresso-600">{formatDateTime(p.purchased_at)}</td>
                    <td className="px-4 py-3 font-semibold text-espresso-900">{p.ingredient_name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">+{p.quantity} {p.unit}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(p.unit_cost, currencySymbol)}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatCurrency(p.total_cost, currencySymbol)}</td>
                    <td className="px-4 py-3 text-espresso-600">{p.supplier_name}</td>
                    <td className="px-4 py-3"><Badge>{formatPaymentMethod(p.payment_method)}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "movements" && (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">Balance After</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-espresso-500">{formatDateTime(m.created_at)}</td>
                    <td className="px-4 py-3 font-semibold">{m.ingredient_name}</td>
                    <td className="px-4 py-3"><Badge tone={m.quantity_change > 0 ? "emerald" : "amber"}>{m.movement_type}</Badge></td>
                    <td className={`px-4 py-3 text-right font-bold tabular-nums ${m.quantity_change > 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change} {m.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{m.balance_after} {m.unit}</td>
                    <td className="px-4 py-3 text-espresso-600">{m.reason}</td>
                    <td className="px-4 py-3 text-espresso-500">{m.recorded_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Ingredient Modal */}
      <Modal open={addModal} onClose={() => setAddModal(false)} title="Add Bakery Ingredient or Supply">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div>
            <label className="estella-label">Ingredient Name</label>
            <input required value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} className="estella-input" placeholder="e.g. Heavy Whipping Cream" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Category</label>
              <select value={addForm.category} onChange={(e) => setAddForm({ ...addForm, category: e.target.value })} className="estella-input">
                <option value="Baking">Baking</option>
                <option value="Dairy">Dairy</option>
                <option value="Chocolate & Flavours">Chocolate &amp; Flavours</option>
                <option value="Packaging">Packaging</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="estella-label">Unit</label>
              <input required value={addForm.unit} onChange={(e) => setAddForm({ ...addForm, unit: e.target.value })} className="estella-input" placeholder="kg, liters, trays, pcs" />
            </div>
            <div>
              <label className="estella-label">Opening Stock</label>
              <input type="number" step="0.1" value={addForm.current_stock} onChange={(e) => setAddForm({ ...addForm, current_stock: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Low-Stock Reorder Level</label>
              <input type="number" step="0.1" value={addForm.reorder_level} onChange={(e) => setAddForm({ ...addForm, reorder_level: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Unit Cost ({currencySymbol})</label>
              <input type="number" step="0.01" value={addForm.unit_cost} onChange={(e) => setAddForm({ ...addForm, unit_cost: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Supplier</label>
              <input value={addForm.supplier_name} onChange={(e) => setAddForm({ ...addForm, supplier_name: e.target.value })} className="estella-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setAddModal(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Save Ingredient</button>
          </div>
        </form>
      </Modal>

      {/* Record Purchase Modal */}
      <Modal
        open={Boolean(purchaseTarget)}
        onClose={() => setPurchaseTarget(null)}
        title={`Restock ${purchaseTarget?.name}`}
        subtitle="Automatically recalculates weighted-average ingredient cost & updates recipe costs"
      >
        <form onSubmit={handlePurchase} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Quantity ({purchaseTarget?.unit})</label>
              <input type="number" step="0.1" required value={purForm.quantity} onChange={(e) => setPurForm({ ...purForm, quantity: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Unit Cost ({currencySymbol})</label>
              <input type="number" step="0.01" required value={purForm.unit_cost} onChange={(e) => setPurForm({ ...purForm, unit_cost: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Supplier</label>
              <input value={purForm.supplier_name} onChange={(e) => setPurForm({ ...purForm, supplier_name: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Payment Method</label>
              <select value={purForm.payment_method} onChange={(e) => setPurForm({ ...purForm, payment_method: e.target.value })} className="estella-input">
                <option value="cash">Cash</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          </div>
          <p className="rounded-xl bg-gold-50 border border-gold-200 p-3 text-xs text-espresso-800">
            Total Purchase Outflow:{" "}
            <strong>{formatCurrency(Number(purForm.quantity || 0) * Number(purForm.unit_cost || 0), currencySymbol)}</strong>
            {" "}— tracked cleanly as Inventory Asset (never double-counted as OPEX).
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setPurchaseTarget(null)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Record Purchase</button>
          </div>
        </form>
      </Modal>

      {/* Record Stock Usage Modal */}
      <Modal
        open={Boolean(usageTarget)}
        onClose={() => setUsageTarget(null)}
        title={`Record Stock Usage — ${usageTarget?.name}`}
        subtitle={`Currently available: ${usageTarget?.current_stock} ${usageTarget?.unit}`}
      >
        <form onSubmit={handleUsage} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Quantity Used ({usageTarget?.unit})</label>
              <input type="number" step="0.1" required value={useForm.quantity} onChange={(e) => setUseForm({ ...useForm, quantity: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Movement Type</label>
              <select value={useForm.movement_type} onChange={(e) => setUseForm({ ...useForm, movement_type: e.target.value })} className="estella-input">
                <option value="manual_use">Kitchen Usage</option>
                <option value="waste">Spoilage / Waste</option>
                <option value="adjustment">Audit Adjustment</option>
              </select>
            </div>
          </div>
          <div>
            <label className="estella-label">Reason / Notes</label>
            <input value={useForm.reason} onChange={(e) => setUseForm({ ...useForm, reason: e.target.value })} className="estella-input" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setUsageTarget(null)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-primary">Deduct Stock</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
