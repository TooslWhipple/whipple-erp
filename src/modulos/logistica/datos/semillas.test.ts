import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { exigirCreditoDeVenta, resumenDeCreditoDeCliente } from "@/modulos/finanzas";
import { semillaPedidos } from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import {
  inicioDeMes,
  mesDe,
  sumarDias,
  sumarDiasHabiles,
  sumarMeses,
} from "@/nucleo/fechas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { desfaseDeRuta, estadoDeUnidad, rutaEnRiesgo } from "../dominio/monitor";
import { OPERADOR_DEMO_ID } from "./demo";
import { semillaParametrosDeTraslado, semillaRutas, semillaUnidades } from "./semillas";
import { llegadasPlaneadasDe as llegadas } from "./ubicacion";

const HOY = "2026-12-16";

describe("semillas de logística", () => {
  const rutas = semillaRutas(HOY);
  const deHoy = rutas.filter((r) => r.fecha === HOY);
  const repartoDeHoy = deHoy.filter((r) => r.tipo === "REPARTO");

  it("son deterministas", () => {
    expect(semillaRutas(HOY)).toEqual(rutas);
    expect(semillaUnidades(HOY)).toEqual(semillaUnidades(HOY));
  });

  it("ninguna parada repite pedido, ni cliente en las rutas de visitas", () => {
    for (const ruta of rutas) {
      const pedidos = ruta.paradas.flatMap((p) => (p.pedidoId ? [p.pedidoId] : []));
      expect(new Set(pedidos).size).toBe(pedidos.length);
      if (ruta.tipo === "VISITAS") {
        const clientes = ruta.paradas.map((p) => p.clienteId);
        expect(new Set(clientes).size).toBe(clientes.length);
      }
      expect(ruta.paradas.map((p) => p.orden)).toEqual(ruta.paradas.map((_, i) => i + 1));
    }
  });

  it("ninguna visita es de un cliente inactivo", () => {
    const inactivos = new Set(
      semillaClientes(HOY)
        .filter((c) => !c.activo)
        .map((c) => c.id),
    );
    const visitados = rutas
      .filter((r) => r.tipo === "VISITAS")
      .flatMap((r) => r.paradas.map((p) => p.clienteId));
    expect(visitados.some((id) => inactivos.has(id))).toBe(false);
  });

  it("ninguna unidad ni vendedor tiene dos rutas el mismo día", () => {
    const claves = rutas.flatMap((r) => [
      ...(r.unidadId ? [`u:${r.unidadId}:${r.fecha}`] : []),
      ...(r.operadorId ? [`o:${r.operadorId}:${r.fecha}`] : []),
    ]);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it("deja una ruta en riesgo, una cargando, una entregando y una regresando", () => {
    const estados = repartoDeHoy.map((r) => estadoDeUnidad(r, llegadas(r)).clave);
    expect(estados).toEqual(
      expect.arrayContaining(["CARGANDO", "ENTREGANDO", "REGRESANDO", "EN_RUTA"]),
    );
    const enRiesgo = repartoDeHoy.filter((r) => rutaEnRiesgo(r, llegadas(r)));
    expect(enRiesgo.map((r) => r.nombre)).toEqual(["Reparto U-03"]);
    expect(enRiesgo[0].operadorId).toBe(OPERADOR_DEMO_ID);
    expect(repartoDeHoy.find((r) => r.estado === "PROGRAMADA")?.salida).toBe("12:10");
  });

  it("la ruta sin señal es de usr-009 y las de visitas de hoy tienen su avance", () => {
    const visitas = deHoy.filter((r) => r.tipo === "VISITAS");
    expect(visitas.filter((r) => r.sinSenal).map((r) => r.operadorId)).toEqual([
      "usr-009",
    ]);
    const hechas = (id: string) =>
      visitas
        .find((r) => r.operadorId === id)
        ?.paradas.filter((p) => p.estado === "VISITADA").length;
    expect([hechas("usr-010"), hechas("usr-011"), hechas("usr-009")]).toEqual([7, 5, 2]);
  });

  it("siembra historia del mes en curso y del mes anterior, completada y en días hábiles anteriores", () => {
    const historia = rutas.filter((r) => r.fecha < HOY);
    const meses = new Set(historia.map((r) => mesDe(r.fecha)));
    expect([...meses].sort()).toEqual(["2026-11", "2026-12"]);
    expect(historia.every((r) => r.estado === "COMPLETADA")).toBe(true);
    const esHabil = (fecha: FechaISO) =>
      sumarDiasHabiles(sumarDias(fecha, -1), 1) === fecha;
    expect(historia.every((r) => esHabil(r.fecha))).toBe(true);
    expect(rutas.every((r) => r.fecha >= inicioDeMes(sumarMeses(HOY, -1)))).toBe(true);
  });

  it("los tres vendedores tienen historia y cada ruta de visitas va en la sucursal de su vendedor", () => {
    const sucursales = new Map(semillaUsuarios(HOY).map((u) => [u.id, u.sucursalId]));
    const visitas = rutas.filter((r) => r.tipo === "VISITAS");
    expect(
      visitas.filter((r) => r.sucursalId !== sucursales.get(r.operadorId ?? "")),
    ).toEqual([]);
    const conHistoria = new Set(
      visitas.filter((r) => r.fecha < HOY).map((r) => `${r.operadorId}:${r.sucursalId}`),
    );
    expect([...conHistoria].sort()).toEqual([
      "usr-010:suc-001",
      "usr-011:suc-001",
      "usr-012:suc-002",
    ]);
  });

  it("cada colección tiene 300 filas o menos y folios únicos", () => {
    expect(rutas.length).toBeLessThanOrEqual(300);
    expect(semillaUnidades(HOY)).toHaveLength(6);
    expect(semillaParametrosDeTraslado(HOY)).toHaveLength(1);
    expect(new Set(rutas.map((r) => r.folio)).size).toBe(rutas.length);
    expect(rutas.every((r) => /^RUT-2026-\d{4}$/.test(r.folio))).toBe(true);
  });
});

/*
 * La tanda 1 del paso 16 del sub-plan 11b, en cada fecha de siembra: U-03 de
 * `usr-017` llega con su primera parada entregada (pedido facturado) y dos
 * por hacer; la segunda es de un cliente que cabe en su línea de crédito, así
 * que al entregarla se factura, y la tercera queda para «No entregado».
 */
const FECHAS_DE_SIEMBRA: readonly FechaISO[] = [
  "2026-12-02",
  HOY,
  "2026-12-17",
  "2026-12-30",
  "2027-01-03",
];

for (const fecha of FECHAS_DE_SIEMBRA) {
  describe(`semillas de reparto sembradas el ${fecha}`, () => {
    const reparto = semillaRutas(fecha).filter(
      (r) => r.fecha === fecha && r.tipo === "REPARTO",
    );
    const pedidos = new Map(semillaPedidos(fecha).map((p) => [p.id, p]));
    const estadoDelPedido = (id: string | undefined) =>
      id === undefined ? undefined : pedidos.get(id)?.estado;
    const u03 = reparto.find((r) => r.nombre === "Reparto U-03");

    it("U-03 trae una parada entregada y dos por hacer, con el riesgo de siempre", () => {
      expect(u03?.operadorId).toBe(OPERADOR_DEMO_ID);
      expect(u03?.paradas.map((p) => p.estado)).toEqual([
        "ENTREGADA",
        "PENDIENTE",
        "PENDIENTE",
      ]);
      expect(u03?.paradas.map((p) => estadoDelPedido(p.pedidoId))).toEqual([
        "FACTURADO",
        "ABIERTO",
        "ABIERTO",
      ]);
      const enRiesgo = reparto.filter((r) => rutaEnRiesgo(r, llegadas(r)));
      expect(enRiesgo.map((r) => r.nombre)).toEqual(["Reparto U-03"]);
      expect(u03 && desfaseDeRuta(u03, llegadas(u03))).toBe(25);
      expect(reparto.find((r) => r.nombre === "Reparto U-05")).toMatchObject({
        estado: "PROGRAMADA",
        salida: "12:10",
      });
    });

    it("toda parada sembrada como entregada lleva su pedido facturado", () => {
      const entregadas = reparto.flatMap((r) =>
        r.paradas.filter((p) => p.estado === "ENTREGADA"),
      );
      expect(entregadas.length).toBeGreaterThan(0);
      expect(entregadas.every((p) => estadoDelPedido(p.pedidoId) === "FACTURADO")).toBe(
        true,
      );
    });

    it("el cliente de la segunda parada de U-03 cabe en su línea de crédito", async () => {
      prepararDatosDePrueba({ hoy: fecha, ahora: `${fecha}T10:00:00-06:00` });
      expect(storeConfiguracion.getState().solucionesActivas).toContain(
        "credito-y-estado-de-cuenta",
      );
      const segunda = u03?.paradas[1];
      const pedido = segunda?.pedidoId ? pedidos.get(segunda.pedidoId) : undefined;
      if (!segunda || !pedido) throw new Error("La semilla no dejó la parada 2 de U-03.");
      const resumen = await resumenDeCreditoDeCliente(segunda.clienteId);
      expect(resumen.linea?.estado).toBe("ACTIVA");
      expect(resumen.disponible ?? 0).toBeGreaterThanOrEqual(pedido.total);
      await expect(
        exigirCreditoDeVenta({ clienteId: segunda.clienteId, total: pedido.total }),
      ).resolves.toBeUndefined();
    });
  });
}
