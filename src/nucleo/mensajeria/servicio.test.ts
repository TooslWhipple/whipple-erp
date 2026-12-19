import { beforeEach, describe, expect, it } from "vitest";

import { almacenActivo } from "../datos/almacen";
import { COLECCION_BITACORA, type EventoBitacora } from "../datos/eventos";
import { prepararDatosDePrueba } from "../datos/pruebas";
import { ErrorDeNegocio } from "../tipos";

import { enviarMensaje, repoMensajes } from "./servicio";
import type { MensajeEnviado } from "./tipos";

type Entrada = Parameters<typeof enviarMensaje>[0];

function entrada(cambios: Partial<Entrada> = {}): Entrada {
  return {
    canal: "WHATSAPP",
    destinatario: { nombre: "Ana López", contacto: "8112345678" },
    cuerpo: "Tu pedido cambió de fecha.",
    origen: { modulo: "ventas", id: "ped-0001", etiqueta: "Pedido P-0001" },
    automatico: false,
    ...cambios,
  };
}

function bitacora(): EventoBitacora[] {
  return almacenActivo().leer<EventoBitacora>(COLECCION_BITACORA) ?? [];
}

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("enviarMensaje", () => {
  it("guarda un mensaje completo como ENVIADO y deja el evento en la bitácora", async () => {
    const mensaje = await enviarMensaje(entrada());
    expect(mensaje).toMatchObject({
      estado: "ENVIADO",
      sucursalId: "suc-001",
      enviadoEn: "2026-12-07T10:00:00-06:00",
    });
    expect(mensaje.motivoFalla).toBeUndefined();
    expect(bitacora().map((e) => e.descripcion)).toEqual([
      "WhatsApp a Ana López: enviado",
    ]);
  });

  it("un correo sin asunto queda FALLIDO con su motivo", async () => {
    const mensaje = await enviarMensaje(entrada({ canal: "CORREO" }));
    expect(mensaje.estado).toBe("FALLIDO");
    expect(mensaje.motivoFalla).toBe("El correo no tiene asunto.");
    expect(bitacora()[0].descripcion).toBe(
      "Correo a Ana López: fallido (El correo no tiene asunto.)",
    );
  });

  it("un mensaje sin contacto queda FALLIDO", async () => {
    const mensaje = await enviarMensaje(entrada({ destinatario: { nombre: "Ana" } }));
    expect(mensaje.estado).toBe("FALLIDO");
    expect(mensaje.motivoFalla).toBe("Falta el contacto del destinatario.");
  });

  it("un mensaje con una variable sin valor queda FALLIDO y la nombra", async () => {
    const mensaje = await enviarMensaje(entrada({ cuerpo: "Hola {{nombre}}" }));
    expect(mensaje.estado).toBe("FALLIDO");
    expect(mensaje.motivoFalla).toContain("nombre");
  });

  it("con sucursal activa nula y sucursalId explícito se guarda", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    const mensaje = await enviarMensaje(entrada({ sucursalId: "suc-002" }));
    expect(mensaje.sucursalId).toBe("suc-002");
  });

  it("con sucursal activa nula y sin sucursalId lanza el error de crear", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(enviarMensaje(entrada())).rejects.toBeInstanceOf(ErrorDeNegocio);
  });

  it("conserva solo los 300 mensajes más recientes", async () => {
    for (let i = 0; i < 305; i++) {
      await enviarMensaje(entrada({ cuerpo: `mensaje ${i}` }));
    }
    const filas: MensajeEnviado[] = await repoMensajes.listarTodas();
    expect(filas).toHaveLength(300);
    expect(filas[0].cuerpo).toBe("mensaje 5");
    expect(filas[299].cuerpo).toBe("mensaje 304");
  });
});
