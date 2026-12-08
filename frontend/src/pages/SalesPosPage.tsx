import React, { useEffect, useState, useCallback } from "react";
import { ShoppingBag, Plus, Minus, Trash2, Printer, Receipt, Search } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDateTime, formatPaymentMethod } from "../utils/format";
import type { Product, Sale, OrderPayment } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";

interface CartLine {
  product: Product;
  quantity: number;
}

export const SalesPosPage: React.FC = () => {
  const { includeSample, currencySymbol, business } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [orderPayments, setOrderPayments] = useState<OrderPayment[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("Walk-in Customer");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [discount, setDiscount] = useState("0");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [tab, setTab] = useState<"pos" | "history">("pos");

  const loadData = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      apiFetch(`/api/products?available=true&include_sample=${includeSample}`),
      apiFetch(`/api/sales?period=month&include_sample=${includeSample}`),
    ]);
    setProducts(pRes.products || []);
    setSales(sRes.sales || []);
    setOrderPayments(sRes.order_payments || []);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === productId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  };

  const subtotal = cart.reduce((acc, l) => acc + l.product.selling_price * l.quantity, 0);
  const discountVal = Math.min(subtotal, Math.max(0, Number(discount || 0)));
  const total = Math.max(0, subtotal - discountVal);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ sale: Sale }>("/api/sales", {
        method: "POST",
        body: JSON.stringify({
          customer_name: customerName || "Walk-in Customer",
          payment_method: paymentMethod,
          payment_reference: reference,
          discount_amount: discountVal,
          items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
        }),
      });
      setCart([]);
      setDiscount("0");
      setReference("");
      setReceiptSale(res.sale);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Sales Counter &amp; Receipts (POS)
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Fast walk-in checkout with automatic stock updates, multi-payment tracking &amp; printable receipts
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
          <button
            onClick={() => setTab("pos")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "pos" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
          >
            Walk-in POS Register
          </button>
          <button
            onClick={() => setTab("history")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "history" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
          >
            Sales &amp; Payments Ledger ({sales.length + orderPayments.length})
          </button>
        </div>
      </div>

      {tab === "pos" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Product Selection Grid */}
          <div className="lg:col-span-2 space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-espresso-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cakes, cupcakes, cookies..."
                className="estella-input pl-10"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="estella-card p-4 text-left hover:border-gold-500 hover:shadow-gold transition group"
                >
                  <div className="flex items-center justify-between">
                    <Badge tone="gold">{p.category_name}</Badge>
                    <span className="text-[11px] text-espresso-500">{p.stock_quantity} left</span>
                  </div>
                  <p className="mt-2.5 font-semibold text-sm text-espresso-900 group-hover:text-gold-700 line-clamp-2">
                    {p.name}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-base font-bold text-espresso-900 tabular-nums">
                      {formatCurrency(p.selling_price, currencySymbol)}
                    </span>
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-espresso-900 text-gold-300 group-hover:bg-gold-500 group-hover:text-espresso-950 transition">
                      <Plus className="h-4 w-4" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Checkout Cart */}
          <div className="estella-card p-5 flex flex-col h-fit sticky top-20">
            <h2 className="font-display text-lg font-bold text-espresso-900 flex items-center gap-2 pb-3 border-b border-cream-200">
              <ShoppingBag className="h-5 w-5 text-gold-600" /> Current Sale Cart
            </h2>

            <div className="my-4 space-y-2.5 max-h-72 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-xs text-espresso-400">
                  Tap any cake, cupcake, or cookie to add it to this sale.
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.product.id} className="flex items-center justify-between gap-2 rounded-xl bg-cream-100 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-espresso-900 truncate">{line.product.name}</p>
                      <p className="text-[11px] text-espresso-500">
                        {formatCurrency(line.product.selling_price, currencySymbol)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateQty(line.product.id, -1)}
                        className="rounded-lg bg-white border border-cream-300 p-1 hover:bg-cream-200"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold tabular-nums">{line.quantity}</span>
                      <button
                        onClick={() => updateQty(line.product.id, 1)}
                        className="rounded-lg bg-white border border-cream-300 p-1 hover:bg-cream-200"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => updateQty(line.product.id, -line.quantity)}
                        className="ml-1 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-cream-200 pt-4 text-xs">
              <div>
                <label className="estella-label">Customer Name</label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="estella-input py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="estella-label">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="estella-input py-2"
                  >
                    <option value="cash">Cash</option>
                    <option value="mobile_money">Mobile Money</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="estella-label">Discount ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="estella-input py-2"
                  />
                </div>
              </div>
              {paymentMethod !== "cash" && (
                <div>
                  <label className="estella-label">Transaction Reference</label>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Mobile money / bank ref #"
                    className="estella-input py-2"
                  />
                </div>
              )}

              <div className="rounded-xl bg-espresso-950 p-4 text-cream-100 space-y-1.5">
                <div className="flex justify-between text-xs text-cream-300">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(subtotal, currencySymbol)}</span>
                </div>
                {discountVal > 0 && (
                  <div className="flex justify-between text-xs text-gold-300">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatCurrency(discountVal, currencySymbol)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-gold-300 pt-1.5 border-t border-gold-500/25">
                  <span>Total Due</span>
                  <span className="tabular-nums">{formatCurrency(total, currencySymbol)}</span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                disabled={cart.length === 0 || submitting}
                className="estella-btn-gold w-full py-3"
              >
                <Receipt className="h-4 w-4" />
                {submitting ? "Recording Sale..." : "Complete Sale & Issue Receipt"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Cashier</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {sales.slice(0, 60).map((s) => (
                  <tr key={s.id} className="hover:bg-cream-50">
                    <td className="px-4 py-3 font-mono font-semibold text-espresso-900">
                      {s.receipt_number}{" "}
                      {s.is_sample_data && <Badge tone="gold">Demo</Badge>}
                    </td>
                    <td className="px-4 py-3 text-espresso-600">{formatDateTime(s.sold_at)}</td>
                    <td className="px-4 py-3 font-medium text-espresso-900">{s.customer_name}</td>
                    <td className="px-4 py-3 text-espresso-600">
                      {s.items.map((i) => `${i.quantity}x ${i.product_name.split("(")[0].trim()}`).join(", ")}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{formatPaymentMethod(s.payment_method)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-espresso-600">{s.cashier_name}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-espresso-900">
                      {formatCurrency(s.total_amount, currencySymbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setReceiptSale(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-cream-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-gold-100"
                      >
                        <Printer className="h-3 w-3" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable Branded Estella Bakery Receipt Modal */}
      <Modal
        open={Boolean(receiptSale)}
        onClose={() => setReceiptSale(null)}
        title="Estella Bakery Official Receipt"
        subtitle={receiptSale?.receipt_number}
      >
        {receiptSale && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-cream-300 bg-cream-50 p-5 text-xs">
              <div className="flex flex-col items-center text-center pb-4 border-b border-dashed border-cream-400">
                <img
                  src="/estella-logo.jpg"
                  alt="Estella Bakery"
                  className="h-16 w-16 rounded-xl object-cover border border-gold-400 mb-2"
                />
                <h4 className="font-display text-lg font-bold text-espresso-900">
                  {business?.name || "Estella Bakery"}
                </h4>
                <p className="italic text-espresso-500">{business?.tagline || "Sweet Moments, Always"}</p>
                <p className="text-[11px] text-espresso-500 mt-1">{business?.address} · {business?.phone}</p>
              </div>

              <div className="py-3 border-b border-dashed border-cream-400 grid grid-cols-2 gap-1 text-[11px]">
                <span className="text-espresso-500">Receipt #:</span>
                <span className="text-right font-mono font-bold">{receiptSale.receipt_number}</span>
                <span className="text-espresso-500">Date:</span>
                <span className="text-right">{formatDateTime(receiptSale.sold_at)}</span>
                <span className="text-espresso-500">Customer:</span>
                <span className="text-right font-semibold">{receiptSale.customer_name}</span>
                <span className="text-espresso-500">Cashier:</span>
                <span className="text-right">{receiptSale.cashier_name}</span>
                <span className="text-espresso-500">Payment:</span>
                <span className="text-right font-semibold">{formatPaymentMethod(receiptSale.payment_method)}</span>
              </div>

              <div className="py-3 border-b border-dashed border-cream-400 space-y-2">
                {receiptSale.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-2">
                    <span>
                      <strong>{item.quantity}x</strong> {item.product_name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(item.line_total, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 space-y-1">
                <div className="flex justify-between text-espresso-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(receiptSale.subtotal, currencySymbol)}</span>
                </div>
                {receiptSale.discount_amount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatCurrency(receiptSale.discount_amount, currencySymbol)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-espresso-900 pt-1">
                  <span>TOTAL PAID</span>
                  <span className="tabular-nums">{formatCurrency(receiptSale.total_amount, currencySymbol)}</span>
                </div>
              </div>
              <p className="mt-4 text-center text-[11px] italic text-espresso-500">
                Thank you for celebrating with Estella Bakery!
              </p>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => setReceiptSale(null)} className="estella-btn-outline">Close</button>
              <button onClick={() => window.print()} className="estella-btn-gold">
                <Printer className="h-4 w-4" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
