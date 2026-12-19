import { describe, expect, it } from "vitest";

import type { Cliente } from "../dominio/tipos";
import {
  buscarRegistros,
  conteoPorPestana,
  filasDeRegistros,
  registrosDePestana,
} from "./agregados";
import type { RegistroDeFuente } from "./dominio/coincidencia";

const MOMENTO = "2026-12-01T10:00:00";

const CLIENTES: Cliente[] = [
  {
    id: "cli-1",
    nombre: "Distribuidora Ferretera del Noreste, S.A. de C.V.",
    rfc: "DFN150301AB1",
    tipoPersona: "MORAL",
    telefono: "8183451200",
    diasCredito: 30,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
  {
    id: "cli-2",
    nombre: "Gasolineras Express del Norte, S.A. de C.V.",
    rfc: "GEN150301AB1",
    tipoPersona: "MORAL",
    telefono: "8111112222",
    diasCredito: 30,
    activo: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

function registro(id: string, cambios: Partial<RegistroDeFuente>): RegistroDeFuente {
  return {
    id,
    fuente: "WHATSAPP",
    nombre: "Sin parecido",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...cambios,
  };
}

const REGISTROS = [
  registro("fue-1", { nombre: "Gasolineras Express Norte" }),
  registro("fue-2", {
    nombre: "Ferretera Noreste Monterrey",
    telefono: "+52 1 81 8345 1200",
  }),
  registro("fue-3", {
    fuente: "FACTURACION",
    nombre: "Distribuidora Ferretera",
    rfc: "DFN150301AB1",
  }),
  registro("fue-4", { nombre: "Talleres Guerrero" }),
  registro("fue-5", {
    nombre: "Gasolineras Express",
    telefono: "8111112222",
    decision: {
      tipo: "DISTINTO",
      decididoPor: "usr-009",
      decididoEn: "2026-12-03T10:00:00",
    },
  }),
  registro("fue-6", {
    nombre: "Ferre Noreste",
    decision: {
      tipo: "UNIDO",
      clienteId: "cli-1",
      decididoPor: "usr-009",
      decididoEn: "2026-12-05T10:00:00",
    },
  }),
];

describe("agregados de identidad", () => {
  const filas = filasDeRegistros(REGISTROS, CLIENTES);

  it("cada pestaña trae los registros de su situación y la cola pone primero los cruces fuertes", () => {
    expect(registrosDePestana(filas, "POR_REVISAR").map((f) => f.registro.id)).toEqual([
      "fue-2",
      "fue-1",
    ]);
    expect(registrosDePestana(filas, "VINCULADOS").map((f) => f.registro.id)).toEqual([
      "fue-3",
      "fue-6",
    ]);
    expect(
      registrosDePestana(filas, "SIN_COINCIDENCIA").map((f) => f.registro.id),
    ).toEqual(["fue-4"]);
    expect(registrosDePestana(filas, "HISTORIAL").map((f) => f.registro.id)).toEqual([
      "fue-6",
      "fue-5",
    ]);
  });

  it("el conteo por situación coincide", () => {
    expect(conteoPorPestana(filas)).toEqual({
      POR_REVISAR: 2,
      VINCULADOS: 2,
      SIN_COINCIDENCIA: 1,
      HISTORIAL: 2,
    });
  });

  it("la búsqueda por nombre o RFC recorta", () => {
    expect(buscarRegistros(filas, "talleres").map((f) => f.registro.id)).toEqual([
      "fue-4",
    ]);
    expect(buscarRegistros(filas, "dfn150301").map((f) => f.registro.id)).toEqual([
      "fue-3",
    ]);
    expect(buscarRegistros(filas, "")).toHaveLength(6);
  });
});
