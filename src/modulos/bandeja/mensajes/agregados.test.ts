import { describe, expect, it } from "vitest";

import type { MensajeEnviado } from "@/nucleo/mensajeria";

import { filtrarMensajes, indicadoresPorCanal } from "./agregados";

function mensaje(
  id: string,
  canal: MensajeEnviado["canal"],
  estado: MensajeEnviado["estado"],
  enviadoEn = "2026-12-07T10:00:00-06:00",
): MensajeEnviado {
  return {
    id,
    creadoEn: enviadoEn,
    actualizadoEn: enviadoEn,
    sucursalId: "suc-001",
    canal,
    destinatario: { nombre: "Ana", contacto: "x" },
    cuerpo: "Hola",
    origen: { modulo: "ventas", id: "x", etiqueta: "x" },
    automatico: false,
    estado,
    enviadoEn,
  };
}

const MENSAJES = [
  mensaje("m1", "WHATSAPP", "ENVIADO", "2026-12-07T09:00:00-06:00"),
  mensaje("m2", "WHATSAPP", "FALLIDO", "2026-12-07T10:00:00-06:00"),
  mensaje("m3", "CORREO", "ENVIADO", "2026-12-07T11:00:00-06:00"),
  mensaje("m4", "WHATSAPP", "ENVIADO", "2026-12-07T12:00:00-06:00"),
];

describe("mensajes enviados", () => {
  it("los indicadores cuentan enviados y fallidos por canal", () => {
    expect(indicadoresPorCanal(MENSAJES)).toEqual({
      WHATSAPP: { enviados: 2, fallidos: 1 },
      CORREO: { enviados: 1, fallidos: 0 },
    });
  });

  it("filtra por canal y estado y ordena del más reciente al más antiguo", () => {
    expect(filtrarMensajes(MENSAJES, "TODOS", "TODOS").map((m) => m.id)).toEqual([
      "m4",
      "m3",
      "m2",
      "m1",
    ]);
    expect(filtrarMensajes(MENSAJES, "WHATSAPP", "ENVIADO").map((m) => m.id)).toEqual([
      "m4",
      "m1",
    ]);
    expect(filtrarMensajes(MENSAJES, "CORREO", "FALLIDO")).toEqual([]);
  });
});
