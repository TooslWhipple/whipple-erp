import { describe, expect, it } from "vitest";

import { formatMoneda } from "@/nucleo/formato";

import {
  ANCHO_TICKET,
  eventosPermitidos,
  lineasDeTicket,
  transicionImpresora,
  type TicketDeCobro,
} from "./ticket";

const TICKET: TicketDeCobro = {
  id: "tik-0001",
  sucursalId: "suc-001",
  folio: "TK-2026-0001",
  pagoId: "pag-0001",
  cuentaId: "cxc-0001",
  clienteId: "cli-0001",
  forma: "EFECTIVO",
  monto: 1_234_567.89,
  fecha: "2026-12-15",
  emitidoEn: "2026-12-15T10:00:00",
  cobradoPor: "usr-003",
  recibido: 1_300_000,
  cambio: 65_432.11,
  referencia: "Efectivo: recibido $1,300,000.00, cambio $65,432.11",
  impresiones: 2,
  creadoEn: "2026-12-15T10:00:00",
  actualizadoEn: "2026-12-15T10:00:00",
};

const DATOS = {
  empresa: "Grupo Demo, S.A. de C.V.",
  sucursal: "Matriz Monterrey",
  cliente: "Constructora y Desarrolladora del Noreste del Valle, S.A. de C.V.",
  folioCuenta: "A-2026-0012",
  cobrador: "Rosa Elena Garza Villarreal",
  saldoRestante: 98_765.43,
};

describe("lineasDeTicket", () => {
  it("ninguna línea pasa de 32 columnas y los importes salen completos", () => {
    const lineas = lineasDeTicket(TICKET, DATOS);
    expect(lineas.every((linea) => linea.length <= ANCHO_TICKET)).toBe(true);
    const texto = lineas.join("\n");
    for (const importe of [
      TICKET.monto,
      TICKET.recibido ?? 0,
      TICKET.cambio ?? 0,
      98_765.43,
    ]) {
      expect(texto).toContain(formatMoneda(importe));
    }
    expect(texto).toContain("TK-2026-0001");
    expect(texto).toContain("REIMPRESIÓN");
  });
});

describe("impresora simulada", () => {
  it("de desconectada no se puede imprimir y de error se reintenta", () => {
    expect(transicionImpresora("DESCONECTADA", "IMPRIMIR")).toBeUndefined();
    expect(transicionImpresora("DESCONECTADA", "EMPAREJAR")).toBe("EMPAREJADA");
    expect(transicionImpresora("EMPAREJADA", "IMPRIMIR")).toBe("IMPRIMIENDO");
    expect(transicionImpresora("IMPRIMIENDO", "FALLAR")).toBe("ERROR");
    expect(transicionImpresora("ERROR", "REINTENTAR")).toBe("IMPRIMIENDO");
    expect(eventosPermitidos("ERROR")).toEqual(["REINTENTAR", "DESCONECTAR"]);
  });
});
