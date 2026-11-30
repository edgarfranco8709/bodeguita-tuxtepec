"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function useUserRole() {
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function getRole() {
      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();

        if (userError || !user) {
          setRole(null);
          setLoading(false);
          return;
        }

        // Buscamos el perfil
        const { data, error } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();

        if (error || !data?.role) {
          // Si no encuentra perfil, buscamos por email como respaldo
          const { data: byEmail } = await supabase
            .from("profiles")
            .select("role")
            .eq("email", user.email)
            .single();

          setRole(byEmail?.role || "visualizador");
        } else {
          setRole(data.role);
        }
      } catch (err) {
        console.error(err);
        setRole("visualizador");
      } finally {
        setLoading(false);
      }
    }

    getRole();
  }, []);

  return { role, loading };
}