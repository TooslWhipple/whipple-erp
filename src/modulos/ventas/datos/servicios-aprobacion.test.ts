import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoAutorizaciones, resolverPaso } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import {
  PASO_DIRECCION_COTIZADOR,
  PASO_GERENTE_COTIZADOR,
  TIPO_AUTORIZACION_COTIZADOR,
} from "../dominio/cotizador";
import type { Cotizacion } from "../dominio/tipos";
import { DIRECTOR_GENERAL, GERENTE_COMERCIAL, VENDEDOR_MATRIZ } from "./demo";
import { repoCotizaciones, repoProspectos } from "./repositorios";
import { enviarCotizacion, guardarCotizacion } from "./servicios";
import { solicitarAprobacionDeCotizacion } from "./servicios-aprobacion";
import { guardarAutocotizacion, type EntradaAutocotizacion } from "./servicios-cotizador";

/** Pintura vinílica (lista 1,775, costo 1,250) y varilla de 3/8 (268.25, 185). */
const ENTRADA: EntradaAutocotizacion = {
  clienteId: "cli-0001",
  baseId: "suc-001",
  tipoCambio: 18.5,
  tasaIva: 0.16,
  descuentoSolicitado: 8,
  lineas: [
    { productoId: "prod-0025", cantidad: 10 },
    { productoId: "prod-0003", cantidad: 20 },
  ],
};

const original = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: VENDEDOR_MATRIZ });
});
afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

function como<T>(usuarioId: string, fn: () => Promise<T>): Promise<T> {
  return conContextoDatos({ usuarioId }, fn);
}

async function autorizarLosDosNiveles(autorizacionId: string): Promise<void> {
  await como(GERENTE_COMERCIAL, () => resolverPaso(autorizacionId, "AUTORIZAR"));
  await como(DIRECTOR_GENERAL, () => resolverPaso(autorizacionId, "AUTORIZAR"));
}

function entradaDe(cotizacion: Cotizacion) {
  return {
    clienteId: cotizacion.clienteId,
    prospectoId: cotizacion.prospectoId,
    vendedorId: cotizacion.vendedorId,
    fecha: cotizacion.fecha,
    vigencia: cotizacion.vigencia,
    partidas: cotizacion.partidas.map((p) => ({ ...p })),
    tasaIva: cotizacion.tasaIva,
  };
}

describe("candado de aprobación al enviar", () => {
  it("con 8% no se envía sin autorización, ni con el primer nivel pendiente, y sí con los dos resueltos", async () => {
    const { cotizacion } = await guardarAutocotizacion(ENTRADA);
    await expect(enviarCotizacion(cotizacion.id)).rejects.toThrow(
      /necesita la autorización/,
    );

    const autorizacion = await solicitarAprobacionDeCotizacion(
      cotizacion.id,
      "Cliente clave",
    );
    expect(autorizacion.pasos.map((p) => p.permiso)).toEqual([
      PASO_GERENTE_COTIZADOR.permiso,
      PASO_DIRECCION_COTIZADOR.permiso,
    ]);
    await expect(enviarCotizacion(cotizacion.id)).rejects.toThrow(/Gerente comercial/);

    await como(GERENTE_COMERCIAL, () => resolverPaso(autorizacion.id, "AUTORIZAR"));
    await expect(enviarCotizacion(cotizacion.id)).rejects.toThrow(/Dirección comercial/);
    await como(DIRECTOR_GENERAL, () => resolverPaso(autorizacion.id, "AUTORIZAR"));

    expect((await enviarCotizacion(cotizacion.id)).estado).toBe("ENVIADA");
  });

  it("si después de autorizar se baja un precio y el descuento sube, vuelve a bloquear", async () => {
    const { cotizacion } = await guardarAutocotizacion(ENTRADA);
    const autorizacion = await solicitarAprobacionDeCotizacion(
      cotizacion.id,
      "Cliente clave",
    );
    await autorizarLosDosNiveles(autorizacion.id);

    const entrada = entradaDe(cotizacion);
    entrada.partidas[0] = { ...entrada.partidas[0], precioUnitario: 1_500 };
    await guardarCotizacion(entrada, cotizacion.id);

    await expect(enviarCotizacion(cotizacion.id)).rejects.toThrow(/subió/);
  });

  it("una autocotización a prospecto con 8% tampoco se envía sin autorización", async () => {
    const [prospecto] = await repoProspectos.listar();
    const { cotizacion } = await guardarAutocotizacion({
      ...ENTRADA,
      clienteId: undefined,
      prospectoId: prospecto.id,
    });
    expect(cotizacion.prospectoId).toBe(prospecto.id);
    await expect(enviarCotizacion(cotizacion.id)).rejects.toThrow(/autorización/);
  });

  it("sin ficha se envía como hoy", async () => {
    const borrador = (await repoCotizaciones.listar()).find(
      (c) => c.estado === "BORRADOR",
    );
    expect(borrador).toBeDefined();
    if (borrador) {
      expect((await enviarCotizacion(borrador.id)).estado).toBe("ENVIADA");
    }
  });

  it("con el cotizador apagado se envía como hoy", async () => {
    const { cotizacion } = await guardarAutocotizacion(ENTRADA);
    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "cotizador"),
    });
    expect((await enviarCotizacion(cotizacion.id)).estado).toBe("ENVIADA");
  });

  it("la autorización lleva el tipo, el origen y el importe; una segunda pendiente se rechaza", async () => {
    const { cotizacion } = await guardarAutocotizacion(ENTRADA);
    const autorizacion = await solicitarAprobacionDeCotizacion(
      cotizacion.id,
      "Cliente clave",
    );
    expect(autorizacion).toMatchObject({
      tipo: TIPO_AUTORIZACION_COTIZADOR,
      estado: "PENDIENTE",
      solicitadaPor: VENDEDOR_MATRIZ,
      importe: cotizacion.descuento,
      origen: {
        id: cotizacion.id,
        ruta: `/ventas/cotizador?id=${cotizacion.id}`,
        etiqueta: cotizacion.folio,
      },
    });
    await expect(
      solicitarAprobacionDeCotizacion(cotizacion.id, "Otra vez"),
    ).rejects.toThrow(/pendiente/);
    expect(
      (await repoAutorizaciones.listarTodas()).filter(
        (a) => a.origen.id === cotizacion.id,
      ),
    ).toHaveLength(1);
  });
});
