import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import { semillaCotizacionesSolicitud, semillaSolicitudes } from "../datos/semillas";
import type { CotizacionSolicitud, SolicitudCotizacion } from "../dominio/tipos";
import {
  conteoSolicitudes,
  estadosDeSolicitudes,
  filtrarSolicitudes,
  historialDeCotizaciones,
  lineasDelHistorial,
  solicitudesPerdidas,
  totalesDelHistorial,
} from "./agregados";

const HOY = "2026-12-07";

describe("pills de solicitudes con la semilla", () => {
  const solicitudes = semillaSolicitudes(HOY);
  const cotizaciones = semillaCotizacionesSolicitud(HOY);
  const estados = estadosDeSolicitudes(solicitudes, cotizaciones, HOY);
  const conteo = conteoSolicitudes(estados);

  it("vencidas, urgentes y a tiempo no se traslapan y suman las abiertas", () => {
    const vencidas = filtrarSolicitudes(solicitudes, estados, "VENCIDAS");
    const urgentes = filtrarSolicitudes(solicitudes, estados, "URGENTES");
    const aTiempo = filtrarSolicitudes(solicitudes, estados, "A_TIEMPO");
    const ids = [...vencidas, ...urgentes, ...aTiempo].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(conteo.abiertas);
    const cotizadas = new Set(cotizaciones.map((c) => c.solicitudId));
    expect(ids.some((id) => cotizadas.has(id))).toBe(false);
  });

  it("hay 10 abiertas y Todas incluye las cotizadas: 20", () => {
    expect(conteo.abiertas).toBe(10);
    expect(conteo).toMatchObject({
      VENCIDAS: 4,
      URGENTES: 3,
      A_TIEMPO: 3,
      cotizadas: 10,
    });
    expect(filtrarSolicitudes(solicitudes, estados, "TODAS")).toHaveLength(20);
    expect(conteo.TODAS).toBe(20);
  });

  it("una solicitud cotizada no aparece en perdidas, aunque haya vencido", () => {
    const cotizadaVencida = solicitudes.find(
      (s) => s.vigencia < HOY && cotizaciones.some((c) => c.solicitudId === s.id),
    );
    expect(cotizadaVencida).toBeDefined();
    const perdidas = solicitudesPerdidas(solicitudes, estados);
    expect(perdidas).toHaveLength(4);
    expect(perdidas.some((s) => s.id === cotizadaVencida?.id)).toBe(false);
  });
});

describe("historial", () => {
  const solicitud: SolicitudCotizacion = {
    id: "sol-1",
    sucursalId: "suc-001",
    folio: "SOL-2026-0001",
    clienteId: "cli-0001",
    fecha: "2026-11-01",
    vigencia: "2026-11-10",
    partidas: [],
    creadoEn: "2026-11-01T10:00:00",
    actualizadoEn: "2026-11-01T10:00:00",
  };
  const linea = {
    numeroPartida: 1,
    cantidad: 4,
    marca: "SKF",
    modelo: "6205-2RS",
    proveedor: "Rodamientos",
    tiempoEntrega: "1 semana",
    costoUnitario: 100,
    impuestoImportacion: 10,
    impuestoProducto: 5,
    costoEnvio: 3,
  };
  const cotizacion: CotizacionSolicitud = {
    id: "cs-1",
    sucursalId: "suc-001",
    solicitudId: "sol-1",
    fecha: "2026-11-02",
    moneda: "USD",
    tipoCambio: 20,
    margen: 0.25,
    tasaIva: TASA_IVA,
    lineas: [linea, { ...linea, numeroPartida: 2 }],
    creadoEn: "2026-11-02T10:00:00",
    actualizadoEn: "2026-11-02T10:00:00",
  };

  it("suma venta y ganancia por cotización, en MXN", () => {
    const filas = historialDeCotizaciones([cotizacion], [solicitud]);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      folio: "SOL-2026-0001",
      lineas: 2,
      venta: 24_532.8,
      ganancia: 5_652.8,
    });
    expect(totalesDelHistorial(filas)).toEqual({ venta: 24_532.8, ganancia: 5_652.8 });
  });

  it("el detalle por línea lleva el precio en la moneda original y los importes en MXN", () => {
    const lineas = lineasDelHistorial([cotizacion], [solicitud]);
    expect(lineas).toHaveLength(2);
    expect(lineas[0]).toMatchObject({
      precioUnitario: 153.33,
      subtotal: 12_266.4,
      ganancia: 2_826.4,
    });
  });
});
