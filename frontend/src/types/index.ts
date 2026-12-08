export interface Business {
  id: number;
  name: string;
  slug: string;
  business_type: string;
  tagline: string;
  currency_code: string;
  currency_symbol: string;
  phone: string;
  email: string;
  address: string;
  logo_url: string;
  settings: Record<string, unknown>;
}

export interface User {
  id: number;
  business_id: number;
  full_name: string;
  email: string;
  phone: string;
  role: "owner" | "manager" | "employee";
  job_title: string;
  permissions: Record<string, boolean>;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string | null;
}

export interface ProductCategory {
  id: number;
  name: string;
  description: string;
  display_order: number;
  is_active: boolean;
}

export interface Product {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  sku: string;
  description: string;
  selling_price: number;
  unit_cost: number;
  profit_margin_pct: number;
  stock_quantity: number;
  low_stock_threshold: number;
  image_url: string;
  is_available: boolean;
  is_customizable: boolean;
  is_sample_data: boolean;
}

export interface Customer {
  id: number;
  full_name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  total_orders: number;
  total_spent: number;
  is_sample_data: boolean;
  orders?: CustomOrder[];
}

export interface OrderPayment {
  id: number;
  order_id: number;
  receipt_number: string;
  amount: number;
  payment_method: string;
  payment_type: string;
  reference: string;
  notes: string;
  recorded_by: string;
  paid_at: string;
  order_number?: string;
  customer_name?: string;
  is_sample_data?: boolean;
}

export interface CustomOrder {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  product_id: number | null;
  product_name: string | null;
  item_type: string;
  cake_size: string;
  flavour: string;
  design_details: string;
  inscription: string;
  quantity: number;
  special_instructions: string;
  fulfillment_type: string;
  delivery_address: string;
  due_date: string;
  status: "pending" | "confirmed" | "in_production" | "ready" | "completed" | "cancelled";
  total_price: number;
  estimated_cost: number;
  deposit_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: "unpaid" | "partial" | "paid";
  recorded_by: string;
  payments: OrderPayment[];
  is_sample_data: boolean;
  created_at: string;
}

export interface SaleItem {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  line_total: number;
}

export interface Sale {
  id: number;
  receipt_number: string;
  customer_name: string;
  cashier_name: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  total_cost: number;
  gross_profit: number;
  payment_method: string;
  payment_reference: string;
  notes: string;
  status: string;
  items: SaleItem[];
  is_sample_data: boolean;
  sold_at: string;
}

export interface Ingredient {
  id: number;
  name: string;
  category: string;
  unit: string;
  current_stock: number;
  reorder_level: number;
  unit_cost: number;
  stock_value: number;
  is_low_stock: boolean;
  supplier_name: string;
  supplier_contact: string;
  is_sample_data: boolean;
}

export interface InventoryPurchase {
  id: number;
  ingredient_id: number;
  ingredient_name: string;
  unit: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  supplier_name: string;
  payment_method: string;
  invoice_ref: string;
  recorded_by: string;
  purchased_at: string;
  is_sample_data: boolean;
}

export interface StockMovement {
  id: number;
  ingredient_name: string;
  unit: string;
  movement_type: string;
  quantity_change: number;
  balance_after: number;
  reason: string;
  recorded_by: string;
  created_at: string;
}

export interface RecipeItem {
  id?: number;
  ingredient_id: number;
  ingredient_name?: string;
  unit?: string;
  quantity_required: number;
  unit_cost?: number;
  line_cost?: number;
}

export interface Recipe {
  id: number;
  product_id: number;
  product_name: string;
  selling_price: number;
  yield_quantity: number;
  instructions: string;
  prep_time_minutes: number;
  estimated_batch_cost: number;
  estimated_unit_cost: number;
  items: RecipeItem[];
}

export interface ProductionBatch {
  id: number;
  batch_code: string;
  product_id: number;
  product_name: string;
  planned_quantity: number;
  produced_quantity: number;
  waste_quantity: number;
  waste_reason: string;
  ingredient_cost: number;
  waste_cost: number;
  unit_production_cost: number;
  status: string;
  notes: string;
  scheduled_for: string;
  completed_at: string | null;
  recorded_by: string;
  is_sample_data: boolean;
}

export interface Expense {
  id: number;
  category: string;
  title: string;
  description: string;
  amount: number;
  payment_method: string;
  vendor: string;
  receipt_ref: string;
  counts_as_opex: boolean;
  recorded_by: string;
  is_sample_data: boolean;
  incurred_at: string;
}

export interface FinancialSummary {
  walkin_sales_count: number;
  order_payments_count: number;
  walkin_revenue: number;
  order_revenue: number;
  total_revenue: number;
  walkin_cogs: number;
  order_cogs: number;
  waste_cost: number;
  cogs: number;
  gross_profit: number;
  gross_margin_pct: number;
  operating_expenses: number;
  opex_by_category: Record<string, number>;
  net_profit: number;
  net_margin_pct: number;
  ingredient_purchases_cash: number;
  total_cash_outflows: number;
  net_cash_flow: number;
  payment_methods: Record<string, number>;
  accounting_note: string;
  restricted?: boolean;
}

export interface ActivityLog {
  id: number;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
  is_sample_data: boolean;
}

export interface AIPendingAction {
  id: number;
  action_type: string;
  summary: string;
  payload: Record<string, unknown>;
  status: "pending" | "confirmed" | "cancelled" | "failed";
  result_summary: string;
}

export interface AIMessage {
  id: number;
  sender: "user" | "assistant";
  content: string;
  tools_used: string[];
  data_snapshot: Record<string, number>;
  pending_action: AIPendingAction | null;
  created_at: string;
}
