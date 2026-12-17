import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";

import { etaVigente } from "../../dominio/monitor";
import { cancelarRuta, iniciarRuta } from "../../datos/servicios";
import { llegadasPlaneadasDe } from "../../datos/ubicacion";
import { idDeOrigenDeAviso } from "../dominio/avisos";
import { crearRutaDePrueba } from "./fixtures";
import { avisarAlCliente, avisarRuta } from "./servicios-avisos";

describe("servicios de aviso al cliente", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("avisar la salida crea un WhatsApp con la unidad, la hora estimada y la liga", async () => {
    const { ruta } = await crearRutaDePrueba();
    const enCurso = await iniciarRuta(ruta.id);
    const eta = etaVigente(enCurso, llegadasPlaneadasDe(enCurso))["p-1"];
    const mensaje = await avisarAlCliente(ruta.id, "p-1", "SALIO", { automatico: true });
    expect(mensaje).toMatchObject({
      canal: "WHATSAPP",
      estado: "ENVIADO",
      automatico: true,
      sucursalId: "suc-001",
      destinatario: { nombre: "Aceros de Prueba", contacto: "8112345678" },
      origen: {
        modulo: "logistica",
        id: idDeOrigenDeAviso(ruta.id, "p-1", "SALIO"),
        etiqueta: `Entrega ${ruta.folio}`,
      },
    });
    expect(eta).toMatch(/^\d{2}:\d{2}$/);
    expect(mensaje.cuerpo).toContain("U-05");
    expect(mensaje.cuerpo).toContain(eta);
    expect(mensaje.cuerpo).toContain(`/logistica/seguimiento?ruta=${ruta.id}&parada=p-1`);
  });

  it("avisar dos veces el mismo momento deja un solo mensaje", async () => {
    const { ruta } = await crearRutaDePrueba();
    const primero = await avisarAlCliente(ruta.id, "p-1", "SURTIENDO");
    const segundo = await avisarAlCliente(ruta.id, "p-1", "SURTIENDO");
    expect(segundo.id).toBe(primero.id);
    expect(await repoMensajes.listarTodas()).toHaveLength(1);
  });

  it("un cliente sin teléfono deja el mensaje FALLIDO con su motivo", async () => {
    const { ruta } = await crearRutaDePrueba();
    const mensaje = await avisarAlCliente(ruta.id, "p-2", "SURTIENDO");
    expect(mensaje.estado).toBe("FALLIDO");
    expect(mensaje.motivoFalla).toMatch(/contacto/);
  });

  it("avisarRuta avisa a todas las paradas con pedido", async () => {
    const { ruta, pedidos } = await crearRutaDePrueba();
    const mensajes = await avisarRuta(ruta.id, "SURTIENDO");
    expect(mensajes.map((m) => m.origen.id)).toEqual([
      idDeOrigenDeAviso(ruta.id, "p-1", "SURTIENDO"),
      idDeOrigenDeAviso(ruta.id, "p-2", "SURTIENDO"),
    ]);
    expect(mensajes.every((m) => !m.automatico)).toBe(true);
    expect(mensajes[0].cuerpo).toContain(pedidos[0].folio);
  });

  it("una ruta cancelada lanza error", async () => {
    const { ruta } = await crearRutaDePrueba();
    await cancelarRuta(ruta.id);
    await expect(avisarAlCliente(ruta.id, "p-1", "SURTIENDO")).rejects.toThrow(
      /cancelada/,
    );
    await expect(avisarRuta(ruta.id, "SURTIENDO")).rejects.toThrow(/cancelada/);
  });
});
