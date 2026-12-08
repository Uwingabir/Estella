import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AppLayout } from "./components/layout/AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ProductsPage } from "./pages/ProductsPage";
import { OrdersPage } from "./pages/OrdersPage";
import { SalesPosPage } from "./pages/SalesPosPage";
import { InventoryPage } from "./pages/InventoryPage";
import { ProductionPage } from "./pages/ProductionPage";
import { ExpensesFinancePage } from "./pages/ExpensesFinancePage";
import { EmployeesPage } from "./pages/EmployeesPage";
import { ReportsPage } from "./pages/ReportsPage";
import { AiAssistantPage } from "./pages/AiAssistantPage";

const ProtectedRoute: React.FC<{ children: React.ReactNode; permission?: string }> = ({
  children,
  permission,
}) => {
  const { user, loading, hasPermission } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 text-sm text-espresso-600">
        Loading Estella Bakery...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (permission && !hasPermission(permission)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="orders" element={<ProtectedRoute permission="manage_orders"><OrdersPage /></ProtectedRoute>} />
            <Route path="sales" element={<ProtectedRoute permission="record_sales"><SalesPosPage /></ProtectedRoute>} />
            <Route path="inventory" element={<ProtectedRoute permission="manage_inventory"><InventoryPage /></ProtectedRoute>} />
            <Route path="production" element={<ProtectedRoute permission="manage_production"><ProductionPage /></ProtectedRoute>} />
            <Route path="finance" element={<ProtectedRoute permission="view_financials"><ExpensesFinancePage /></ProtectedRoute>} />
            <Route path="reports" element={<ProtectedRoute permission="view_reports"><ReportsPage /></ProtectedRoute>} />
            <Route path="ai" element={<ProtectedRoute permission="use_ai_assistant"><AiAssistantPage /></ProtectedRoute>} />
            <Route path="employees" element={<ProtectedRoute permission="manage_employees"><EmployeesPage /></ProtectedRoute>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
