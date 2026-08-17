"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchApi } from "@/lib/api";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  student_id: string | null;
  department: string | null;
  year_of_study: number | null;
  avatar_url: string | null;
  role: "member" | "admin" | "super_admin";
  is_active: boolean;
  email_verified: boolean;
}

interface AuthContextType {
  user: any | null;
  profile: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (data: { email: string; password: string; fullName: string; studentId: string; department?: string }) => Promise<{ error: string | null; message?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchProfile = useCallback(async (jwtToken: string) => {
    try {
      const data = await fetchApi<UserProfile>("/api/v1/profile/me", {
        token: jwtToken,
      });
      setProfile(data);
    } catch (err) {
      console.warn("Could not fetch server profile:", err);
    }
  }, []);

  useEffect(() => {
    // Check initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setUser(session.user);
        setToken(session.access_token);
        fetchProfile(session.access_token);
      }
      setIsLoading(false);
    });

    // Listen to auth state transitions
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session) {
        setUser(session.user);
        setToken(session.access_token);
        await fetchProfile(session.access_token);
      } else {
        setUser(null);
        setProfile(null);
        setToken(null);
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, fetchProfile]);

  const signIn = async (email: string, password: string) => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail.endsWith("@thapar.edu")) {
      return { error: "Registration is strictly restricted to verified @thapar.edu institutional emails." };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error) {
      return { error: error.message };
    }
    return { error: null };
  };

  const signUp = async (data: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    department?: string;
  }) => {
    const trimmedEmail = data.email.trim().toLowerCase();
    if (!trimmedEmail.endsWith("@thapar.edu")) {
      return { error: "Registration is strictly restricted to verified @thapar.edu institutional emails." };
    }

    try {
      // Call backend registration endpoint (enforces domain server-side and creates profile)
      const res = await fetchApi<{ message: string; user_id: string }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: trimmedEmail,
          password: data.password,
          full_name: data.fullName,
          student_id: data.studentId,
          department: data.department || null,
        }),
      });

      return { error: null, message: res.message };
    } catch (err: any) {
      return { error: err.message || "Registration failed. Please try again." };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setToken(null);
  };

  const refreshProfile = async () => {
    if (token) {
      await fetchProfile(token);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        token,
        isLoading,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
