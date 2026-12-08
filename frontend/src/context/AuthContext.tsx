import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiFetch, getToken, setToken } from "../api/client";
import type { Business, User } from "../types";

interface AuthContextValue {
  user: User | null;
  business: Business | null;
  loading: boolean;
  hasSampleData: boolean;
  includeSample: boolean;
  setIncludeSample: (val: boolean) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  hasPermission: (key: string) => boolean;
  currencySymbol: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [hasSampleData, setHasSampleData] = useState(false);
  const [includeSample, setIncludeSample] = useState(true);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User; business: Business; has_sample_data: boolean }>("/api/auth/me");
      setUser(data.user);
      setBusiness(data.business);
      setHasSampleData(data.has_sample_data);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
    const onUnauth = () => {
      setUser(null);
    };
    window.addEventListener("estella-unauthorized", onUnauth);
    return () => window.removeEventListener("estella-unauthorized", onUnauth);
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{
      access_token: string;
      user: User;
      business: Business;
      has_sample_data: boolean;
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(data.access_token);
    setUser(data.user);
    setBusiness(data.business);
    setHasSampleData(data.has_sample_data);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  const hasPermission = (key: string) => {
    if (!user) return false;
    if (user.role === "owner") return true;
    return Boolean(user.permissions?.[key]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        loading,
        hasSampleData,
        includeSample,
        setIncludeSample,
        login,
        logout,
        refreshProfile,
        hasPermission,
        currencySymbol: business?.currency_symbol || "FRW ",
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
