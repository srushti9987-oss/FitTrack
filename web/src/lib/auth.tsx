"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, post } from "./api";
import type { User } from "./types";

interface AuthState {
  user: User | null; loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(v: { name: string; email: string; password: string; confirmPassword: string; accountType: "user" | "trainer" }): Promise<void>;
  logout(): Promise<void>;
  /** Re-reads /auth/me (after verifying email, accepting an invite, etc.). */
  refresh(): Promise<void>;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => { try { setUser((await api<{ user: User }>("/auth/me")).user); } catch { setUser(null); } }, []);
  useEffect(() => { refresh().finally(() => setLoading(false)); }, [refresh]);
  const login = useCallback(async (email: string, password: string) => { await post("/auth/login", { email, password }); await refresh(); }, [refresh]);
  const register = useCallback(async (v: Parameters<AuthState["register"]>[0]) => { await post("/auth/register", v); await refresh(); }, [refresh]);
  const logout = useCallback(async () => { await post("/auth/logout").catch(() => {}); setUser(null); }, []);
  return <Ctx.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</Ctx.Provider>;
}
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error("useAuth must be used inside AuthProvider"); return c; };
