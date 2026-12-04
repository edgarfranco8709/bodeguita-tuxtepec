"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Package, DollarSign, Printer, Home as HomeIcon, AlertTriangle, Gift, RefreshCw } from "lucide-react";

type Producto = {
  id: string;
  name: string;
  stock_actual: number;
  valor_actual: number;
  inv_inicial: number;
  costo_inicial: number;
  ventas: number;
  compras: number;
  merma: number;
  stock_bonif: number;
};

type Lote = {
  id: string;
  product_id: string;
  quantity_initial: number;
  quantity_remaining: number;
  quantity_merma: number | null;
  unit_cost: number;
  purchase_date: string;
  supplier: string | null;
  products: { name: string } | null;
};

type MermaHistorial = {
  id: string;
  quantity: number;
  reason: string | null;
  created_at: string;
  product_id: string;
  products: { name: string } | null;
};

export default function InventarioPage() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("");
  const [mes, setMes] = useState("");
  const [mostrarFormInicial, setMostrarFormInicial] = useState(false);
  const [mostrarMerma, setMostrarMerma] = useState(false);
  const [mostrarHistorial, setMostrarHistorial] = useState(false);
  const [mostrarDiagnostico, setMostrarDiagnostico] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, string>>({});
  const [costos, setCostos] = useState<Record<string, string>>({});
  const [lotesMerma, setLotesMerma] = useState<Lote[]>([]);
  const [loteSeleccionado, setLoteSeleccionado] = useState("");
  const [cantidadMerma, setCantidadMerma] = useState("");
  const [motivoMerma, setMotivoMerma] = useState("");
  const [historialMerma, setHistorialMerma] = useState<MermaHistorial[]>([]);
  const [todosLotes, setTodosLotes] = useState<Lote[]>([]);

  useEffect(() => {
    const hoy = new Date();
    const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
    setMes(mesActual);
  }, []);

  useEffect(() => {
    if (mes) cargar();
  }, [mes]);

  async function cargar() {
    setLoading(true);
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split("T")[0];
    const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).toISOString().split("T")[0];

    const { data: prods } = await supabase.from("products").select("id, name").order("name");

    const { data: lotesTodos } = await supabase
      .from("purchase_lots")
      .select("id, product_id, quantity_initial, quantity_remaining, quantity_merma, unit_cost, purchase_date, supplier, products(name)")
      .order("purchase_date", { ascending: false });

    const { data: lotesMes } = await supabase
      .from("purchase_lots")
      .select("product_id, quantity_initial, quantity_remaining, supplier, unit_cost")
      .gte("purchase_date", inicioMes)
      .lte("purchase_date", finMes);

    const { data: ventasDelMes } = await supabase
      .from("sales")
      .select("id")
      .gte("sale_date", inicioMes)
      .lte("sale_date", finMes);

    const ventaIds = ventasDelMes?.map((v) => v.id) || [];

    let ventasMes: { product_id: string; quantity: number }[] = [];
    if (ventaIds.length > 0) {
      const { data: items } = await supabase
        .from("sale_items")
        .select("product_id, quantity")
        .in("sale_id", ventaIds);
      ventasMes = items || [];
    }

    const { data: mermaDelMes } = await supabase
      .from("merma_history")
      .select("product_id, quantity")
      .gte("created_at", inicioMes)
      .lte("created_at", finMes + "T23:59:59");

    const { data: mermaHist } = await supabase
      .from("merma_history")
      .select("id, quantity, reason, created_at, product_id, products(name)")
      .order("created_at", { ascending: false })
      .limit(50);

    const productosConStock: Producto[] = [];
    const cantMap: Record<string, string> = {};
    const costMap: Record<string, string> = {};

    if (prods) {
      for (const prod of prods) {
        const lotesProd = lotesTodos?.filter((l) => l.product_id === prod.id) || [];

        const mermaMesProd = mermaDelMes?.filter((m) => m.product_id === prod.id) || [];
        const mermaProd = mermaMesProd.reduce((sum, m) => sum + Number(m.quantity), 0);

        const lotesBonif = lotesProd.filter((l) => {
          const sup = (l.supplier || "").toLowerCase();
          return sup.includes("bonificación") || sup.includes("bonificacion");
        });
        const stockBonif = lotesBonif.reduce((sum, l) => sum + Number(l.quantity_remaining), 0);

        const lotesMesProd = lotesMes?.filter((l) => l.product_id === prod.id) || [];
        const lotesInvInicial = lotesMesProd.filter((l) => (l.supplier || "").includes("Inventario Inicial"));
        const stockInicial = lotesInvInicial.reduce((sum, l) => sum + Number(l.quantity_initial), 0);
        const valorIni = lotesInvInicial.reduce((sum, l) => sum + Number(l.quantity_initial) * Number(l.unit_cost), 0);
        const costoIni = stockInicial > 0 ? valorIni / stockInicial : 0;

        const lotesCompras = lotesMesProd.filter((l) => !(l.supplier || "").includes("Inventario Inicial"));
        const totalCompras = lotesCompras.reduce((sum, l) => sum + Number(l.quantity_initial), 0);

        const ventasProd = ventasMes.filter((v) => v.product_id === prod.id);
        const totalVentas = ventasProd.reduce((sum, v) => sum + Number(v.quantity), 0);

        // Stock = fórmula del mes: inicial + compras - ventas - merma
        const stockCalculado = stockInicial + totalCompras - totalVentas - mermaProd;

        // Valor = suma de remaining de lotes del mes * costo
        const valorCalculado = lotesMesProd.reduce((sum, l) => sum + Number(l.quantity_remaining) * Number(l.unit_cost), 0);

        productosConStock.push({
          id: prod.id,
          name: prod.name,
          stock_actual: stockCalculado,
          valor_actual: valorCalculado,
          inv_inicial: stockInicial,
          costo_inicial: costoIni,
          ventas: totalVentas,
          compras: totalCompras,
          merma: mermaProd,
          stock_bonif: stockBonif,
        });

        cantMap[prod.id] = stockInicial > 0 ? stockInicial.toString() : "";
        costMap[prod.id] = costoIni > 0 ? costoIni.toString() : "";
      }
    }

    setProductos(productosConStock);
    setCantidades(cantMap);
    setCostos(costMap);
    setLotesMerma(lotesTodos?.filter((l) => l.quantity_remaining > 0) || []);
    setTodosLotes(lotesTodos || []);
    setHistorialMerma(mermaHist || []);
    setLoading(false);
  }

  async function generarInventarioInicial() {
    if (!confirm("¿Generar inventario inicial de " + mes + " desde el stock actual de los lotes?")) return;

    const { data: lotes } = await supabase
      .from("purchase_lots")
      .select("product_id, quantity_remaining, unit_cost, supplier");

    if (!lotes || lotes.length === 0) {
      alert("No hay lotes");
      return;
    }

    const stockNormal: Record<string, { cantidad: number; valor: number }> = {};
    const stockBonif: Record<string, number> = {};

    for (const lote of lotes) {
      const cant = Number(lote.quantity_remaining);
      if (cant <= 0) continue;

      const esBonif = Number(lote.unit_cost) === 0 ||
                      (lote.supplier || "").toLowerCase().includes("bonif");

      if (esBonif) {
        stockBonif[lote.product_id] = (stockBonif[lote.product_id] || 0) + cant;
      } else {
        if (!stockNormal[lote.product_id]) {
          stockNormal[lote.product_id] = { cantidad: 0, valor: 0 };
        }
        stockNormal[lote.product_id].cantidad += cant;
        stockNormal[lote.product_id].valor += cant * Number(lote.unit_cost);
      }
    }

    const registrosNormales = Object.entries(stockNormal)
      .filter(([_, data]) => data.cantidad > 0)
      .map(([productId, data]) => ({
        product_id: productId,
        quantity: data.cantidad,
        unit_cost: data.cantidad > 0 ? data.valor / data.cantidad : 0,
        month: mes,
      }));

    const registrosBonif = Object.entries(stockBonif)
      .filter(([_, cant]) => cant > 0)
      .map(([productId, cant]) => ({
        product_id: productId,
        quantity: cant,
        unit_cost: 0,
        month: mes + "-bonif",
      }));

    const todos = [...registrosNormales, ...registrosBonif];

    if (todos.length === 0) {
      alert("No hay stock para generar inventario inicial");
      return;
    }

    await supabase.from("initial_inventory").delete().eq("month", mes);
    await supabase.from("initial_inventory").delete().eq("month", mes + "-bonif");

    const { error } = await supabase.from("initial_inventory").insert(todos);

    if (error) {
      alert("Error: " + error.message);
    } else {
      alert("Inventario inicial generado: " + registrosNormales.length + " productos normales + " + registrosBonif.length + " con bonificación (costo $0)");
      cargar();
    }
  }

  async function guardarInicial() {
    const registros = productos
      .filter((p) => cantidades[p.id] && Number(cantidades[p.id]) > 0)
      .map((p) => ({
        product_id: p.id,
        quantity: Number(cantidades[p.id]),
        unit_cost: Number(costos[p.id]) || 0,
        month: mes,
      }));

    if (registros.length === 0) {
      alert("Ingresa al menos una cantidad");
      return;
    }

    const { error } = await supabase.from("initial_inventory").upsert(registros, { onConflict: "product_id,month" });

    if (error) alert("Error: " + error.message);
    else {
      alert("Inventario inicial guardado");
      setMostrarFormInicial(false);
      cargar();
    }
  }

  async function trasladarALotes() {
    if (!confirm("¿Trasladar el inventario inicial a lotes para venta? Esto pondrá en 0 los lotes anteriores.")) return;

    const { data: normales } = await supabase
      .from("initial_inventory")
      .select("*")
      .eq("month", mes);

    const { data: bonifs } = await supabase
      .from("initial_inventory")
      .select("*")
      .eq("month", mes + "-bonif");

    const hoy = new Date().toISOString().split("T")[0];
    const inicioMes = hoy.substring(0, 7) + "-01";

    await supabase
      .from("purchase_lots")
      .update({ quantity_remaining: 0 })
      .lt("purchase_date", inicioMes)
      .gt("quantity_remaining", 0);

    for (const ini of normales || []) {
      const { data: existente } = await supabase
        .from("purchase_lots")
        .select("id")
        .eq("product_id", ini.product_id)
        .eq("supplier", "Inventario Inicial")
        .gte("purchase_date", inicioMes)
        .limit(1);

      if (existente && existente.length > 0) continue;

      await supabase.from("purchase_lots").insert({
        product_id: ini.product_id,
        quantity_initial: ini.quantity,
        quantity_remaining: ini.quantity,
        unit_cost: ini.unit_cost,
        purchase_date: hoy,
        supplier: "Inventario Inicial",
        payment_method: "Efectivo",
        cash_amount: 0,
        bank_amount: 0,
      });
    }

    for (const ini of bonifs || []) {
      const { data: existente } = await supabase
        .from("purchase_lots")
        .select("id")
        .eq("product_id", ini.product_id)
        .eq("supplier", "Inventario Inicial - Bonificación")
        .gte("purchase_date", inicioMes)
        .limit(1);

      if (existente && existente.length > 0) continue;

      await supabase.from("purchase_lots").insert({
        product_id: ini.product_id,
        quantity_initial: ini.quantity,
        quantity_remaining: ini.quantity,
        unit_cost: 0,
        purchase_date: hoy,
        supplier: "Inventario Inicial - Bonificación",
        payment_method: "Efectivo",
        cash_amount: 0,
        bank_amount: 0,
      });
    }

    alert("Inventario inicial trasladado. Lotes anteriores puestos en 0.");
    cargar();
  }

  async function registrarMerma() {
    if (!loteSeleccionado || !cantidadMerma || Number(cantidadMerma) <= 0) {
      alert("Selecciona un lote y cantidad válida");
      return;
    }

    const { data: loteDB } = await supabase
      .from("purchase_lots")
      .select("quantity_remaining, quantity_merma, product_id")
      .eq("id", loteSeleccionado)
      .single();

    if (!loteDB) {
      alert("Lote no encontrado");
      return;
    }

    if (Number(cantidadMerma) > Number(loteDB.quantity_remaining)) {
      alert("La merma (" + cantidadMerma + ") no puede ser mayor al disponible (" + loteDB.quantity_remaining + ")");
      return;
    }

    const nuevaMerma = Number(loteDB.quantity_merma || 0) + Number(cantidadMerma);
    const nuevoRemaining = Number(loteDB.quantity_remaining) - Number(cantidadMerma);

    const { error } = await supabase
      .from("purchase_lots")
      .update({ quantity_merma: nuevaMerma, quantity_remaining: nuevoRemaining })
      .eq("id", loteSeleccionado);

    if (error) {
      alert("Error: " + error.message);
      return;
    }

    await supabase.from("merma_history").insert({
      lot_id: loteSeleccionado,
      product_id: loteDB.product_id,
      quantity: Number(cantidadMerma),
      reason: motivoMerma || null,
    });

    alert("Merma registrada");
    setMostrarMerma(false);
    setLoteSeleccionado("");
    setCantidadMerma("");
    setMotivoMerma("");
    cargar();
  }

  function imprimir() {
    window.print();
  }

  function irAInicio() {
    setMostrarFormInicial(false);
    setMostrarMerma(false);
    setMostrarHistorial(false);
    setMostrarDiagnostico(false);
    setFiltro("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const productosFiltrados = filtro
    ? productos.filter((p) => p.name === filtro)
    : productos;

  const stockTotal = productosFiltrados.reduce((sum, p) => sum + p.stock_actual, 0);
  const valorTotal = productosFiltrados.reduce((sum, p) => sum + p.valor_actual, 0);
  const invInicialTotal = productosFiltrados.reduce((sum, p) => sum + p.inv_inicial, 0);
  const valorInicialTotal = productosFiltrados.reduce((sum, p) => sum + p.inv_inicial * p.costo_inicial, 0);
  const mermaTotal = productosFiltrados.reduce((sum, p) => sum + p.merma, 0);
  const stockBonifTotal = productosFiltrados.reduce((sum, p) => sum + p.stock_bonif, 0);

  const productoMedia = productos.find((p) => p.name.toLowerCase().includes("media victoria"));
  const lotesMedia = productoMedia
    ? todosLotes.filter((l) => l.product_id === productoMedia.id)
    : [];

  if (loading) return <div className="p-6">Cargando...</div>;

  return (
    <div className="space-y-6 print:p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={irAInicio} className="print:hidden">
            <HomeIcon className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Inventario</h1>
            <p className="text-muted-foreground">Stock actual y valor de inventario</p>
          </div>
        </div>
        <div className="flex gap-2 print:hidden flex-wrap">
          <Button variant="outline" size="icon" onClick={imprimir}>
            <Printer className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={() => setMostrarDiagnostico(!mostrarDiagnostico)}>
            Diagnóstico
          </Button>
          <Button variant="outline" onClick={() => setMostrarHistorial(!mostrarHistorial)}>
            Historial Merma
          </Button>
          <Button variant="outline" onClick={() => setMostrarMerma(!mostrarMerma)}>
            <AlertTriangle className="h-4 w-4 mr-2" /> Merma
          </Button>
          <Button variant="outline" onClick={() => setMostrarFormInicial(!mostrarFormInicial)}>
            + Inventario Inicial
          </Button>
          <Button variant="default" onClick={generarInventarioInicial}>
            <RefreshCw className="h-4 w-4 mr-2" /> Generar Inicial
          </Button>
          <Button onClick={trasladarALotes}>
            Trasladar a Lotes
          </Button>
        </div>
      </div>

      {mostrarDiagnostico && productoMedia && (
        <Card className="print:hidden border-orange-300">
          <CardHeader>
            <CardTitle className="text-orange-600">Diagnóstico: {productoMedia.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3 mb-4">
              <div className="bg-slate-100 p-3 rounded">
                <p className="text-sm text-muted-foreground">Stock por fórmula</p>
                <p className="text-xl font-bold">{productoMedia.stock_actual.toLocaleString()}</p>
              </div>
              <div className="bg-blue-100 p-3 rounded">
                <p className="text-sm text-muted-foreground">Suma remaining (todos los lotes)</p>
                <p className="text-xl font-bold">{lotesMedia.reduce((s, l) => s + Number(l.quantity_remaining), 0).toLocaleString()}</p>
              </div>
              <div className="bg-green-100 p-3 rounded">
                <p className="text-sm text-muted-foreground">Suma remaining (solo &gt; 0)</p>
                <p className="text-xl font-bold">{lotesMedia.filter(l => l.quantity_remaining > 0).reduce((s, l) => s + Number(l.quantity_remaining), 0).toLocaleString()}</p>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Fecha</th>
                  <th className="text-left py-2">Proveedor</th>
                  <th className="text-right py-2">Inicial</th>
                  <th className="text-right py-2">Remaining</th>
                  <th className="text-right py-2">Merma</th>
                  <th className="text-right py-2">Costo</th>
                </tr>
              </thead>
              <tbody>
                {lotesMedia.map((l) => (
                  <tr key={l.id} className="border-b">
                    <td className="py-2">{l.purchase_date}</td>
                    <td className="py-2">{l.supplier || "-"}</td>
                    <td className="py-2 text-right">{l.quantity_initial}</td>
                    <td className={`py-2 text-right font-medium ${l.quantity_remaining >= 0 ? "text-green-600" : "text-red-500"}`}>{l.quantity_remaining}</td>
                    <td className="py-2 text-right">{l.quantity_merma || 0}</td>
                    <td className="py-2 text-right">${Number(l.unit_cost).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {mostrarMerma && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Registrar merma</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Lote</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={loteSeleccionado}
                  onChange={(e) => setLoteSeleccionado(e.target.value)}
                >
                  <option value="">Selecciona un lote</option>
                  {lotesMerma.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.products?.name} | {l.purchase_date} | Disp: {l.quantity_remaining}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Cantidad</Label>
                <Input
                  type="number"
                  value={cantidadMerma}
                  onChange={(e) => setCantidadMerma(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="space-y-2">
                <Label>Motivo (opcional)</Label>
                <Input
                  value={motivoMerma}
                  onChange={(e) => setMotivoMerma(e.target.value)}
                  placeholder="Daño, vencimiento..."
                />
              </div>
              <div className="flex items-end gap-2">
                <Button onClick={registrarMerma}>Registrar</Button>
                <Button variant="outline" onClick={() => setMostrarMerma(false)}>Cancelar</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {mostrarHistorial && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Historial de mermas</CardTitle>
          </CardHeader>
          <CardContent>
            {historialMerma.length === 0 ? (
              <p className="text-muted-foreground">Sin registros de merma</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Fecha</th>
                    <th className="text-left py-2">Producto</th>
                    <th className="text-right py-2">Cantidad</th>
                    <th className="text-left py-2">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {historialMerma.map((m) => (
                    <tr key={m.id} className="border-b">
                      <td className="py-2">{new Date(m.created_at).toLocaleDateString("es-MX")}</td>
                      <td className="py-2">{m.products?.name || "-"}</td>
                      <td className="py-2 text-right text-red-600 font-medium">{m.quantity}</td>
                      <td className="py-2">{m.reason || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {mostrarFormInicial && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Capturar inventario inicial del mes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Producto</th>
                  <th className="text-right py-2 w-32">Cantidad</th>
                  <th className="text-right py-2 w-32">Costo</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((prod) => (
                  <tr key={prod.id} className="border-b">
                    <td className="py-2">{prod.name}</td>
                    <td className="py-2">
                      <Input
                        type="number"
                        className="h-8 text-right"
                        value={cantidades[prod.id] || ""}
                        onChange={(e) => setCantidades({ ...cantidades, [prod.id]: e.target.value })}
                        placeholder="0"
                      />
                    </td>
                    <td className="py-2">
                      <Input
                        type="number"
                        step="0.01"
                        className="h-8 text-right"
                        value={costos[prod.id] || ""}
                        onChange={(e) => setCostos({ ...costos, [prod.id]: e.target.value })}
                        placeholder="0.00"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex gap-2">
              <Button onClick={guardarInicial}>Guardar inventario inicial</Button>
              <Button variant="outline" onClick={() => setMostrarFormInicial(false)}>Cancelar</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2 items-end print:hidden">
        <div className="space-y-1">
          <Label className="text-xs">Producto</Label>
          <select
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm min-w-[250px]"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
          >
            <option value="">Todos los productos</option>
            {productos.map((p) => (
              <option key={p.id} value={p.name}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Stock Total</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${stockTotal < 0 ? "text-red-600" : ""}`}>{stockTotal.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">cartones</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Inventario $</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${valorTotal < 0 ? "text-red-600" : ""}`}>${Math.round(valorTotal).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">valor en inventario</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Inventario inicial</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{invInicialTotal.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">cartones al inicio</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Merma del mes</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{mermaTotal.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">cartones este mes</p>
          </CardContent>
        </Card>
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-blue-700">Stock Bonificación</CardTitle>
            <Gift className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{stockBonifTotal.toLocaleString()}</div>
            <p className="text-xs text-blue-600">cartones disponibles</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Valor inicial $</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${Math.round(valorInicialTotal).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">valor al inicio</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Productos</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3">Producto</th>
                <th className="text-right py-3">Inv. inicial</th>
                <th className="text-right py-3">Compras</th>
                <th className="text-right py-3">Ventas</th>
                <th className="text-right py-3">Merma mes</th>
                <th className="text-right py-3">Stock actual</th>
                <th className="text-right py-3 text-blue-600">Stock Bonif.</th>
                <th className="text-right py-3">Valor actual</th>
              </tr>
            </thead>
            <tbody>
              {productosFiltrados.map((prod) => (
                <tr key={prod.id} className="border-b">
                  <td className="py-3">{prod.name}</td>
                  <td className="py-3 text-right">{prod.inv_inicial.toLocaleString()}</td>
                  <td className="py-3 text-right text-green-600">{prod.compras.toLocaleString()}</td>
                  <td className="py-3 text-right text-orange-600">{prod.ventas.toLocaleString()}</td>
                  <td className="py-3 text-right text-red-600">{prod.merma.toLocaleString()}</td>
                  <td className={`py-3 text-right font-medium ${prod.stock_actual < 0 ? "text-red-600" : ""}`}>{prod.stock_actual.toLocaleString()}</td>
                  <td className={`py-3 text-right font-medium ${prod.stock_bonif > 0 ? "text-blue-600" : "text-muted-foreground"}`}>{prod.stock_bonif.toLocaleString()}</td>
                  <td className={`py-3 text-right ${prod.valor_actual < 0 ? "text-red-600" : ""}`}>${Math.round(prod.valor_actual).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}