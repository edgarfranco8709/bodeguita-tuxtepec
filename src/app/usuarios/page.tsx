"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "next/navigation";
import { Trash2, UserPlus } from "lucide-react";

type Usuario = {
  id: string;
  email: string | null;
  role: string;
};

export default function UsuariosPage() {
  const router = useRouter();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string | null>(null);
  const [emailInvitar, setEmailInvitar] = useState("");
  const [rolInvitar, setRolInvitar] = useState("administradora");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    async function verificarAdmin() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      const userRole = profile?.role?.toLowerCase().trim() || "visualizador";
      setRole(userRole);

      if (userRole !== "admin") {
        router.push("/");
        return;
      }

      cargarUsuarios();
    }

    verificarAdmin();
  }, [router]);

  async function cargarUsuarios() {
    setLoading(true);

    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, role, email")
      .order("role");

    if (error) {
      console.error(error);
      setLoading(false);
      return;
    }

    setUsuarios(profiles || []);
    setLoading(false);
  }

  async function cambiarRol(userId: string, nuevoRol: string) {
    const { error } = await supabase
      .from("profiles")
      .update({ role: nuevoRol })
      .eq("id", userId);

    if (error) alert("Error: " + error.message);
    else cargarUsuarios();
  }

  async function invitarUsuario() {
    if (!emailInvitar.trim()) {
      alert("Ingresa un correo");
      return;
    }

    setEnviando(true);

    const { data, error } = await supabase.auth.signUp({
      email: emailInvitar.trim(),
      password: "Temp123456",
    });

    if (error) {
      alert("Error al invitar: " + error.message);
      setEnviando(false);
      return;
    }

    if (data.user) {
      await supabase.from("profiles").upsert({
        id: data.user.id,
        role: rolInvitar,
        email: emailInvitar.trim(),
      });
    }

    alert("Usuario creado.\nCorreo: " + emailInvitar + "\nContraseña temporal: Temp123456");
    setEmailInvitar("");
    setEnviando(false);
    cargarUsuarios();
  }

  async function eliminarUsuario(userId: string) {
    if (!confirm("¿Eliminar este usuario?")) return;

    const { error } = await supabase.from("profiles").delete().eq("id", userId);

    if (error) {
      alert("Error: " + error.message);
      return;
    }

    alert("Usuario eliminado de la app.");
    cargarUsuarios();
  }

  if (!role || role !== "admin") {
    return <p className="p-6">Cargando...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Usuarios</h1>
        <p className="text-muted-foreground">Administra los accesos del sistema</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Invitar nuevo usuario
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2 md:col-span-2">
              <Label>Correo electrónico</Label>
              <Input
                type="email"
                placeholder="correo@ejemplo.com"
                value={emailInvitar}
                onChange={(e) => setEmailInvitar(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Rol</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={rolInvitar}
                onChange={(e) => setRolInvitar(e.target.value)}
              >
                <option value="admin">Administrador</option>
                <option value="administradora">Administradora</option>
                <option value="visualizador">Visualizador</option>
              </select>
            </div>
          </div>
          <Button onClick={invitarUsuario} disabled={enviando}>
            {enviando ? "Enviando..." : "Enviar invitación"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Se crea el usuario con contraseña temporal: <strong>Temp123456</strong>
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Usuarios registrados</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p>Cargando...</p>
          ) : usuarios.length === 0 ? (
            <p className="text-muted-foreground">No hay usuarios</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3">Correo</th>
                  <th className="text-left py-3">Rol</th>
                  <th className="text-right py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id} className="border-b">
                    <td className="py-3">{u.email || "Sin correo"}</td>
                    <td className="py-3">
                      <select
                        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                        value={u.role}
                        onChange={(e) => cambiarRol(u.id, e.target.value)}
                      >
                        <option value="admin">Administrador</option>
                        <option value="administradora">Administradora</option>
                        <option value="visualizador">Visualizador</option>
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => eliminarUsuario(u.id)}
                        title="Eliminar"
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}