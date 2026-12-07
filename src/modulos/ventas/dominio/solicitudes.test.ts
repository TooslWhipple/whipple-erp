import { describe, expect, it } from "vitest";

import { TASA_IVA } from "@/nucleo/dinero";

import {
  calcularLinea,
  estadoDeSolicitud,
  totalesDeCotizacionSolicitud,
  ultimaLineaDeModelo,
} from "./solicitudes";
import type {
  CotizacionSolicitud,
  LineaCotizacionSolicitud,
  SolicitudCotizacion,
} from "./tipos";

const HOY = "2026-12-07";

function linea(
  cambios: Partial<LineaCotizacionSolicitud> = {},
): LineaCotizacionSolicitud {
  return {
    numeroPartida: 1,
    cantidad: 4,
    marca: "SKF",
    modelo: "6205-2RS",
    proveedor: "Rodamientos del Bajío",
    tiempoEntrega: "2 semanas",
    costoUnitario: 100,
    impuestoImportacion: 10,
    impuestoProducto: 5,
    costoEnvio: 3,
    ...cambios,
  };
}

function cotizacion(cambios: Partial<CotizacionSolicitud> = {}): CotizacionSolicitud {
  return {
    id: "cs-0001",
    sucursalId: "suc-001",
    solicitudId: "sol-0001",
    fecha: "2026-11-10",
    moneda: "MXN",
    tipoCambio: 1,
    margen: 0.25,
    tasaIva: TASA_IVA,
    lineas: [linea()],
    creadoEn: "2026-11-10T10:00:00",
    actualizadoEn: "2026-11-10T10:00:00",
    ...cambios,
  };
}

function solicitud(cambios: Partial<SolicitudCotizacion> = {}): SolicitudCotizacion {
  return {
    id: "sol-0001",
    sucursalId: "suc-001",
    folio: "SOL-2026-0001",
    clienteId: "cli-0001",
    fecha: "2026-11-30",
    vigencia: "2026-12-10",
    partidas: [
      {
        numero: 1,
        descripcion: "Rodamiento",
        cantidad: 4,
        unidad: "PZA",
        urgente: false,
        fechaRequerida: "2026-12-20",
      },
    ],
    creadoEn: "2026-11-30T10:00:00",
    actualizadoEn: "2026-11-30T10:00:00",
    ...cambios,
  };
}

describe("calcularLinea", () => {
  it("aplica la fórmula de la decisión 13 en MXN", () => {
    const calculo = calcularLinea(linea(), "MXN", 1, 0.25, TASA_IVA);
    expect(calculo.costoPropio).toBe(115);
    expect(calculo.precioUnitario).toBe(153.33);
    expect(calculo.subtotal).toBe(613.32);
    expect(calculo.iva).toBe(98.13);
    expect(calculo.total).toBe(711.45);
  });

  it("la ganancia descuenta el envío, que no entra al precio", () => {
    const sinEnvio = calcularLinea(linea({ costoEnvio: 0 }), "MXN", 1, 0.25, TASA_IVA);
    const conEnvio = calcularLinea(linea(), "MXN", 1, 0.25, TASA_IVA);
    expect(conEnvio.precioUnitario).toBe(sinEnvio.precioUnitario);
    expect(sinEnvio.ganancia).toBe(153.32);
    expect(conEnvio.ganancia).toBe(141.32);
  });

  it("en USD convierte subtotal, IVA, total y ganancia con el tipo de cambio", () => {
    const calculo = calcularLinea(linea(), "USD", 20, 0.25, TASA_IVA);
    expect(calculo.precioUnitario).toBe(153.33);
    expect(calculo.subtotal).toBe(12_266.4);
    expect(calculo.iva).toBe(1_962.62);
    expect(calculo.total).toBe(14_229.02);
    expect(calculo.ganancia).toBe(2_826.4);
  });

  it("los totales suman las líneas en MXN", () => {
    const totales = totalesDeCotizacionSolicitud(
      cotizacion({ moneda: "USD", tipoCambio: 20, lineas: [linea(), linea()] }),
    );
    expect(totales.subtotal).toBe(24_532.8);
    expect(totales.ganancia).toBe(5_652.8);
  });
});

describe("estadoDeSolicitud", () => {
  it("una solicitud vencida sin cotización es perdida", () => {
    expect(estadoDeSolicitud(solicitud({ vigencia: "2026-12-06" }), false, HOY)).toBe(
      "PERDIDA",
    );
  });

  it("una cotizada es cotizada aunque haya vencido", () => {
    expect(estadoDeSolicitud(solicitud({ vigencia: "2026-12-06" }), true, HOY)).toBe(
      "COTIZADA",
    );
  });

  it("vigente con alguna partida urgente es urgente; si no, a tiempo", () => {
    const base = solicitud();
    expect(estadoDeSolicitud(base, false, HOY)).toBe("A_TIEMPO");
    expect(
      estadoDeSolicitud(
        solicitud({ partidas: [{ ...base.partidas[0], urgente: true }] }),
        false,
        HOY,
      ),
    ).toBe("URGENTE");
  });
});

describe("ultimaLineaDeModelo", () => {
  it("coincide sin distinguir mayúsculas ni espacios y toma la más reciente", () => {
    const vieja = cotizacion({
      id: "cs-1",
      fecha: "2026-10-01",
      lineas: [linea({ costoUnitario: 90 })],
    });
    const nueva = cotizacion({
      id: "cs-2",
      fecha: "2026-11-01",
      lineas: [linea({ costoUnitario: 120 })],
    });
    expect(ultimaLineaDeModelo([vieja, nueva], "  6205-2rs ")?.costoUnitario).toBe(120);
  });

  it("desempata por creadoEn descendente", () => {
    const primera = cotizacion({
      id: "cs-1",
      creadoEn: "2026-11-10T09:00:00",
      lineas: [linea({ marca: "A" })],
    });
    const segunda = cotizacion({
      id: "cs-2",
      creadoEn: "2026-11-10T11:00:00",
      lineas: [linea({ marca: "B" })],
    });
    expect(ultimaLineaDeModelo([segunda, primera], "6205-2RS")?.marca).toBe("B");
  });

  it("sin coincidencia o con modelo vacío no devuelve nada", () => {
    expect(ultimaLineaDeModelo([cotizacion()], "6206")).toBeUndefined();
    expect(ultimaLineaDeModelo([cotizacion()], "  ")).toBeUndefined();
  });
});
