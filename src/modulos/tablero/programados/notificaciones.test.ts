import { describe, expect, it } from "vitest";

import type { MensajeEnviado } from "@/nucleo/mensajeria";

import { notificacionesPorModulo } from "./notificaciones";

const AHORA = "2026-12-07T10:00:00-06:00";
const MODULOS = [
  { id: "finanzas", nombre: "Finanzas" },
  { id: "tablero", nombre: "Tablero" },
] as const;

function mensaje(
  parcial: Partial<MensajeEnviado> & Pick<MensajeEnviado, "id">,
): MensajeEnviado {
  return {
    canal: "CORREO",
    destinatario: { nombre: "Alejandro", contacto: "a@grupodemo.mx" },
    asunto: "Recordatorio de pago",
    cuerpo: "Hola",
    origen: { modulo: "finanzas", id: "cxc-0001", etiqueta: "CXC-0001" },
    automatico: true,
    estado: "ENVIADO",
    enviadoEn: "2026-12-07T08:00:00-06:00",
    sucursalId: "suc-001",
    creadoEn: "2026-12-07T08:00:00-06:00",
    actualizadoEn: "2026-12-07T08:00:00-06:00",
    ...parcial,
  };
}

describe("notificaciones automáticas por módulo", () => {
  it("dos mensajes del mismo módulo dan una fila con el más reciente y la cuenta de dos", () => {
    const filas = notificacionesPorModulo(
      [
        mensaje({ id: "msj-1", asunto: "Viejo", enviadoEn: "2026-12-06T08:00:00-06:00" }),
        mensaje({ id: "msj-2", asunto: "Nuevo", enviadoEn: "2026-12-07T08:00:00-06:00" }),
      ],
      MODULOS,
      AHORA,
    );
    expect(filas).toEqual([
      {
        modulo: "finanzas",
        nombre: "Finanzas",
        resumen: "Nuevo",
        cuantos: 2,
        antiguedad: "hace 2 h",
        fallo: false,
      },
    ]);
  });

  it("un módulo sin manifiesto usa su id como nombre y sin asunto se usa el principio del cuerpo", () => {
    const [fila] = notificacionesPorModulo(
      [
        mensaje({
          id: "msj-1",
          canal: "WHATSAPP",
          asunto: undefined,
          cuerpo: "Tu pedido   sale hoy",
          origen: { modulo: "logistica", id: "rut-1", etiqueta: "RUT-1" },
        }),
      ],
      MODULOS,
      AHORA,
    );
    expect(fila.nombre).toBe("logistica");
    expect(fila.resumen).toBe("Tu pedido sale hoy");
  });

  it("un último mensaje FALLIDO marca la advertencia", () => {
    const [fila] = notificacionesPorModulo(
      [
        mensaje({ id: "msj-1", enviadoEn: "2026-12-06T08:00:00-06:00" }),
        mensaje({ id: "msj-2", estado: "FALLIDO", motivoFalla: "Falta el contacto." }),
      ],
      MODULOS,
      AHORA,
    );
    expect(fila.fallo).toBe(true);
  });

  it("un mensaje manual no cuenta y sin mensajes no hay filas", () => {
    expect(
      notificacionesPorModulo(
        [mensaje({ id: "msj-1", automatico: false })],
        MODULOS,
        AHORA,
      ),
    ).toEqual([]);
    expect(notificacionesPorModulo([], MODULOS, AHORA)).toEqual([]);
  });

  it("los módulos salen del más reciente al más antiguo", () => {
    const filas = notificacionesPorModulo(
      [
        mensaje({ id: "msj-1", enviadoEn: "2026-12-06T08:00:00-06:00" }),
        mensaje({
          id: "msj-2",
          origen: { modulo: "tablero", id: "rpg-0001", etiqueta: "Ventas" },
        }),
      ],
      MODULOS,
      AHORA,
    );
    expect(filas.map((f) => f.modulo)).toEqual(["tablero", "finanzas"]);
  });
});
