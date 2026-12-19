import { describe, expect, it } from "vitest";

import type { CruceDeIdentidad } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";

import {
  armarAgenda,
  resumenDeAgenda,
  type ActividadDeAgenda,
  type ClienteDeAgenda,
  type EntradaDeAgenda,
} from "./agenda";
import { cicloDeRecompra } from "./recompra";
import type { Cotizacion, Pedido, Prospecto } from "./tipos";

const HOY = "2026-12-07";

const DOCUMENTO = {
  sucursalId: "suc-001",
  vendedorId: "usr-010",
  partidas: [],
  tasaIva: 0.16,
  subtotal: 1000,
  descuento: 0,
  iva: 160,
  total: 1160,
  creadoEn: "2026-11-01T10:00:00",
  actualizadoEn: "2026-11-01T10:00:00",
};

function pedido(id: string, entregaEn: number): Pedido {
  return {
    ...DOCUMENTO,
    id,
    folio: `PED-${id}`,
    fecha: "2026-11-01",
    clienteId: "cli-0001",
    fechaEntrega: sumarDias(HOY, entregaEn),
    estado: "ABIERTO",
  };
}

function cotizacion(id: string, vence: number): Cotizacion {
  return {
    ...DOCUMENTO,
    id,
    folio: `COT-${id}`,
    fecha: "2026-11-20",
    clienteId: "cli-0001",
    vigencia: sumarDias(HOY, vence),
    estado: "ENVIADA",
  };
}

function cliente(id: string, cambios: Partial<ClienteDeAgenda> = {}): ClienteDeAgenda {
  return {
    id,
    nombre: `Cliente ${id}`,
    compras: 2,
    ciclo: null,
    diasSinContacto: 5,
    ...cambios,
  };
}

function prospecto(id: string, ultimoContacto: number): Prospecto {
  return {
    id,
    sucursalId: "suc-001",
    empresa: `Prospecto ${id}`,
    contacto: "Laura Díaz",
    origen: "REFERIDO",
    etapa: "CONTACTADO",
    valorEstimado: 50_000,
    vendedorId: "usr-010",
    actividad: [
      { fecha: sumarDias(HOY, -ultimoContacto), tipo: "LLAMADA", nota: "Llamada" },
    ],
    creadoEn: "2026-09-01T10:00:00",
    actualizadoEn: "2026-09-01T10:00:00",
  };
}

function cruce(id: string, puntaje: number): CruceDeIdentidad {
  return {
    registro: {
      id,
      fuente: "WHATSAPP",
      nombre: "Ferretera Noreste",
      creadoEn: "2026-12-01T10:00:00",
      actualizadoEn: "2026-12-01T10:00:00",
    },
    candidatos: [{ clienteId: "cli-0001", puntaje, motivos: ["Teléfono igual"] }],
    puntaje,
    fuerte: puntaje >= 80,
  };
}

function entrada(cambios: Partial<EntradaDeAgenda> = {}): EntradaDeAgenda {
  return {
    pedidos: [],
    cotizaciones: [],
    prospectos: [],
    clientes: [],
    cruces: [],
    nombres: new Map([["cli-0001", "Constructora del Norte"]]),
    ...cambios,
  };
}

function porClave(actividades: readonly ActividadDeAgenda[], clave: string) {
  return actividades.find((a) => a.clave === clave);
}

describe("armarAgenda", () => {
  it("entregas: hoy y atrasadas son ALTA; muy atrasadas o lejanas no salen", () => {
    const agenda = armarAgenda(
      entrada({
        pedidos: [
          pedido("ped-1", 0),
          pedido("ped-2", -5),
          pedido("ped-3", -40),
          pedido("ped-4", 4),
          pedido("ped-5", 1),
        ],
      }),
      HOY,
    );
    expect(porClave(agenda, "ENTREGA:ped-1")).toMatchObject({
      prioridad: "ALTA",
      porQue: expect.stringContaining("Compromiso de entrega hoy"),
    });
    expect(porClave(agenda, "ENTREGA:ped-2")).toMatchObject({
      prioridad: "ALTA",
      porQue: expect.stringContaining("Entrega atrasada 5 días"),
    });
    expect(porClave(agenda, "ENTREGA:ped-3")).toBeUndefined();
    expect(porClave(agenda, "ENTREGA:ped-4")).toBeUndefined();
    expect(porClave(agenda, "ENTREGA:ped-5")?.prioridad).toBe("MEDIA");
  });

  it("cotizaciones: vence mañana ALTA y en 4 días MEDIA", () => {
    const agenda = armarAgenda(
      entrada({
        cotizaciones: [
          cotizacion("cot-1", 1),
          cotizacion("cot-2", 4),
          cotizacion("cot-3", 9),
        ],
      }),
      HOY,
    );
    expect(porClave(agenda, "COTIZACION:cot-1")?.prioridad).toBe("ALTA");
    expect(porClave(agenda, "COTIZACION:cot-2")?.prioridad).toBe("MEDIA");
    expect(porClave(agenda, "COTIZACION:cot-3")).toBeUndefined();
  });

  it("seguimiento de clientes: sin contacto registrado y 35 días son ALTA; 20 días MEDIA", () => {
    const agenda = armarAgenda(
      entrada({
        clientes: [
          cliente("cli-1", { diasSinContacto: null }),
          cliente("cli-2", { diasSinContacto: 35 }),
          cliente("cli-3", { diasSinContacto: 20 }),
          cliente("cli-4", { diasSinContacto: 5 }),
          cliente("cli-5", { diasSinContacto: null, compras: 0 }),
        ],
      }),
      HOY,
    );
    expect(porClave(agenda, "SEGUIMIENTO:cli-1")).toMatchObject({
      prioridad: "ALTA",
      porQue: expect.stringContaining("Sin contacto registrado"),
    });
    expect(porClave(agenda, "SEGUIMIENTO:cli-2")?.prioridad).toBe("ALTA");
    expect(porClave(agenda, "SEGUIMIENTO:cli-3")?.prioridad).toBe("MEDIA");
    expect(porClave(agenda, "SEGUIMIENTO:cli-4")).toBeUndefined();
    expect(porClave(agenda, "SEGUIMIENTO:cli-5")).toBeUndefined();
  });

  it("recompra: en ventana MEDIA y atrasada ALTA; prospectos fríos MEDIA y tibios BAJA", () => {
    const enVentana = cicloDeRecompra(
      [sumarDias(HOY, -213), sumarDias(HOY, -143), sumarDias(HOY, -63)],
      HOY,
    );
    const atrasada = cicloDeRecompra(
      [sumarDias(HOY, -250), sumarDias(HOY, -180), sumarDias(HOY, -100)],
      HOY,
    );
    const agenda = armarAgenda(
      entrada({
        clientes: [
          cliente("cli-1", { ciclo: enVentana }),
          cliente("cli-2", { ciclo: atrasada }),
        ],
        prospectos: [
          prospecto("pros-1", 40),
          prospecto("pros-2", 20),
          prospecto("pros-3", 3),
        ],
      }),
      HOY,
    );
    expect(porClave(agenda, "RECOMPRA:cli-1")?.prioridad).toBe("MEDIA");
    expect(porClave(agenda, "RECOMPRA:cli-2")?.prioridad).toBe("ALTA");
    expect(porClave(agenda, "SEGUIMIENTO:pros-1")?.prioridad).toBe("MEDIA");
    expect(porClave(agenda, "SEGUIMIENTO:pros-2")?.prioridad).toBe("BAJA");
    expect(porClave(agenda, "SEGUIMIENTO:pros-3")).toBeUndefined();
  });

  it("un cruce con 90 puntos sale ALTA y uno con 60 MEDIA", () => {
    const agenda = armarAgenda(
      entrada({ cruces: [cruce("fue-1", 90), cruce("fue-2", 60)] }),
      HOY,
    );
    expect(porClave(agenda, "IDENTIDAD:fue-1")?.prioridad).toBe("ALTA");
    expect(porClave(agenda, "IDENTIDAD:fue-2")?.prioridad).toBe("MEDIA");
  });

  it("cada categoría trae su ruta, permiso y solución", () => {
    const agenda = armarAgenda(
      entrada({
        pedidos: [pedido("ped-1", 0)],
        cotizaciones: [cotizacion("cot-1", 1)],
        clientes: [
          cliente("cli-0001", {
            diasSinContacto: null,
            ciclo: cicloDeRecompra([sumarDias(HOY, -130), sumarDias(HOY, -70)], HOY),
          }),
        ],
        prospectos: [prospecto("pros-1", 40)],
        cruces: [cruce("fue-1", 90)],
      }),
      HOY,
    );
    const enlace = (clave: string) => {
      const actividad = porClave(agenda, clave);
      return actividad && [actividad.ruta, actividad.permiso, actividad.solucion];
    };
    expect(enlace("ENTREGA:ped-1")).toEqual([
      "/ventas/pedidos",
      "ventas.pedidos.ver",
      "ventas-y-crm",
    ]);
    expect(enlace("COTIZACION:cot-1")).toEqual([
      "/ventas/cotizaciones/cot-1",
      "ventas.cotizaciones.ver",
      "ventas-y-crm",
    ]);
    expect(enlace("SEGUIMIENTO:pros-1")).toEqual([
      "/ventas/prospectos",
      "ventas.prospectos.ver",
      "ventas-y-crm",
    ]);
    expect(enlace("RECOMPRA:cli-0001")).toEqual([
      "/catalogos/cliente-360/cli-0001",
      "catalogos.cliente-360.ver",
      "cliente-360",
    ]);
    expect(enlace("SEGUIMIENTO:cli-0001")).toEqual([
      "/catalogos/cliente-360/cli-0001",
      "catalogos.cliente-360.ver",
      "cliente-360",
    ]);
    expect(enlace("IDENTIDAD:fue-1")).toEqual([
      "/catalogos/identidad",
      "catalogos.identidad.ver",
      "identidad-unica-de-cliente",
    ]);
  });

  it("ordena por prioridad, con las ALTA primero", () => {
    const agenda = armarAgenda(
      entrada({
        pedidos: [pedido("ped-5", 1), pedido("ped-1", 0)],
        prospectos: [prospecto("pros-2", 20)],
        cruces: [cruce("fue-1", 90)],
      }),
      HOY,
    );
    expect(agenda.map((a) => a.prioridad)).toEqual(["ALTA", "ALTA", "MEDIA", "BAJA"]);
  });
});

describe("resumenDeAgenda", () => {
  it("con 1 hecha de 4 da 25% y 3 pendientes", () => {
    const agenda = armarAgenda(
      entrada({
        pedidos: [pedido("ped-1", 0), pedido("ped-2", -2), pedido("ped-5", 1)],
        prospectos: [prospecto("pros-2", 20)],
      }),
      HOY,
    );
    expect(agenda).toHaveLength(4);
    expect(resumenDeAgenda(agenda, new Set(["ENTREGA:ped-1"]))).toEqual({
      pendientes: 3,
      prioridadAlta: 1,
      hechas: 1,
      porcentajeHechas: 25,
    });
  });

  it("sin actividades el porcentaje es 0", () => {
    expect(resumenDeAgenda([], new Set())).toEqual({
      pendientes: 0,
      prioridadAlta: 0,
      hechas: 0,
      porcentajeHechas: 0,
    });
  });
});
