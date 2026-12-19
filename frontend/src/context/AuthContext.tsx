import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setUnauthorizedHandler } from "../services/api";
import { AuthUser } from "../types";

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  authRequired: boolean;
  googleEnabled: boolean;
  activeSessions: number;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authRequired, setAuthRequired] = useState<boolean>(true);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(false);
  const [activeSessions, setActiveSessions] = useState<number>(0);

  const refreshUser = useCallback(async () => {
    try {
      const providers = await api.getAuthProviders().catch(() => null);
      if (providers) {
        setGoogleEnabled(Boolean(providers.google_enabled));
        setAuthRequired(providers.auth_required !== false);
      }
      const me = await api.getMe();
      if (me?.authenticated && me?.user) {
        setUser(me.user);
        setActiveSessions(me.active_sessions || 1);
      } else {
        setUser(null);
        setActiveSessions(0);
      }
    } catch {
      setUser(null);
      setActiveSessions(0);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setActiveSessions(0);
    });
    refreshUser();
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setUser(res.user);
    setActiveSessions((prev) => Math.max(1, prev));
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    const res = await api.register({ full_name: fullName, email, password });
    setUser(res.user);
    setActiveSessions(1);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setActiveSessions(0);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await api.logoutAll();
    } finally {
      setUser(null);
      setActiveSessions(0);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        authRequired,
        googleEnabled,
        activeSessions,
        login,
        register,
        logout,
        logoutAll,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
