import { beforeEach, describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { estadoDeLlegada } from "../dominio/llegadas";
import { pedidosAbiertos } from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra } from "./repositorios";
import { repoLlegadas } from "./repositorios-abasto";
import {
  agregarDocumentoDeLlegada,
  confirmarLlegada,
  marcarLlegada,
  marcarPermisosNoAplican,
  reabrirLlegada,
} from "./servicios-llegadas";

const GUIA: ArchivoAdjunto = {
  id: "arc-guia",
  nombre: "guia.jpg",
  tipo: "image/jpeg",
  tamano: 2000,
  origen: "SUBIDO",
  creadoEn: "2026-12-07T10:00:00-06:00",
};

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una orden abierta de la matriz sin llegada sembrada. */
async function ordenSinLlegada(): Promise<OrdenCompra> {
  const conLlegada = new Set((await repoLlegadas.listarTodas()).map((l) => l.ordenId));
  const orden = pedidosAbiertos(await repoOrdenesCompra.listar()).find(
    (o) => !conLlegada.has(o.id),
  );
  if (!orden) throw new Error("Sin orden abierta libre en la matriz.");
  return orden;
}

describe("llegadas con documentos", () => {
  it("marcar la llegada la deja LLEGO con hora; confirmar sin guía se rechaza; con guía y permisos «no aplican» queda CONFIRMADA", async () => {
    const orden = await ordenSinLlegada();
    const llegada = await marcarLlegada(orden.id);
    expect(estadoDeLlegada(llegada)).toBe("LLEGO");
    expect(llegada).toMatchObject({
      llegoEn: "2026-12-07T10:00:00-06:00",
      sucursalId: orden.sucursalId,
    });
    await expect(confirmarLlegada(llegada.id)).rejects.toThrow(ErrorDeNegocio);
    await agregarDocumentoDeLlegada(llegada.id, "GUIA", GUIA);
    await marcarPermisosNoAplican(llegada.id, true);
    const confirmada = await confirmarLlegada(llegada.id);
    expect(estadoDeLlegada(confirmada)).toBe("CONFIRMADA");
    expect(estadoDeLlegada(await reabrirLlegada(llegada.id))).toBe("LLEGO");
  });

  it("marcar la llegada dos veces o en una orden recibida se rechaza", async () => {
    const orden = await ordenSinLlegada();
    await marcarLlegada(orden.id);
    await expect(marcarLlegada(orden.id)).rejects.toThrow(ErrorDeNegocio);
    const recibida = (await repoOrdenesCompra.listar()).find((o) =>
      o.partidas.every((p) => p.cantidadRecibida >= p.cantidad),
    );
    if (!recibida) throw new Error("Sin orden recibida.");
    await expect(marcarLlegada(recibida.id)).rejects.toThrow(ErrorDeNegocio);
  });

  it("con «Todas» activa marcar la llegada se rechaza sin escribir", async () => {
    const orden = await ordenSinLlegada();
    const antes = await repoLlegadas.listarTodas();
    await expect(
      conContextoDatos({ sucursalActivaId: null }, () => marcarLlegada(orden.id)),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
    expect(await repoLlegadas.listarTodas()).toEqual(antes);
  });
});
