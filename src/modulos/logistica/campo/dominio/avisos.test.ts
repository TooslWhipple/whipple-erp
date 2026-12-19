import { describe, expect, it } from "vitest";

import type { MensajeEnviado } from "@/nucleo/mensajeria";

import {
  armarAviso,
  estadoDeAviso,
  idDeOrigenDeAviso,
  ultimoAviso,
  urlDeSeguimiento,
} from "./avisos";

function mensaje(
  id: string,
  origenId: string,
  estado: MensajeEnviado["estado"],
  enviadoEn: string,
): Pick<MensajeEnviado, "id" | "origen" | "estado" | "enviadoEn"> {
  return {
    id,
    origen: { modulo: "logistica", id: origenId, etiqueta: "Entrega" },
    estado,
    enviadoEn,
  };
}

describe("armarAviso", () => {
  it("el aviso de salida lleva la unidad, la hora y la liga", () => {
    const liga = urlDeSeguimiento("rut-1", "p-2");
    const { texto, faltantes } = armarAviso("SALIO", {
      cliente: "Aceros del Norte",
      pedido: "PED-2026-0001",
      unidad: "U-03",
      eta: "11:40",
      liga,
    });
    expect(faltantes).toEqual([]);
    expect(texto).toContain("U-03");
    expect(texto).toContain("11:40");
    expect(texto).toContain("/logistica/seguimiento?ruta=rut-1&parada=p-2");
  });

  it("el de entregado con factura lleva su folio y sin factura dice que llegará por separado", () => {
    const con = armarAviso("ENTREGADO", {
      cliente: "Aceros del Norte",
      pedido: "PED-2026-0001",
      factura: "A-2026-0100",
      liga: "/finanzas/credito?cliente=cli-0001",
    });
    expect(con.texto).toContain("A-2026-0100");
    const sin = armarAviso("ENTREGADO", {
      cliente: "Aceros del Norte",
      pedido: "PED-2026-0001",
    });
    expect(sin.texto).toContain("llegará por separado");
    expect(sin.faltantes).toEqual([]);
  });

  it("un dato faltante se reporta en faltantes", () => {
    const { faltantes } = armarAviso("SALIO", {
      cliente: "Aceros del Norte",
      pedido: "PED-2026-0001",
      unidad: "U-03",
      liga: "/x",
    });
    expect(faltantes).toEqual(["eta"]);
  });
});

describe("estadoDeAviso", () => {
  const origen = idDeOrigenDeAviso("rut-1", "p-1", "SALIO");

  it("liga el origen con la ruta, la parada y el momento", () => {
    expect(origen).toBe("rut-1:p-1:SALIO");
  });

  it("es FALLIDO si el último mensaje de ese momento falló", () => {
    const mensajes = [
      mensaje("msj-1", origen, "ENVIADO", "2026-12-07T09:00:00"),
      mensaje("msj-2", origen, "FALLIDO", "2026-12-07T09:10:00"),
      mensaje(
        "msj-3",
        idDeOrigenDeAviso("rut-1", "p-1", "SURTIENDO"),
        "ENVIADO",
        "2026-12-07T09:20:00",
      ),
    ];
    expect(estadoDeAviso(mensajes, "rut-1", "p-1", "SALIO")).toBe("FALLIDO");
    expect(ultimoAviso(mensajes, "rut-1", "p-1", "SALIO")?.id).toBe("msj-2");
    expect(estadoDeAviso(mensajes, "rut-1", "p-1", "SURTIENDO")).toBe("ENVIADO");
  });

  it("es PENDIENTE si no hay ninguno", () => {
    expect(estadoDeAviso([], "rut-1", "p-1", "ENTREGADO")).toBe("PENDIENTE");
  });
});
