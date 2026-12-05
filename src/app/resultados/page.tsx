"use client";

import { useEffect, useState, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Printer, Share2, ChevronLeft, ChevronRight, AlertCircle, CheckCircle } from "lucide-react";

export default function ResultadosPage() {
  const [loading, setLoading] = useState(true);
  const [mesSeleccionado, setMesSeleccionado] = useState(() => {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
  });

  const [ingresos, setIngresos] = useState(0);
  const [costoVentas, setCostoVentas] = useState(0);
  const [gastos, setGastos] = useState(0);
  const [gastosPorCategoria, setGastosPorCategoria] = useState<{ nombre: string; monto: number }[]>([]);
  const [bonificacion, setBonificacion] = useState(0);
  const [cartones, setCartones] = useState(0);

  const [ingresosAnt, setIngresosAnt] = useState(0);
  const [costoAnt, setCostoAnt] = useState(0);
  const [gastosAnt, setGastosAnt] = useState(0);
  const [bonificacionAnt, setBonificacionAnt] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    cargar();
  }, [mesSeleccionado]);

  function obtenerRango(mesStr: string, anterior = false) {
    const [anio, mes] = mesStr.split("-").map(Number);
    let m = mes - 1;
    let a = anio;
    if (anterior) {
      m -= 1;
      if (m < 0) { m = 11; a -= 1; }
    }
    const inicio = new Date(a, m, 1);
    const fin = new Date(a, m + 1, 0);
    return { inicio: inicio.toISOString().split("T")[0], fin: fin.toISOString().split("T")[0] };
  }

  function nombreMes(mesStr: string) {
    const [anio, mes] = mesStr.split("-").map(Number);
    return new Date(anio, mes - 1, 1).toLocaleString("es-MX", { month: "long", year: "numeric" });
  }

  async function cargar() {
    setLoading(true);
    const rango = obtenerRango(mesSeleccionado);
    const rangoAnt = obtenerRango(mesSeleccionado, true);

    const { data: ventas } = await supabase.from("sales").select("id").gte("sale_date", rango.inicio).lte("sale_date", rango.fin);
    const { data: ventasAnt } = await supabase.from("sales").select("id").gte("sale_date", rangoAnt.inicio).lte("sale_date", rangoAnt.fin);
    const { data: items } = await supabase.from("sale_items").select("sale_id, quantity, unit_price, unit_cost, lot_id");

    const { data: lotesBonif } = await supabase.from("purchase_lots").select("id").eq("supplier", "Grupo Modelo Tuxtepec-Bonificación");
    const idsLotesBonif = new Set(lotesBonif?.map((l) => l.id) || []);

    const { data: categorias } = await supabase.from("expense_categories").select("id, name");
    const { data: gastosData } = await supabase.from("expenses").select("amount, category_id").gte("expense_date", rango.inicio).lte("expense_date", rango.fin);
    const { data: gastosAntData } = await supabase.from("expenses").select("amount").gte("expense_date", rangoAnt.inicio).lte("expense_date", rangoAnt.fin);

    let ing = 0, costo = 0, cart = 0, bonif = 0;
    if (ventas && items) {
      const ids = new Set(ventas.map((v) => v.id));
      const itemsFiltrados = items.filter((i) => ids.has(i.sale_id));
      ing = itemsFiltrados.reduce((s, i) => s + Number(i.quantity) * Number(i.unit_price), 0);
      costo = itemsFiltrados.reduce((s, i) => s + Number(i.quantity) * Number(i.unit_cost || 0), 0);
      cart = itemsFiltrados.reduce((s, i) => s + Number(i.quantity), 0);
      for (const item of itemsFiltrados) {
        if (item.lot_id && idsLotesBonif.has(item.lot_id)) {
          bonif += Number(item.quantity) * Number(item.unit_price);
        }
      }
    }

    let ingAnt = 0, costoA = 0, bonifAnt = 0;
    if (ventasAnt && items) {
      const idsAnt = new Set(ventasAnt.map((v) => v.id));
      const itemsFiltradosAnt = items.filter((i) => idsAnt.has(i.sale_id));
      ingAnt = itemsFiltradosAnt.reduce((s, i) => s + Number(i.quantity) * Number(i.unit_price), 0);
      costoA = itemsFiltradosAnt.reduce((s, i) => s + Number(i.quantity) * Number(i.unit_cost || 0), 0);
      for (const item of itemsFiltradosAnt) {
        if (item.lot_id && idsLotesBonif.has(item.lot_id)) {
          bonifAnt += Number(item.quantity) * Number(item.unit_price);
        }
      }
    }

    const gastosMap: Record<string, number> = {};
    if (gastosData && categorias) {
      gastosData.forEach((g) => {
        const cat = categorias.find((c) => c.id === g.category_id);
        const nombre = cat?.name || "Otros";
        gastosMap[nombre] = (gastosMap[nombre] || 0) + Number(g.amount);
      });
    }

    setIngresos(ing);
    setCostoVentas(costo);
    setGastos(gastosData ? gastosData.reduce((s, g) => s + Number(g.amount), 0) : 0);
    setGastosPorCategoria(Object.entries(gastosMap).map(([nombre, monto]) => ({ nombre, monto })).sort((a, b) => b.monto - a.monto));
    setBonificacion(bonif);
    setCartones(cart);
    setIngresosAnt(ingAnt);
    setCostoAnt(costoA);
    setGastosAnt(gastosAntData ? gastosAntData.reduce((s, g) => s + Number(g.amount), 0) : 0);
    setBonificacionAnt(bonifAnt);
    setLoading(false);
  }

  function cambiarMes(delta: number) {
    const [anio, mes] = mesSeleccionado.split("-").map(Number);
    const fecha = new Date(anio, mes - 1 + delta, 1);
    setMesSeleccionado(`${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`);
  }

  function imprimir() {
    window.print();
  }

  async function compartirImagen() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = 900;
    canvas.height = 700;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 900, 700);

    // Header
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 900, 90);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px Arial";
    ctx.fillText("La Bodeguita Tuxtepec", 40, 45);
    ctx.font = "18px Arial";
    ctx.fillText(`Estado de Resultados — ${nombreMes(mesSeleccionado)}`, 40, 72);

    const ub = ingresos - costoVentas;
    const un = ub - gastos;

    // Caja Ventas
    ctx.fillStyle = "#f0fdf4";
    ctx.fillRect(40, 120, 390, 100);
    ctx.fillStyle = "#0f172a";
    ctx.font = "16px Arial";
    ctx.fillText("Ventas", 55, 150);
    ctx.font = "bold 28px Arial";
    ctx.fillStyle = "#16a34a";
    ctx.fillText(`$${Math.round(ingresos).toLocaleString()}`, 55, 190);

    // Caja Utilidad Neta
    ctx.fillStyle = un >= 0 ? "#f0fdf4" : "#fff7ed";
    ctx.fillRect(470, 120, 390, 100);
    ctx.fillStyle = "#0f172a";
    ctx.font = "16px Arial";
    ctx.fillText("Utilidad Neta", 485, 150);
    ctx.font = "bold 28px Arial";
    ctx.fillStyle = un >= 0 ? "#16a34a" : "#ea580c";
    ctx.fillText(`$${Math.round(un).toLocaleString()}`, 485, 190);

    // Variaciones
    const varVentas = variacion(ingresos, ingresosAnt);
    const varUtil = variacion(un, utilidadNetaAnt);
    ctx.font = "13px Arial";
    ctx.fillStyle = varVentas >= 0 ? "#16a34a" : "#dc2626";
    ctx.fillText(`${varVentas >= 0 ? "+" : ""}${varVentas.toFixed(1)}% vs anterior`, 55, 245);
    ctx.fillStyle = varUtil >= 0 ? "#16a34a" : "#dc2626";
    ctx.fillText(`${varUtil >= 0 ? "+" : ""}${varUtil.toFixed(1)}% vs anterior`, 485, 245);

    // Separador
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, 270);
    ctx.lineTo(860, 270);
    ctx.stroke();

    // Desglose
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px Arial";
    ctx.fillText("Desglose", 40, 305);

    const detalles = [
      { label: "Costo de ventas", valor: -costoVentas },
      { label: "Utilidad Bruta", valor: ub },
      { label: "Gastos de operación", valor: -gastos },
      { label: "Bonificación", valor: bonificacion },
      { label: "Cartones vendidos", valor: cartones, esCartones: true },
      { label: "Margen neto", valor: pct(un, ingresos), esPorcentaje: true },
    ];

    let y = 340;
    detalles.forEach((d) => {
      ctx.font = "15px Arial";
      ctx.fillStyle = "#475569";
      ctx.fillText(d.label, 55, y);
      ctx.font = "bold 15px Arial";
      ctx.textAlign = "right";
      if (d.esCartones) {
        ctx.fillStyle = "#0f172a";
        ctx.fillText(d.valor.toLocaleString(), 845, y);
      } else if (d.esPorcentaje) {
        ctx.fillStyle = "#0f172a";
        ctx.fillText(`${d.valor.toFixed(1)}%`, 845, y);
      } else {
        const prefijo = d.valor < 0 ? "-" : d.valor > 0 && d.label === "Bonificación" ? "+" : "";
        ctx.fillStyle = d.valor < 0 ? "#dc2626" : d.label === "Bonificación" ? "#16a34a" : "#0f172a";
        ctx.fillText(`${prefijo}$${Math.round(Math.abs(d.valor)).toLocaleString()}`, 845, y);
      }
      ctx.textAlign = "left";
      y += 35;
    });

    // Footer
    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px Arial";
    ctx.fillText("Generado desde La Bodeguita Tuxtepec", 40, 670);

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `resultados-${mesSeleccionado}.png`, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Estado de Resultados", text: `Resultados ${nombreMes(mesSeleccionado)}` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `resultados-${mesSeleccionado}.png`;
        a.click();
      }
    });
  }

  const utilidadBruta = ingresos - costoVentas;
  const utilidadNeta = utilidadBruta - gastos;
  const utilidadBrutaAnt = ingresosAnt - costoAnt;
  const utilidadNetaAnt = utilidadBrutaAnt - gastosAnt;

  function variacion(actual: number, anterior: number) {
    if (anterior === 0) return actual > 0 ? 100 : 0;
    return ((actual - anterior) / Math.abs(anterior)) * 100;
  }

  function pct(valor: number, base: number) {
    if (base === 0) return 0;
    return (valor / base) * 100;
  }

  const recomendaciones = [];
  if (variacion(gastos, gastosAnt) > 15) {
    recomendaciones.push({ tipo: "alerta", texto: `Los gastos subieron ${variacion(gastos, gastosAnt).toFixed(1)}% vs mes anterior` });
  }
  if (bonificacion > 0 && ingresos > 0) {
    recomendaciones.push({ tipo: "ok", texto: `La bonificación representó ${pct(bonificacion, ingresos).toFixed(1)}% de las ventas` });
  }
  if (pct(utilidadNeta, ingresos) < 5 && ingresos > 0) {
    recomendaciones.push({ tipo: "alerta", texto: "El margen neto está por debajo del 5%" });
  }
  if (recomendaciones.length === 0) {
    recomendaciones.push({ tipo: "ok", texto: "Los indicadores se mantienen estables" });
  }

  if (loading) return <div className="p-6">Cargando...</div>;

  return (
    <div className="space-y-6">
      <style jsx global>{`
        @media print {
          aside, nav, .print\\:hidden { display: none !important; }
          main { margin: 0 !important; padding: 20px !important; width: 100% !important; }
          body { background: white !important; }
        }
      `}</style>

      <canvas ref={canvasRef} className="hidden" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => cambiarMes(-1)} className="print:hidden">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-center">
            <h1 className="text-2xl font-bold capitalize">{nombreMes(mesSeleccionado)}</h1>
            <p className="text-sm text-muted-foreground">Estado de Resultados</p>
          </div>
          <Button variant="outline" size="icon" onClick={() => cambiarMes(1)} className="print:hidden">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" onClick={compartirImagen}>
            <Share2 className="h-4 w-4 mr-2" />
            Imagen WhatsApp
          </Button>
          <Button variant="outline" onClick={imprimir}>
            <Printer className="h-4 w-4 mr-2" />
            PDF Contador
          </Button>
        </div>
      </div>

      {/* Tabla P&L */}
      <Card>
        <CardHeader>
          <CardTitle>Estado de Resultados</CardTitle>
          <p className="text-sm text-muted-foreground">Comparativa vs mes anterior</p>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-800 text-white">
                <th className="text-left py-3 px-3">Concepto</th>
                <th className="text-right py-3 px-3">{nombreMes(mesSeleccionado).split(" ")[0]}</th>
                <th className="text-right py-3 px-3">%</th>
                <th className="text-right py-3 px-3">Mes anterior</th>
                <th className="text-right py-3 px-3">Diferencia</th>
                <th className="text-right py-3 px-3">% Var.</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b font-medium bg-slate-50">
                <td className="py-3 px-3">Ventas</td>
                <td className="py-3 px-3 text-right">${Math.round(ingresos).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">100%</td>
                <td className="py-3 px-3 text-right">${Math.round(ingresosAnt).toLocaleString()}</td>
                <td className={`py-3 px-3 text-right ${ingresos - ingresosAnt >= 0 ? "text-green-600" : "text-red-600"}`}>
                  ${Math.round(ingresos - ingresosAnt).toLocaleString()}
                </td>
                <td className={`py-3 px-3 text-right ${variacion(ingresos, ingresosAnt) >= 0 ? "text-green-600" : "text-red-600"}`}>
                  {variacion(ingresos, ingresosAnt).toFixed(1)}%
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-3">(-) Costo de ventas</td>
                <td className="py-3 px-3 text-right text-red-600">-${Math.round(costoVentas).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">{pct(costoVentas, ingresos).toFixed(1)}%</td>
                <td className="py-3 px-3 text-right text-red-600">-${Math.round(costoAnt).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">${Math.round(costoVentas - costoAnt).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">{variacion(costoVentas, costoAnt).toFixed(1)}%</td>
              </tr>
              <tr className="border-b bg-blue-50 font-semibold">
                <td className="py-3 px-3">Utilidad Bruta</td>
                <td className={`py-3 px-3 text-right ${utilidadBruta >= 0 ? "text-green-700" : "text-orange-700"}`}>
                  ${Math.round(utilidadBruta).toLocaleString()}
                </td>
                <td className="py-3 px-3 text-right">{pct(utilidadBruta, ingresos).toFixed(1)}%</td>
                <td className="py-3 px-3 text-right">${Math.round(utilidadBrutaAnt).toLocaleString()}</td>
                <td className={`py-3 px-3 text-right ${utilidadBruta - utilidadBrutaAnt >= 0 ? "text-green-600" : "text-red-600"}`}>
                  ${Math.round(utilidadBruta - utilidadBrutaAnt).toLocaleString()}
                </td>
                <td className={`py-3 px-3 text-right ${variacion(utilidadBruta, utilidadBrutaAnt) >= 0 ? "text-green-600" : "text-red-600"}`}>
                  {variacion(utilidadBruta, utilidadBrutaAnt).toFixed(1)}%
                </td>
              </tr>

              <tr className="border-b bg-slate-100 font-medium">
                <td className="py-3 px-3" colSpan={6}>Gastos de operación</td>
              </tr>
              {gastosPorCategoria.map((g, i) => (
                <tr key={i} className="border-b">
                  <td className="py-2 px-3 pl-6 text-slate-600">{g.nombre}</td>
                  <td className="py-2 px-3 text-right text-red-600">-${Math.round(g.monto).toLocaleString()}</td>
                  <td className="py-2 px-3 text-right">{pct(g.monto, ingresos).toFixed(1)}%</td>
                  <td className="py-2 px-3 text-right">-</td>
                  <td className="py-2 px-3 text-right">-</td>
                  <td className="py-2 px-3 text-right">-</td>
                </tr>
              ))}
              <tr className="border-b bg-amber-50 font-medium">
                <td className="py-3 px-3">Total Gastos</td>
                <td className="py-3 px-3 text-right text-red-600 font-bold">-${Math.round(gastos).toLocaleString()}</td>
                <td className="py-3 px-3 text-right font-bold">{pct(gastos, ingresos).toFixed(1)}%</td>
                <td className="py-3 px-3 text-right text-red-600">-${Math.round(gastosAnt).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">${Math.round(gastos - gastosAnt).toLocaleString()}</td>
                <td className="py-3 px-3 text-right">{variacion(gastos, gastosAnt).toFixed(1)}%</td>
              </tr>

              {bonificacion > 0 && (
                <tr className="border-b bg-green-50">
                  <td className="py-3 px-3">(+) Bonificación Grupo Modelo</td>
                  <td className="py-3 px-3 text-right text-green-600">+${Math.round(bonificacion).toLocaleString()}</td>
                  <td className="py-3 px-3 text-right">{pct(bonificacion, ingresos).toFixed(1)}%</td>
                  <td className="py-3 px-3 text-right text-green-600">+${Math.round(bonificacionAnt).toLocaleString()}</td>
                  <td className="py-3 px-3 text-right">${Math.round(bonificacion - bonificacionAnt).toLocaleString()}</td>
                  <td className="py-3 px-3 text-right">{variacion(bonificacion, bonificacionAnt).toFixed(1)}%</td>
                </tr>
              )}

              <tr className="bg-slate-800 text-white font-bold">
                <td className="py-4 px-3">Utilidad Neta</td>
                <td className="py-4 px-3 text-right">${Math.round(utilidadNeta).toLocaleString()}</td>
                <td className="py-4 px-3 text-right">{pct(utilidadNeta, ingresos).toFixed(1)}%</td>
                <td className="py-4 px-3 text-right">${Math.round(utilidadNetaAnt).toLocaleString()}</td>
                <td className="py-4 px-3 text-right">${Math.round(utilidadNeta - utilidadNetaAnt).toLocaleString()}</td>
                <td className="py-4 px-3 text-right">{variacion(utilidadNeta, utilidadNetaAnt).toFixed(1)}%</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Flujo del resultado */}
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="text-base">Flujo del resultado</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            { label: "Ventas", valor: ingresos, color: "bg-blue-500", texto: "text-blue-700" },
            { label: "Costo de ventas", valor: costoVentas, color: "bg-red-400", texto: "text-red-600", negativo: true },
            { label: "Utilidad Bruta", valor: utilidadBruta, color: "bg-blue-400", texto: utilidadBruta >= 0 ? "text-blue-700" : "text-orange-600", subtotal: true },
            { label: "Gastos", valor: gastos, color: "bg-orange-400", texto: "text-orange-600", negativo: true },
            { label: "Utilidad Neta", valor: utilidadNeta, color: utilidadNeta >= 0 ? "bg-green-500" : "bg-red-500", texto: utilidadNeta >= 0 ? "text-green-700" : "text-red-600", final: true },
          ].map((item, i) => {
            const max = Math.max(ingresos, 1);
            const ancho = Math.min(Math.abs(item.valor) / max * 100, 100);
            return (
              <div key={i} className={`flex items-center gap-4 ${item.subtotal || item.final ? "pt-2 border-t" : ""}`}>
                <div className="w-32 text-sm font-medium shrink-0">{item.label}</div>
                <div className="flex-1 bg-slate-100 rounded-full h-7 relative overflow-hidden">
                  <div className={`h-full rounded-full ${item.color} transition-all`} style={{ width: `${Math.max(ancho, 2)}%` }} />
                </div>
                <div className={`w-28 text-right text-sm font-semibold ${item.texto}`}>
                  {item.negativo ? "-" : ""}${Math.round(Math.abs(item.valor)).toLocaleString()}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Recomendaciones */}
      <Card className="print:hidden">
        <CardHeader><CardTitle className="text-base">Recomendaciones</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {recomendaciones.map((r, i) => (
            <div key={i} className={`flex items-start gap-2 p-3 rounded-lg ${r.tipo === "alerta" ? "bg-orange-50" : "bg-green-50"}`}>
              {r.tipo === "alerta" ? <AlertCircle className="h-5 w-5 text-orange-500 shrink-0" /> : <CheckCircle className="h-5 w-5 text-green-500 shrink-0" />}
              <span className="text-sm">{r.texto}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Cartones vendidos: {cartones.toLocaleString()} | Margen por cartón: ${Math.round(cartones > 0 ? utilidadNeta / cartones : 0).toLocaleString()}
      </p>
    </div>
  );
}