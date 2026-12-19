import { beforeEach, describe, expect, it } from "vitest";

import { repoMovimientosInventario } from "@/modulos/inventario";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumar } from "@/nucleo/dinero";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { estadoDeOrden, pendientePorRecibir } from "../dominio/compras";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra, repoRecepciones } from "./repositorios";
import { repoExpedientesDeRecepcion } from "./repositorios-abasto";
import { recibirOrden } from "./servicios";
import {
  cancelarPrecaptura,
  capturarRecepcion,
  costearRecepcion,
  precapturarRecepcion,
} from "./servicios-recepcion";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una orden emitida de la matriz, sin precaptura sembrada. */
async function ordenEmitida(): Promise<OrdenCompra> {
  const conPrecaptura = new Set(
    (await repoExpedientesDeRecepcion.listar()).map((e) => e.ordenId),
  );
  const orden = (await repoOrdenesCompra.listar()).find(
    (o) =>
      estadoDeOrden(o) === "EMITIDA" &&
      !conPrecaptura.has(o.id) &&
      o.partidas.every((p) => p.productoId),
  );
  if (!orden) throw new Error("La semilla no trae una orden emitida libre en la matriz.");
  return orden;
}

function todoLoPendiente(orden: OrdenCompra) {
  return pendientePorRecibir(orden).map((p) => ({
    partidaId: p.partidaId,
    cantidad: p.pendiente,
  }));
}

describe("precaptura y captura", () => {
  it("precapturar no mueve nada y capturar recibe la orden con su entrada al costo de la orden", async () => {
    const orden = await ordenEmitida();
    const movimientosAntes = (await repoMovimientosInventario.listarTodas()).length;
    const precaptura = await precapturarRecepcion(orden.id, todoLoPendiente(orden));
    expect(precaptura).toMatchObject({
      estatus: "PRECAPTURADO",
      sucursalId: orden.sucursalId,
    });
    expect(await repoOrdenesCompra.obtener(orden.id)).toEqual(orden);
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(movimientosAntes);

    const capturado = await capturarRecepcion(precaptura.id);
    expect(capturado.estatus).toBe("CAPTURADO");
    expect(capturado.recepcionId).toBeTruthy();
    const recibida = await repoOrdenesCompra.obtener(orden.id);
    expect(recibida && estadoDeOrden(recibida)).toBe("RECIBIDA");
    const entradas = (await repoMovimientosInventario.listarTodas()).filter(
      (m) => m.origenId === orden.id && m.tipo === "ENTRADA",
    );
    expect(entradas.map((m) => m.costoUnitario)).toEqual(
      orden.partidas.map((p) => p.costoUnitario),
    );
  });

  it("capturar una precaptura que ya no cabe se rechaza y el expediente sigue precapturado", async () => {
    const orden = await ordenEmitida();
    const precaptura = await precapturarRecepcion(orden.id, todoLoPendiente(orden));
    await recibirOrden(orden.id, { lineas: todoLoPendiente(orden) });
    await expect(capturarRecepcion(precaptura.id)).rejects.toThrow(ErrorDeNegocio);
    expect((await repoExpedientesDeRecepcion.obtener(precaptura.id))?.estatus).toBe(
      "PRECAPTURADO",
    );
    await cancelarPrecaptura(precaptura.id);
    expect(await repoExpedientesDeRecepcion.obtener(precaptura.id)).toBeUndefined();
  });

  it("precapturar más de lo pendiente se rechaza", async () => {
    const orden = await ordenEmitida();
    const exceso = todoLoPendiente(orden).map((l) => ({
      ...l,
      cantidad: l.cantidad + 1,
    }));
    await expect(precapturarRecepcion(orden.id, exceso)).rejects.toThrow(ErrorDeNegocio);
  });

  it("con «Todas» activa precapturar se rechaza sin escribir", async () => {
    const orden = await ordenEmitida();
    const antes = await repoExpedientesDeRecepcion.listarTodas();
    await expect(
      conContextoDatos({ sucursalActivaId: null }, () =>
        precapturarRecepcion(orden.id, todoLoPendiente(orden)),
      ),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
    expect(await repoExpedientesDeRecepcion.listarTodas()).toEqual(antes);
  });
});

describe("costeo", () => {
  it("repartir 100 deja la suma en 100 sin cambiar la orden ni el kardex; costear dos veces se rechaza", async () => {
    const conExpediente = new Set(
      (await repoExpedientesDeRecepcion.listar()).map((e) => e.recepcionId),
    );
    const recepcion = (await repoRecepciones.listar()).find(
      (r) => !conExpediente.has(r.id),
    );
    if (!recepcion) throw new Error("Sin recepción capturada libre en la matriz.");
    const orden = await repoOrdenesCompra.obtener(recepcion.ordenId);
    const movimientos = await repoMovimientosInventario.listarTodas();

    const costeado = await costearRecepcion(recepcion.id, [
      { concepto: "FLETE", importe: 60 },
      { concepto: "MANIOBRAS", importe: 40 },
    ]);
    expect(costeado.estatus).toBe("COSTEADO");
    expect(sumar(costeado.costeo?.lineas.map((l) => l.gasto) ?? [])).toBe(100);
    expect(await repoOrdenesCompra.obtener(recepcion.ordenId)).toEqual(orden);
    expect(await repoRecepciones.obtener(recepcion.id)).toEqual(recepcion);
    expect(await repoMovimientosInventario.listarTodas()).toEqual(movimientos);

    await expect(
      costearRecepcion(recepcion.id, [{ concepto: "FLETE", importe: 10 }]),
    ).rejects.toThrow(ErrorDeNegocio);
  });
});
