import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from '../types';
import { api, ApiError } from '../lib/api-client';
import { extractValidAuthUser } from '../lib/auth-ui-utils';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<User>;
  register: (name: string, email: string, pass: string, confirmPass?: string, agreeTerms?: boolean) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me ?? null);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleRevoked = () => {
      setUser(null);
    };
    window.addEventListener('codepath:session-revoked', handleRevoked);
    return () => window.removeEventListener('codepath:session-revoked', handleRevoked);
  }, []);

  const login = async (email: string, pass: string) => {
    const res = await api.login(email, pass);
    const validUser = extractValidAuthUser(res);
    if (!validUser) {
      setUser(null);
      throw new ApiError(
        'Data pengguna tidak valid pada respons login.',
        502,
        'INVALID_SERVER_RESPONSE'
      );
    }
    setUser(validUser);
    return validUser;
  };

  const register = async (name: string, email: string, pass: string, confirmPass?: string, agreeTerms?: boolean) => {
    const res = await api.register(name, email, pass, confirmPass, agreeTerms);
    const validUser = extractValidAuthUser(res);
    if (!validUser) {
      setUser(null);
      throw new ApiError(
        'Data pengguna tidak valid pada respons pendaftaran.',
        502,
        'INVALID_SERVER_RESPONSE'
      );
    }
    setUser(validUser);
    return validUser;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
