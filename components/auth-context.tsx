"use client";

import { createContext, useContext } from "react";
import type { AuthUser } from "@/lib/auth";

export const AuthContext = createContext<AuthUser | null>(null);

export function useAuth() {
  return useContext(AuthContext);
}
