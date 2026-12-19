import { beforeEach, describe, expect, it, vi } from "vitest";

import { repoOrdenesCompra } from "@/modulos/compras";
import { repoAutorizaciones, resolverPaso } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import {
  PROVEEDOR_DEL_PORTAL,
  REPOSICION_MATRIZ,
  SOLICITANTE_REPOSICION_MATRIZ,
} from "../datos/demo";
import { repoReposiciones } from "../datos/repositorios";
import * as serviciosAbasto from "../datos/servicios-abasto";
import { autorizacionDeReposicion, estadoDeReposicion } from "../dominio/reposicion";
import { ordenarReposicion } from "./ordenar-reposicion";

/** El Director general: autoriza lo que pide Compras. */
const DIRECTOR = "usr-001";

beforeEach(() => {
  vi.restoreAllMocks();
  prepararDatosDePrueba({ usuarioId: SOLICITANTE_REPOSICION_MATRIZ });
});

/** Autoriza como Director la solicitud sembrada de la Matriz. */
async function autorizarSembrada(): Promise<void> {
  const solicitud = await repoReposiciones.obtener(REPOSICION_MATRIZ.id);
  if (!solicitud) throw new Error("La semilla no trae la solicitud de la Matriz.");
  const autorizacion = autorizacionDeReposicion(
    solicitud,
    await repoAutorizaciones.listarTodas(),
  );
  if (!autorizacion) throw new Error("La solicitud sembrada no trae su autorización.");
  await conContextoDatos({ usuarioId: DIRECTOR }, () =>
    resolverPaso(autorizacion.id, "AUTORIZAR"),
  );
}

describe("orden de compra desde una reposición", () => {
  it("una solicitud pendiente se rechaza sin crear orden", async () => {
    const antes = (await repoOrdenesCompra.listarTodas()).length;
    await expect(
      ordenarReposicion(REPOSICION_MATRIZ.id, PROVEEDOR_DEL_PORTAL),
    ).rejects.toThrow(/pendiente/i);
    expect(await repoOrdenesCompra.listarTodas()).toHaveLength(antes);
  });

  it("una autorizada crea la orden con las partidas al costo de la solicitud y queda ordenada", async () => {
    await autorizarSembrada();
    const orden = await ordenarReposicion(REPOSICION_MATRIZ.id, PROVEEDOR_DEL_PORTAL);
    expect(orden).toMatchObject({
      proveedorId: PROVEEDOR_DEL_PORTAL,
      sucursalId: REPOSICION_MATRIZ.sucursalId,
      fechaEntrega: "2026-12-21",
    });
    expect(
      orden.partidas.map((p) => [p.productoId, p.cantidad, p.costoUnitario]),
    ).toEqual(
      REPOSICION_MATRIZ.partidas.map((p) => [p.productoId, p.cantidad, p.costoUnitario]),
    );
    const solicitud = await repoReposiciones.obtener(REPOSICION_MATRIZ.id);
    expect(solicitud?.ordenId).toBe(orden.id);
    if (!solicitud) throw new Error("Se perdió la solicitud.");
    expect(estadoDeReposicion(solicitud, await repoAutorizaciones.listarTodas())).toBe(
      "ORDENADA",
    );
  });

  it("si el ligado falla no queda ninguna orden nueva", async () => {
    await autorizarSembrada();
    const antes = (await repoOrdenesCompra.listarTodas()).length;
    vi.spyOn(serviciosAbasto, "ligarOrdenDeReposicion").mockRejectedValueOnce(
      new Error("Falla al ligar"),
    );
    await expect(
      ordenarReposicion(REPOSICION_MATRIZ.id, PROVEEDOR_DEL_PORTAL),
    ).rejects.toThrow("Falla al ligar");
    expect(await repoOrdenesCompra.listarTodas()).toHaveLength(antes);
  });
});
