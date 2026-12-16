import { describe, expect, it } from "vitest";

import {
  cicloDeRecompra,
  type AvisoWhatsapp,
  type ContactoDeCliente,
  type Cotizacion,
  type FacturaVenta,
  type Pedido,
} from "@/modulos/ventas";
import { sumarDias } from "@/nucleo/fechas";

import type { Cliente } from "../dominio/tipos";
import {
  actividadDelCliente,
  comprasDelCliente,
  contratosVigentes,
  enlaceDeCompra,
  filtrarFichas,
  textoDeRecompra,
  textoSinContacto,
} from "./agregados";
import type { FichaDeCliente } from "./dominio/ficha";

const HOY = "2026-12-07";
const MOMENTO = "2026-11-01T10:00:00";

function ficha(
  id: string,
  cambios: Partial<FichaDeCliente>,
  vendedorId = "usr-010",
): FichaDeCliente {
  const cliente: Cliente = {
    id,
    nombre: id,
    rfc: "GDE200101AB1",
    tipoPersona: "MORAL",
    diasCredito: 0,
    vendedorId,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
  return {
    cliente,
    clase: "A",
    montoHistorico: 100,
    compras: 2,
    ultimoContacto: null,
    diasSinContacto: null,
    recompra: null,
    situacion: "AL_DIA",
    motivos: [],
    tieneCrucesPorRevisar: false,
    identidadVerificada: true,
    ...cambios,
  };
}

const DOCUMENTO = {
  sucursalId: "suc-001",
  vendedorId: "usr-010",
  partidas: [],
  tasaIva: 0.16,
  subtotal: 100,
  descuento: 0,
  iva: 16,
  total: 116,
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

function factura(id: string, clienteId: string, fecha: string): FacturaVenta {
  return {
    ...DOCUMENTO,
    id,
    folio: `A-${id}`,
    fecha,
    serie: "A",
    clienteId,
    moneda: "MXN",
    uuid: "x",
    estado: "VIGENTE",
  };
}

function pedido(id: string, clienteId: string, fecha: string): Pedido {
  return { ...DOCUMENTO, id, folio: `PED-${id}`, fecha, clienteId, estado: "ABIERTO" };
}

function cotizacion(id: string, clienteId: string, fecha: string): Cotizacion {
  return {
    ...DOCUMENTO,
    id,
    folio: `COT-${id}`,
    fecha,
    clienteId,
    vigencia: "2026-12-20",
    estado: "ENVIADA",
  };
}

function contacto(id: string, clienteId: string, fecha: string): ContactoDeCliente {
  return {
    id,
    clienteId,
    fecha,
    tipo: "VISITA",
    nota: "Visita",
    vendedorId: "usr-010",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

function aviso(id: string, cambios: Partial<AvisoWhatsapp>): AvisoWhatsapp {
  return {
    id,
    sucursalId: "suc-001",
    evento: "SEGUIMIENTO",
    estado: "ENVIADO",
    origen: { tipo: "CLIENTE", id: "cli-1" },
    clienteId: "cli-1",
    destinatario: "Cliente",
    cuerpo: "Hola",
    vendedorId: "usr-010",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

describe("lista de Cliente 360", () => {
  const fichas = [
    ficha("cli-1", { situacion: "EN_RIESGO" }),
    ficha("cli-2", { tieneCrucesPorRevisar: true }, "usr-011"),
    ficha("cli-3", {}, "usr-011"),
  ];

  it("filtra por situación, por cruces y por vendedor", () => {
    expect(filtrarFichas(fichas, "EN_RIESGO", "todos").map((f) => f.cliente.id)).toEqual([
      "cli-1",
    ]);
    expect(filtrarFichas(fichas, "IDENTIDAD", "todos").map((f) => f.cliente.id)).toEqual([
      "cli-2",
    ]);
    expect(filtrarFichas(fichas, "TODOS", "usr-011").map((f) => f.cliente.id)).toEqual([
      "cli-2",
      "cli-3",
    ]);
    expect(filtrarFichas(fichas, "EN_RIESGO", "usr-011")).toEqual([]);
  });

  it("el texto de recompra de un ciclo de 75 días con 12 restantes es «En 12 d · ciclo 75 d»", () => {
    const ciclo = cicloDeRecompra(
      [sumarDias(HOY, -213), sumarDias(HOY, -143), sumarDias(HOY, -63)],
      HOY,
    );
    expect(textoDeRecompra(ciclo)).toBe("En 12 d · ciclo 75 d");
  });

  it("uno atrasado dice cuántos días pasó de su ciclo", () => {
    const ciclo = cicloDeRecompra(
      [sumarDias(HOY, -250), sumarDias(HOY, -180), sumarDias(HOY, -100)],
      HOY,
    );
    expect(textoDeRecompra(ciclo)).toBe("Pasó hace 25 d · ciclo 75 d");
    expect(textoDeRecompra(null)).toMatch(/Sin ciclo/);
  });
});

describe("resumen de la ficha", () => {
  it("el de sin contacto es «19 d de 30 permitidos»", () => {
    expect(textoSinContacto(19)).toBe("19 d de 30 permitidos");
    expect(textoSinContacto(null)).toBe("Sin contacto registrado");
  });

  it("los contratos vigentes suman cantidad y renta e ignoran los terminados", () => {
    expect(
      contratosVigentes(
        [
          { clienteId: "cli-1", estado: "VIGENTE", rentaMensual: 10_000 },
          { clienteId: "cli-1", estado: "VIGENTE", rentaMensual: 5_500 },
          { clienteId: "cli-1", estado: "TERMINADO", rentaMensual: 8_000 },
          { clienteId: "cli-2", estado: "VIGENTE", rentaMensual: 9_000 },
        ],
        "cli-1",
      ),
    ).toEqual({ cantidad: 2, rentaMensual: 15_500 });
  });
});

describe("compras y actividad de la ficha", () => {
  it("las compras del cliente excluyen documentos de otros clientes", () => {
    const compras = comprasDelCliente(
      {
        facturas: [
          factura("f1", "cli-1", "2026-11-10"),
          factura("f2", "cli-2", "2026-11-11"),
        ],
        pedidos: [
          pedido("p1", "cli-1", "2026-11-05"),
          pedido("p2", "cli-2", "2026-11-06"),
        ],
        cotizaciones: [cotizacion("c1", "cli-1", "2026-11-01")],
      },
      "cli-1",
      HOY,
    );
    expect(compras.map((c) => c.id)).toEqual(["f1", "p1", "c1"]);
  });

  it("un documento solo enlaza con Ventas y CRM, el permiso y su sucursal", () => {
    const [compra] = comprasDelCliente(
      { facturas: [factura("f1", "cli-1", "2026-11-10")], pedidos: [], cotizaciones: [] },
      "cli-1",
      HOY,
    );
    const todo = () => true;
    expect(enlaceDeCompra(compra, true, "suc-001", todo)).toBe("/ventas/facturas/f1");
    expect(enlaceDeCompra(compra, true, null, todo)).toBe("/ventas/facturas/f1");
    expect(enlaceDeCompra(compra, true, "suc-002", todo)).toBeUndefined();
    expect(enlaceDeCompra(compra, false, "suc-001", todo)).toBeUndefined();
    expect(enlaceDeCompra(compra, true, "suc-001", () => false)).toBeUndefined();
  });

  it("la actividad mezcla contactos, avisos enviados y facturas, de lo más reciente a lo más antiguo", () => {
    const eventos = actividadDelCliente(
      {
        contactos: [
          contacto("con-1", "cli-1", "2026-11-20"),
          contacto("con-2", "cli-2", "2026-12-01"),
        ],
        avisos: [
          aviso("avi-1", { enviadoEn: "2026-11-25T09:00:00" }),
          aviso("avi-2", { estado: "BORRADOR" }),
        ],
        facturas: [factura("f1", "cli-1", "2026-11-10")],
        pedidos: [pedido("p1", "cli-1", "2026-12-02")],
      },
      "cli-1",
    );
    expect(eventos.map((e) => [e.id, e.fecha])).toEqual([
      ["p1", "2026-12-02"],
      ["avi-1", "2026-11-25"],
      ["con-1", "2026-11-20"],
      ["f1", "2026-11-10"],
    ]);
    expect(eventos[1].titulo).toBe("WhatsApp enviado");
  });
});
