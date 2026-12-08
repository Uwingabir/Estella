import React, { useEffect, useState, useCallback } from "react";
import { ChefHat, Plus, CheckCircle2, BookOpen, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDateTime } from "../utils/format";
import type { Recipe, ProductionBatch, Product, Ingredient } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";

export const ProductionPage: React.FC = () => {
  const { includeSample, currencySymbol } = useAuth();
  const [tab, setTab] = useState<"batches" | "recipes">("batches");
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);

  const [batchModal, setBatchModal] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<ProductionBatch | null>(null);
  const [recipeModal, setRecipeModal] = useState(false);

  const [batchForm, setBatchForm] = useState({ product_id: "", planned_quantity: "10", notes: "" });
  const [compForm, setCompForm] = useState({ produced_quantity: "", waste_quantity: "0", waste_reason: "" });
  const [recipeForm, setRecipeForm] = useState<{
    product_id: string;
    yield_quantity: string;
    prep_time_minutes: string;
    instructions: string;
    items: { ingredient_id: string; quantity_required: string }[];
  }>({
    product_id: "",
    yield_quantity: "1",
    prep_time_minutes: "60",
    instructions: "",
    items: [{ ingredient_id: "", quantity_required: "0.5" }],
  });

  const loadData = useCallback(async () => {
    const [bRes, rRes, pRes, iRes] = await Promise.all([
      apiFetch(`/api/production/batches?include_sample=${includeSample}`),
      apiFetch("/api/production/recipes"),
      apiFetch(`/api/products?include_sample=${includeSample}`),
      apiFetch(`/api/inventory?include_sample=${includeSample}`),
    ]);
    setBatches(bRes.batches || []);
    setRecipes(rRes.recipes || []);
    setProducts(pRes.products || []);
    setIngredients(iRes.ingredients || []);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePlanBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/production/batches", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(batchForm.product_id),
          planned_quantity: Number(batchForm.planned_quantity),
          notes: batchForm.notes,
        }),
      });
      setBatchModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCompleteBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    try {
      await apiFetch(`/api/production/batches/${completeTarget.id}/complete`, {
        method: "POST",
        body: JSON.stringify({
          produced_quantity: Number(compForm.produced_quantity),
          waste_quantity: Number(compForm.waste_quantity || 0),
          waste_reason: compForm.waste_reason,
        }),
      });
      setCompleteTarget(null);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/production/recipes", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(recipeForm.product_id),
          yield_quantity: Number(recipeForm.yield_quantity),
          prep_time_minutes: Number(recipeForm.prep_time_minutes),
          instructions: recipeForm.instructions,
          items: recipeForm.items
            .filter((i) => i.ingredient_id && Number(i.quantity_required) > 0)
            .map((i) => ({ ingredient_id: Number(i.ingredient_id), quantity_required: Number(i.quantity_required) })),
        }),
      });
      setRecipeModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Production &amp; Recipe Costing
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Plan daily bakes, manage ingredient recipes, auto-deduct consumed stock &amp; monitor production waste
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setRecipeForm({
                product_id: products[0]?.id ? String(products[0].id) : "",
                yield_quantity: "1",
                prep_time_minutes: "60",
                instructions: "",
                items: [{ ingredient_id: ingredients[0]?.id ? String(ingredients[0].id) : "", quantity_required: "0.5" }],
              });
              setRecipeModal(true);
            }}
            className="estella-btn-outline"
          >
            <BookOpen className="h-4 w-4" /> Create / Edit Recipe
          </button>
          <button
            onClick={() => {
              setBatchForm({ product_id: products[0]?.id ? String(products[0].id) : "", planned_quantity: "8", notes: "" });
              setBatchModal(true);
            }}
            className="estella-btn-gold"
          >
            <Plus className="h-4 w-4" /> Plan Production Batch
          </button>
        </div>
      </div>

      <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
        <button
          onClick={() => setTab("batches")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "batches" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
        >
          Production Batches ({batches.length})
        </button>
        <button
          onClick={() => setTab("recipes")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "recipes" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
        >
          Standard Recipes &amp; Costing ({recipes.length})
        </button>
      </div>

      {tab === "batches" ? (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Batch #</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Planned</th>
                  <th className="px-4 py-3 text-right">Produced</th>
                  <th className="px-4 py-3 text-right">Waste</th>
                  <th className="px-4 py-3 text-right">Est. Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-cream-50">
                    <td className="px-4 py-3 font-mono font-semibold text-espresso-900">
                      {b.batch_code} {b.is_sample_data && <Badge tone="gold">Demo</Badge>}
                    </td>
                    <td className="px-4 py-3 font-medium text-espresso-900">{b.product_name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{b.planned_quantity}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">{b.produced_quantity}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-600">
                      {b.waste_quantity > 0 ? `${b.waste_quantity} (${formatCurrency(b.waste_cost, currencySymbol)})` : "0"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCurrency(b.ingredient_cost, currencySymbol)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={b.status === "completed" ? "emerald" : b.status === "in_progress" ? "gold" : "amber"}>
                        {b.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-espresso-500">{formatDateTime(b.scheduled_for)}</td>
                    <td className="px-4 py-3 text-right">
                      {b.status !== "completed" && (
                        <button
                          onClick={() => {
                            setCompleteTarget(b);
                            setCompForm({ produced_quantity: String(b.planned_quantity), waste_quantity: "0", waste_reason: "" });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete Batch
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {recipes.map((r) => {
            const margin = r.selling_price > 0 ? (((r.selling_price - r.estimated_unit_cost) / r.selling_price) * 100).toFixed(1) : "0";
            return (
              <div key={r.id} className="estella-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-espresso-900 flex items-center gap-2">
                      <ChefHat className="h-5 w-5 text-gold-600" />
                      {r.product_name}
                    </h3>
                    <p className="text-xs text-espresso-500 mt-0.5">
                      Yields {r.yield_quantity} unit(s) per batch · Prep time: {r.prep_time_minutes} mins
                    </p>
                  </div>
                  <Badge tone="emerald">{margin}% Margin</Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-cream-100 p-3 text-center text-xs">
                  <div>
                    <span className="text-[10px] uppercase text-espresso-500 block">Batch Cost</span>
                    <strong className="tabular-nums">{formatCurrency(r.estimated_batch_cost, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-espresso-500 block">Unit Cost</span>
                    <strong className="tabular-nums text-gold-700">{formatCurrency(r.estimated_unit_cost, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-espresso-500 block">Sell Price</span>
                    <strong className="tabular-nums">{formatCurrency(r.selling_price, currencySymbol)}</strong>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold text-espresso-700 uppercase text-[10px] tracking-wider">Ingredients Required</p>
                  {r.items.map((it) => (
                    <div key={it.id} className="flex justify-between border-b border-cream-200/70 pb-1">
                      <span>{it.ingredient_name} ({it.quantity_required} {it.unit})</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(it.line_cost, currencySymbol)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Plan Production Batch Modal */}
      <Modal open={batchModal} onClose={() => setBatchModal(false)} title="Plan New Production Batch">
        <form onSubmit={handlePlanBatch} className="space-y-4">
          <div>
            <label className="estella-label">Product to Bake</label>
            <select required value={batchForm.product_id} onChange={(e) => setBatchForm({ ...batchForm, product_id: e.target.value })} className="estella-input">
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="estella-label">Planned Quantity (Units / Boxes)</label>
            <input type="number" min="1" required value={batchForm.planned_quantity} onChange={(e) => setBatchForm({ ...batchForm, planned_quantity: e.target.value })} className="estella-input" />
          </div>
          <div>
            <label className="estella-label">Kitchen Notes</label>
            <input value={batchForm.notes} onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })} className="estella-input" placeholder="Morning bake / weekend rush prep" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setBatchModal(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Schedule Batch</button>
          </div>
        </form>
      </Modal>

      {/* Complete Batch Modal */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title={`Complete Batch ${completeTarget?.batch_code}`}
        subtitle="Automatically deducts recipe ingredients from inventory & adds finished units to product stock"
      >
        <form onSubmit={handleCompleteBatch} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Total Produced Quantity</label>
              <input type="number" min="1" required value={compForm.produced_quantity} onChange={(e) => setCompForm({ ...compForm, produced_quantity: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Damaged / Waste Quantity</label>
              <input type="number" min="0" value={compForm.waste_quantity} onChange={(e) => setCompForm({ ...compForm, waste_quantity: e.target.value })} className="estella-input" />
            </div>
          </div>
          <div>
            <label className="estella-label">Waste Reason (if any)</label>
            <input value={compForm.waste_reason} onChange={(e) => setCompForm({ ...compForm, waste_reason: e.target.value })} className="estella-input" placeholder="e.g. Over-baked tray, cracked frosting" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setCompleteTarget(null)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Complete &amp; Update Stock</button>
          </div>
        </form>
      </Modal>

      {/* Recipe Builder Modal */}
      <Modal open={recipeModal} onClose={() => setRecipeModal(false)} title="Recipe & Ingredient Cost Builder" size="lg">
        <form onSubmit={handleSaveRecipe} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="estella-label">Product</label>
              <select required value={recipeForm.product_id} onChange={(e) => setRecipeForm({ ...recipeForm, product_id: e.target.value })} className="estella-input">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="estella-label">Batch Yield (Units)</label>
              <input type="number" min="1" required value={recipeForm.yield_quantity} onChange={(e) => setRecipeForm({ ...recipeForm, yield_quantity: e.target.value })} className="estella-input" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="estella-label mb-0">Recipe Ingredients</label>
              <button
                type="button"
                onClick={() =>
                  setRecipeForm({
                    ...recipeForm,
                    items: [...recipeForm.items, { ingredient_id: ingredients[0]?.id ? String(ingredients[0].id) : "", quantity_required: "0.25" }],
                  })
                }
                className="text-xs font-semibold text-gold-700 hover:underline"
              >
                + Add Ingredient Row
              </button>
            </div>
            {recipeForm.items.map((row, idx) => (
              <div key={idx} className="flex gap-2">
                <select
                  value={row.ingredient_id}
                  onChange={(e) => {
                    const next = [...recipeForm.items];
                    next[idx].ingredient_id = e.target.value;
                    setRecipeForm({ ...recipeForm, items: next });
                  }}
                  className="estella-input flex-1"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={row.quantity_required}
                  onChange={(e) => {
                    const next = [...recipeForm.items];
                    next[idx].quantity_required = e.target.value;
                    setRecipeForm({ ...recipeForm, items: next });
                  }}
                  className="estella-input w-28"
                  placeholder="Qty"
                />
                {recipeForm.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRecipeForm({ ...recipeForm, items: recipeForm.items.filter((_, i) => i !== idx) })}
                    className="rounded-xl border border-rose-200 px-2.5 text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="estella-label">Baking Instructions</label>
            <textarea rows={2} value={recipeForm.instructions} onChange={(e) => setRecipeForm({ ...recipeForm, instructions: e.target.value })} className="estella-input" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setRecipeModal(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Save Recipe &amp; Recalculate Cost</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
