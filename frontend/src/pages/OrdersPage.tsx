import React, { useEffect, useState, useCallback } from "react";
import { Plus, UserPlus, DollarSign, Calendar, Cake, Phone } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency, formatDateTime, formatPaymentMethod } from "../utils/format";
import type { Customer, CustomOrder } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";

const STATUS_OPTIONS = ["pending", "confirmed", "in_production", "ready", "completed", "cancelled"] as const;

export const OrdersPage: React.FC = () => {
  const { includeSample, currencySymbol } = useAuth();
  const [tab, setTab] = useState<"orders" | "customers">("orders");
  const [orders, setOrders] = useState<CustomOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");

  const [orderModal, setOrderModal] = useState(false);
  const [custModal, setCustModal] = useState(false);
  const [payModalOrder, setPayModalOrder] = useState<CustomOrder | null>(null);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);

  const [orderForm, setOrderForm] = useState({
    customer_id: "",
    customer_name: "",
    customer_phone: "",
    item_type: "Custom Cake",
    cake_size: "8 inch",
    flavour: "Belgian Dark Chocolate",
    design_details: "",
    inscription: "",
    quantity: "1",
    special_instructions: "",
    fulfillment_type: "collection",
    delivery_address: "",
    due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    total_price: "55000",
    deposit_amount: "25000",
    payment_method: "mobile_money",
  });

  const [custForm, setCustForm] = useState({ full_name: "", phone: "", email: "", address: "", notes: "" });
  const [payForm, setPayForm] = useState({ amount: "", payment_method: "mobile_money", reference: "", notes: "" });

  const loadData = useCallback(async () => {
    const [oRes, cRes] = await Promise.all([
      apiFetch(`/api/orders?include_sample=${includeSample}`),
      apiFetch(`/api/customers?include_sample=${includeSample}`),
    ]);
    setOrders(oRes.orders || []);
    setCustomers(cRes.customers || []);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          ...orderForm,
          customer_id: orderForm.customer_id ? Number(orderForm.customer_id) : undefined,
          quantity: Number(orderForm.quantity),
          total_price: Number(orderForm.total_price),
          deposit_amount: Number(orderForm.deposit_amount || 0),
        }),
      });
      setOrderModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/customers", { method: "POST", body: JSON.stringify(custForm) });
      setCustModal(false);
      setCustForm({ full_name: "", phone: "", email: "", address: "", notes: "" });
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleStatusChange = async (orderId: number, status: string) => {
    try {
      await apiFetch(`/api/orders/${orderId}`, { method: "PUT", body: JSON.stringify({ status }) });
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalOrder) return;
    try {
      await apiFetch(`/api/orders/${payModalOrder.id}/payments`, {
        method: "POST",
        body: JSON.stringify({ ...payForm, amount: Number(payForm.amount) }),
      });
      setPayModalOrder(null);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const openCustomerHistory = async (customerId: number) => {
    try {
      const res = await apiFetch<{ customer: Customer }>(`/api/customers/${customerId}`);
      setHistoryCustomer(res.customer);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filteredOrders = orders.filter((o) => statusFilter === "all" || o.status === statusFilter);

  const statusTone = (st: string) => {
    if (st === "completed" || st === "ready") return "emerald";
    if (st === "in_production") return "gold";
    if (st === "cancelled") return "rose";
    return "amber";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Customers &amp; Custom Cake Orders
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Track bespoke cakes, cupcake towers, flavours, deposits, balances, and delivery schedules
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setCustModal(true)} className="estella-btn-outline">
            <UserPlus className="h-4 w-4" /> New Customer
          </button>
          <button onClick={() => setOrderModal(true)} className="estella-btn-gold">
            <Plus className="h-4 w-4" /> New Custom Order
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
          <button
            onClick={() => setTab("orders")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "orders" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
          >
            Custom Orders ({orders.length})
          </button>
          <button
            onClick={() => setTab("customers")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === "customers" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
          >
            Customers Directory ({customers.length})
          </button>
        </div>

        {tab === "orders" && (
          <div className="flex flex-wrap gap-1.5">
            {["all", ...STATUS_OPTIONS].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                  statusFilter === st ? "bg-gold-500 text-espresso-950" : "bg-white border border-cream-300 text-espresso-600"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "orders" ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredOrders.map((o) => (
            <div key={o.id} className="estella-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gold-700">{o.order_number}</span>
                    <Badge tone={statusTone(o.status) as any}>{o.status.replace("_", " ")}</Badge>
                    {o.is_sample_data && <Badge tone="gold">Demo</Badge>}
                  </div>
                  <h3 className="font-display text-lg font-bold text-espresso-900 mt-1">
                    {o.customer_name} — {o.item_type}
                  </h3>
                  <p className="text-xs text-espresso-500 flex items-center gap-3 mt-0.5">
                    <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {o.customer_phone}</span>
                    <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> Due {formatDateTime(o.due_date)}</span>
                  </p>
                </div>

                <select
                  value={o.status}
                  onChange={(e) => handleStatusChange(o.id, e.target.value)}
                  className="rounded-xl border border-cream-400 bg-cream-50 px-2.5 py-1.5 text-xs font-semibold text-espresso-900"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>{st.replace("_", " ").toUpperCase()}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl bg-cream-100/80 p-3.5 text-xs space-y-1">
                <p>
                  <Cake className="inline h-3.5 w-3.5 mr-1 text-gold-700" />
                  <strong>Size:</strong> {o.cake_size} · <strong>Flavour:</strong> {o.flavour} · <strong>Qty:</strong> {o.quantity}
                </p>
                {o.inscription && <p><strong>Inscription:</strong> &ldquo;{o.inscription}&rdquo;</p>}
                {o.design_details && <p><strong>Design:</strong> {o.design_details}</p>}
                <p>
                  <strong>Fulfillment:</strong> <span className="capitalize">{o.fulfillment_type}</span>
                  {o.delivery_address ? ` — ${o.delivery_address}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-cream-200">
                <div className="flex gap-4 text-xs">
                  <div>
                    <span className="text-espresso-500 block text-[10px] uppercase">Total</span>
                    <strong className="text-espresso-900 tabular-nums">{formatCurrency(o.total_price, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="text-espresso-500 block text-[10px] uppercase">Paid</span>
                    <strong className="text-emerald-700 tabular-nums">{formatCurrency(o.amount_paid, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="text-espresso-500 block text-[10px] uppercase">Balance Due</span>
                    <strong className={`tabular-nums ${o.balance_due > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                      {formatCurrency(o.balance_due, currencySymbol)}
                    </strong>
                  </div>
                </div>

                {o.balance_due > 0 && o.status !== "cancelled" && (
                  <button
                    onClick={() => {
                      setPayModalOrder(o);
                      setPayForm({ amount: String(o.balance_due), payment_method: "mobile_money", reference: "", notes: "" });
                    }}
                    className="estella-btn-primary py-2 px-3 text-xs"
                  >
                    <DollarSign className="h-3.5 w-3.5" /> Record Payment
                  </button>
                )}
              </div>

              {o.payments.length > 0 && (
                <div className="text-[11px] text-espresso-500 bg-cream-50 rounded-lg px-3 py-2">
                  Payments:{" "}
                  {o.payments.map((p) => `${formatCurrency(p.amount, currencySymbol)} (${formatPaymentMethod(p.payment_method)})`).join(" · ")}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Address</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-cream-50">
                    <td className="px-4 py-3 font-semibold text-espresso-900">
                      {c.full_name} {c.is_sample_data && <Badge tone="gold">Demo</Badge>}
                    </td>
                    <td className="px-4 py-3">{c.phone}</td>
                    <td className="px-4 py-3 text-espresso-500">{c.email || "—"}</td>
                    <td className="px-4 py-3 text-espresso-500">{c.address || "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold">{c.total_orders}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-espresso-900">
                      {formatCurrency(c.total_spent, currencySymbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openCustomerHistory(c.id)}
                        className="rounded-lg border border-cream-400 px-2.5 py-1 text-[11px] font-semibold text-espresso-800 hover:bg-gold-100"
                      >
                        View History
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Custom Order Modal */}
      <Modal open={orderModal} onClose={() => setOrderModal(false)} title="Create Custom Bakery Order" size="lg">
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="estella-label">Select Existing Customer (or leave blank to register new below)</label>
              <select
                value={orderForm.customer_id}
                onChange={(e) => setOrderForm({ ...orderForm, customer_id: e.target.value })}
                className="estella-input"
              >
                <option value="">-- Register New Customer Inline --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name} ({c.phone})</option>
                ))}
              </select>
            </div>
            {!orderForm.customer_id && (
              <>
                <div>
                  <label className="estella-label">New Customer Name</label>
                  <input required value={orderForm.customer_name} onChange={(e) => setOrderForm({ ...orderForm, customer_name: e.target.value })} className="estella-input" />
                </div>
                <div>
                  <label className="estella-label">Customer Phone</label>
                  <input required value={orderForm.customer_phone} onChange={(e) => setOrderForm({ ...orderForm, customer_phone: e.target.value })} className="estella-input" />
                </div>
              </>
            )}
            <div>
              <label className="estella-label">Item Type</label>
              <select value={orderForm.item_type} onChange={(e) => setOrderForm({ ...orderForm, item_type: e.target.value })} className="estella-input">
                <option value="Custom Cake">Custom Cake</option>
                <option value="Cupcake Tower">Cupcake Tower / Box</option>
                <option value="Cookie Gift Platter">Cookie Gift Platter</option>
              </select>
            </div>
            <div>
              <label className="estella-label">Cake Size / Pack</label>
              <input value={orderForm.cake_size} onChange={(e) => setOrderForm({ ...orderForm, cake_size: e.target.value })} className="estella-input" placeholder='e.g. 8 inch, 2-Tier' />
            </div>
            <div>
              <label className="estella-label">Flavour</label>
              <input value={orderForm.flavour} onChange={(e) => setOrderForm({ ...orderForm, flavour: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Quantity</label>
              <input type="number" min="1" value={orderForm.quantity} onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })} className="estella-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="estella-label">Design &amp; Colour Details</label>
              <input value={orderForm.design_details} onChange={(e) => setOrderForm({ ...orderForm, design_details: e.target.value })} className="estella-input" placeholder="Gold drip, floral buttercream, star toppers..." />
            </div>
            <div>
              <label className="estella-label">Inscription on Cake</label>
              <input value={orderForm.inscription} onChange={(e) => setOrderForm({ ...orderForm, inscription: e.target.value })} className="estella-input" placeholder="Happy Birthday!" />
            </div>
            <div>
              <label className="estella-label">Delivery / Collection Date</label>
              <input type="datetime-local" required value={orderForm.due_date} onChange={(e) => setOrderForm({ ...orderForm, due_date: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Fulfillment</label>
              <select value={orderForm.fulfillment_type} onChange={(e) => setOrderForm({ ...orderForm, fulfillment_type: e.target.value })} className="estella-input">
                <option value="collection">Bakery Collection</option>
                <option value="delivery">Delivery</option>
              </select>
            </div>
            <div>
              <label className="estella-label">Delivery Address (if delivery)</label>
              <input value={orderForm.delivery_address} onChange={(e) => setOrderForm({ ...orderForm, delivery_address: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Total Order Price ({currencySymbol})</label>
              <input type="number" step="0.01" required value={orderForm.total_price} onChange={(e) => setOrderForm({ ...orderForm, total_price: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Deposit Paid Now ({currencySymbol})</label>
              <input type="number" step="0.01" value={orderForm.deposit_amount} onChange={(e) => setOrderForm({ ...orderForm, deposit_amount: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Deposit Payment Method</label>
              <select value={orderForm.payment_method} onChange={(e) => setOrderForm({ ...orderForm, payment_method: e.target.value })} className="estella-input">
                <option value="cash">Cash</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setOrderModal(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Save Custom Order</button>
          </div>
        </form>
      </Modal>

      {/* Register Customer Modal */}
      <Modal open={custModal} onClose={() => setCustModal(false)} title="Register Bakery Customer">
        <form onSubmit={handleCreateCustomer} className="space-y-3.5">
          <div>
            <label className="estella-label">Full Name</label>
            <input required value={custForm.full_name} onChange={(e) => setCustForm({ ...custForm, full_name: e.target.value })} className="estella-input" />
          </div>
          <div>
            <label className="estella-label">Phone Number</label>
            <input required value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} className="estella-input" />
          </div>
          <div>
            <label className="estella-label">Email</label>
            <input type="email" value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} className="estella-input" />
          </div>
          <div>
            <label className="estella-label">Address</label>
            <input value={custForm.address} onChange={(e) => setCustForm({ ...custForm, address: e.target.value })} className="estella-input" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setCustModal(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Register Customer</button>
          </div>
        </form>
      </Modal>

      {/* Record Balance Payment Modal */}
      <Modal
        open={Boolean(payModalOrder)}
        onClose={() => setPayModalOrder(null)}
        title={`Record Payment — ${payModalOrder?.order_number}`}
        subtitle={`Outstanding balance: ${formatCurrency(payModalOrder?.balance_due, currencySymbol)}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="estella-label">Amount ({currencySymbol})</label>
            <input type="number" step="0.01" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="estella-input" />
          </div>
          <div>
            <label className="estella-label">Payment Method</label>
            <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="estella-input">
              <option value="cash">Cash</option>
              <option value="mobile_money">Mobile Money</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
            </select>
          </div>
          <div>
            <label className="estella-label">Reference / Note</label>
            <input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} className="estella-input" placeholder="MoMo / Bank ref #" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setPayModalOrder(null)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">Save Payment</button>
          </div>
        </form>
      </Modal>

      {/* Customer Order History Modal */}
      <Modal
        open={Boolean(historyCustomer)}
        onClose={() => setHistoryCustomer(null)}
        title={`Order History — ${historyCustomer?.full_name}`}
        subtitle={`${historyCustomer?.phone || ""} · Total Spent: ${formatCurrency(historyCustomer?.total_spent, currencySymbol)}`}
        size="lg"
      >
        <div className="space-y-3">
          {(historyCustomer?.orders || []).length === 0 ? (
            <p className="text-xs text-espresso-500 py-4">No orders recorded yet for this customer.</p>
          ) : (
            (historyCustomer?.orders || []).map((ord) => (
              <div key={ord.id} className="rounded-xl border border-cream-200 bg-cream-50 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-gold-700">{ord.order_number}</span>
                  <Badge tone={statusTone(ord.status) as any}>{ord.status.replace("_", " ")}</Badge>
                </div>
                <p className="font-semibold text-espresso-900">
                  {ord.item_type} — {ord.cake_size} {ord.flavour} (Qty: {ord.quantity})
                </p>
                <div className="flex justify-between text-espresso-600 pt-1">
                  <span>Due: {formatDateTime(ord.due_date)}</span>
                  <span>
                    Paid: <strong>{formatCurrency(ord.amount_paid, currencySymbol)}</strong> / {formatCurrency(ord.total_price, currencySymbol)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};
