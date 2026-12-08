import React, { useEffect, useState, useCallback } from "react";
import { Plus, Search, Upload, Edit3, Trash2, CakeSlice, CheckCircle2, XCircle } from "lucide-react";
import { apiFetch, apiUrl } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";
import type { Product, ProductCategory } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";

export const ProductsPage: React.FC = () => {
  const { includeSample, currencySymbol, hasPermission } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [activeCat, setActiveCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    category_id: "",
    description: "",
    selling_price: "",
    unit_cost: "",
    stock_quantity: "0",
    low_stock_threshold: "5",
    is_available: true,
    is_customizable: false,
  });

  const canManage = hasPermission("manage_products");

  const loadData = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([
      apiFetch("/api/products/categories"),
      apiFetch(`/api/products?include_sample=${includeSample}`),
    ]);
    setCategories(catRes.categories || []);
    setProducts(prodRes.products || []);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setError("");
    setForm({
      name: "",
      category_id: categories[0]?.id ? String(categories[0].id) : "",
      description: "",
      selling_price: "",
      unit_cost: "",
      stock_quantity: "10",
      low_stock_threshold: "5",
      is_available: true,
      is_customizable: false,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setError("");
    setForm({
      name: p.name,
      category_id: String(p.category_id),
      description: p.description,
      selling_price: String(p.selling_price),
      unit_cost: String(p.unit_cost),
      stock_quantity: String(p.stock_quantity),
      low_stock_threshold: String(p.low_stock_threshold),
      is_available: p.is_available,
      is_customizable: p.is_customizable,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const payload = {
        ...form,
        category_id: Number(form.category_id),
        selling_price: Number(form.selling_price),
        unit_cost: Number(form.unit_cost || 0),
        stock_quantity: Number(form.stock_quantity || 0),
        low_stock_threshold: Number(form.low_stock_threshold || 5),
      };
      if (editing) {
        await apiFetch(`/api/products/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/api/products", { method: "POST", body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUploadImage = async (productId: number, file: File) => {
    const fd = new FormData();
    fd.append("image", file);
    try {
      await apiFetch(`/api/products/${productId}/image`, { method: "POST", body: fd });
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`Delete or archive "${p.name}"?`)) return;
    try {
      await apiFetch(`/api/products/${p.id}`, { method: "DELETE" });
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = products.filter((p) => {
    if (activeCat !== "all" && String(p.category_id) !== activeCat) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.sku.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Bakery Products Catalog
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Manage Estella Bakery&apos;s handcrafted Cakes, Cupcakes, and Cookies with pricing, photos &amp; margins
          </p>
        </div>
        {canManage && (
          <button onClick={openCreate} className="estella-btn-gold">
            <Plus className="h-4 w-4" /> Add Product
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCat("all")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeCat === "all"
                ? "bg-espresso-900 text-gold-300"
                : "bg-white border border-cream-300 text-espresso-700 hover:bg-cream-200"
            }`}
          >
            All Specialties ({products.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCat(String(c.id))}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeCat === String(c.id)
                  ? "bg-espresso-900 text-gold-300"
                  : "bg-white border border-cream-300 text-espresso-700 hover:bg-cream-200"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-espresso-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cakes, cupcakes, SKU..."
            className="estella-input pl-9 py-2"
          />
        </div>
      </div>

      {/* Product Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((p) => (
          <div key={p.id} className="estella-card overflow-hidden flex flex-col hover:border-gold-400/80 transition">
            {/* Image Header */}
            <div className="relative h-44 bg-gradient-to-br from-espresso-900 via-espresso-800 to-gold-700/40 flex items-center justify-center overflow-hidden">
              {p.image_url ? (
                <img src={apiUrl(p.image_url)} alt={p.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center text-gold-300/80">
                  <CakeSlice className="h-12 w-12 mb-1" />
                  <span className="text-[11px] uppercase tracking-widest font-semibold">{p.category_name}</span>
                </div>
              )}
              <div className="absolute top-3 left-3 flex gap-1.5">
                <Badge tone="espresso">{p.category_name}</Badge>
                {p.is_sample_data && <Badge tone="gold">Demo</Badge>}
              </div>
              <div className="absolute top-3 right-3">
                {p.is_available ? (
                  <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Available</Badge>
                ) : (
                  <Badge tone="rose"><XCircle className="h-3 w-3" /> Paused</Badge>
                )}
              </div>
              {canManage && (
                <label className="absolute bottom-3 right-3 cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-espresso-950/80 px-2.5 py-1.5 text-[11px] font-semibold text-gold-200 hover:bg-espresso-900 transition">
                  <Upload className="h-3.5 w-3.5" />
                  Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadImage(p.id, f);
                    }}
                  />
                </label>
              )}
            </div>

            <div className="p-5 flex-1 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-espresso-900 leading-snug">
                  {p.name}
                </h3>
                <span className="text-lg font-bold text-gold-700 tabular-nums shrink-0">
                  {formatCurrency(p.selling_price, currencySymbol)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-espresso-500 line-clamp-2 flex-1">
                {p.description || "Freshly baked at Estella Bakery."}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-cream-100 p-2.5 text-center text-xs">
                <div>
                  <p className="text-[10px] uppercase text-espresso-500">Est. Cost</p>
                  <p className="font-bold text-espresso-900 tabular-nums">{formatCurrency(p.unit_cost, currencySymbol)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-espresso-500">Margin</p>
                  <p className="font-bold text-emerald-700 tabular-nums">{p.profit_margin_pct}%</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-espresso-500">In Stock</p>
                  <p className={`font-bold tabular-nums ${p.stock_quantity <= p.low_stock_threshold ? "text-rose-600" : "text-espresso-900"}`}>
                    {p.stock_quantity} pcs
                  </p>
                </div>
              </div>

              {canManage && (
                <div className="mt-4 flex items-center justify-between pt-3 border-t border-cream-200">
                  <span className="text-[11px] font-mono text-espresso-400">SKU: {p.sku}</span>
                  <div className="flex gap-2">
                    <button onClick={() => openEdit(p)} className="estella-btn-outline py-1.5 px-3 text-xs">
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      className="rounded-xl border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Bakery Product" : "Add New Bakery Product"}
        subtitle="Estella Bakery specializes in Cakes, Cupcakes, and Cookies"
      >
        {error && <div className="mb-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="estella-label">Product Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="estella-input"
                placeholder='e.g. Golden Vanilla Bean Cake (8")'
              />
            </div>
            <div>
              <label className="estella-label">Category</label>
              <select
                required
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="estella-input"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="estella-label">Selling Price ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                className="estella-input"
              />
            </div>
            <div>
              <label className="estella-label">Est. Unit Cost ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                value={form.unit_cost}
                onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                className="estella-input"
              />
            </div>
            <div>
              <label className="estella-label">Ready Stock Quantity</label>
              <input
                type="number"
                value={form.stock_quantity}
                onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                className="estella-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="estella-label">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="estella-input"
                placeholder="Flavour profile, frosting, box count..."
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-espresso-800">
              <input
                type="checkbox"
                checked={form.is_available}
                onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
                className="rounded border-cream-400 text-gold-600 focus:ring-gold-500"
              />
              Available for Sale
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-espresso-800">
              <input
                type="checkbox"
                checked={form.is_customizable}
                onChange={(e) => setForm({ ...form, is_customizable: e.target.checked })}
                className="rounded border-cream-400 text-gold-600 focus:ring-gold-500"
              />
              Customizable Celebration Item
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setModalOpen(false)} className="estella-btn-outline">
              Cancel
            </button>
            <button type="submit" className="estella-btn-gold">
              {editing ? "Save Changes" : "Create Product"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
