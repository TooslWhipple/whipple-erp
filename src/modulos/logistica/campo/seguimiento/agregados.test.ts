import { describe, expect, it } from "vitest";

import { crearParada, crearRuta } from "../../dominio/fixtures";
import { idDeOrigenDeAviso } from "../dominio/avisos";
import { filasDeSeguimiento, lineaDeTiempo, resumenDeSeguimiento } from "./agregados";

const RUTA = crearRuta({
  id: "rut-9",
  tipo: "REPARTO",
  estado: "EN_CURSO",
  salidaReal: "09:05",
  unidadId: "uni-1",
  paradas: [
    crearParada(1, { estado: "ENTREGADA", pedidoId: "ped-1", llegadaReal: "09:30" }),
    crearParada(2, { estado: "PENDIENTE", pedidoId: "ped-2" }),
    crearParada(3, { estado: "PENDIENTE" }),
  ],
});

function mensaje(
  paradaId: string,
  momento: "SURTIENDO" | "SALIO" | "ENTREGADO",
  estado: "ENVIADO" | "FALLIDO",
) {
  return {
    id: `msj-${paradaId}-${momento}`,
    origen: {
      modulo: "logistica" as const,
      id: idDeOrigenDeAviso("rut-9", paradaId, momento),
      etiqueta: "Entrega",
    },
    estado,
    enviadoEn: "2026-12-07T09:00:00",
  };
}

const ENTRADA = {
  rutas: [
    RUTA,
    crearRuta({
      tipo: "REPARTO",
      estado: "CANCELADA",
      paradas: [crearParada(1, { pedidoId: "ped-x" })],
    }),
  ],
  unidades: [{ id: "uni-1", clave: "U-03" }],
  nombreDeCliente: (id: string) => `Cliente ${id}`,
  pedidos: [
    { id: "ped-1", folio: "PED-1" },
    { id: "ped-2", folio: "PED-2" },
  ],
  mensajes: [
    mensaje("p-1", "SALIO", "ENVIADO"),
    mensaje("p-1", "ENTREGADO", "ENVIADO"),
    mensaje("p-2", "SALIO", "FALLIDO"),
  ],
};

describe("seguimiento al cliente", () => {
  it("las filas traen las paradas con pedido de rutas vigentes y sus tres estados de aviso", () => {
    const filas = filasDeSeguimiento(ENTRADA);
    expect(filas.map((f) => f.clave)).toEqual(["rut-9:p-1", "rut-9:p-2"]);
    expect(filas[0]).toMatchObject({
      unidad: "U-03",
      pedido: "PED-1",
      hora: "09:30",
      avisos: { SURTIENDO: "PENDIENTE", SALIO: "ENVIADO", ENTREGADO: "ENVIADO" },
    });
    expect(filas[1].avisos.SALIO).toBe("FALLIDO");
    expect(filas[1].hora).toMatch(/^\d{2}:\d{2}$/);
  });

  it("resumenDeSeguimiento cuenta entregadas, avisadas y con aviso fallido", () => {
    expect(resumenDeSeguimiento(filasDeSeguimiento(ENTRADA))).toEqual({
      entregas: 2,
      entregadas: 1,
      avisadas: 1,
      conAvisoFallido: 1,
    });
  });

  it("la línea de tiempo de una entrega trae la salida, la llegada y la factura", () => {
    const [entregada] = filasDeSeguimiento(ENTRADA);
    expect(lineaDeTiempo(entregada, "A-2026-0001").map((e) => e.id)).toEqual([
      "salio",
      "llego",
      "entregado",
    ]);
    expect(lineaDeTiempo(entregada, "A-2026-0001").at(-1)?.detalle).toContain(
      "A-2026-0001",
    );
  });

  it("sin rutas devuelve vacío", () => {
    const filas = filasDeSeguimiento({ ...ENTRADA, rutas: [] });
    expect(filas).toEqual([]);
    expect(resumenDeSeguimiento(filas)).toEqual({
      entregas: 0,
      entregadas: 0,
      avisadas: 0,
      conAvisoFallido: 0,
    });
  });
});
