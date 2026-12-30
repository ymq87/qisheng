"use client";

import type { ReactNode } from "react";
import type { AuthUser } from "@/lib/auth";
import { AuthContext } from "@/components/auth-context";
import { PlayerProvider } from "@/components/player-provider";
import { ToastProvider } from "@/components/toast-provider";

export function Providers({ user, children }: { user: AuthUser | null; children: ReactNode }) {
  return (
    <AuthContext.Provider value={user}>
      <ToastProvider>
        <PlayerProvider>{children}</PlayerProvider>
      </ToastProvider>
    </AuthContext.Provider>
  );
}
