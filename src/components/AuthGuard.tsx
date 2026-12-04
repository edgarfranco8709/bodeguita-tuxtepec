"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setReady(true);
    }, 2000);

    supabase.auth.getSession().then(({ data: { session } }) => {
      clearTimeout(timer);
      if (!session?.user && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      setReady(true);
    }).catch(() => {
      clearTimeout(timer);
      setReady(true);
    });

    return () => clearTimeout(timer);
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Cargando...</p>
      </div>
    );
  }

  return <>{children}</>;
}