import { beforeEach, describe, expect, it } from "vitest";

import { TIPO_AUTORIZACION_REPOSICION, repoReposiciones } from "@/modulos/inventario";
import { autorizacionVigente, repoAutorizaciones } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { cargarPlaneacion, solicitarOrdenSugerida } from "./planeacion-datos";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

describe("planeación sembrada", () => {
  it("trae al menos una tarjeta con productos y todo producto de una tarjeta tiene proveedor", async () => {
    const planeacion = await cargarPlaneacion(HOY);
    expect(planeacion.tarjetas.length).toBeGreaterThan(0);
    for (const tarjeta of planeacion.tarjetas) {
      expect(tarjeta.proveedorId).toBeTruthy();
      expect(tarjeta.productos.length).toBeGreaterThan(0);
    }
    expect(
      planeacion.tarjetas.some((t) => t.nivel === "CRITICO" || t.nivel === "EN_RIESGO"),
    ).toBe(true);
  });

  it("con «Todas» activa se rechaza con «Elige una sucursal»", async () => {
    await expect(
      conContextoDatos({ sucursalActivaId: null }, () => cargarPlaneacion(HOY)),
    ).rejects.toThrow("Elige una sucursal");
  });
});

describe("orden sugerida", () => {
  it("la de un proveedor crítico crea la solicitud con su autorización y repetirla se rechaza", async () => {
    const { tarjetas } = await cargarPlaneacion(HOY);
    const critico = tarjetas.find(
      (t) => t.nivel === "CRITICO" || t.nivel === "EN_RIESGO",
    );
    if (!critico)
      throw new Error("La semilla no trae un proveedor crítico ni en riesgo.");
    const solicitud = await solicitarOrdenSugerida(critico.proveedorId);
    expect((await repoReposiciones.listar()).some((s) => s.id === solicitud.id)).toBe(
      true,
    );
    const autorizacion = autorizacionVigente(
      TIPO_AUTORIZACION_REPOSICION,
      solicitud.id,
      await repoAutorizaciones.listarTodas(),
    );
    expect(autorizacion?.estado).toBe("PENDIENTE");
    const productos = new Set(solicitud.partidas.map((p) => p.productoId));
    for (const producto of critico.productos) {
      expect(productos.has(producto.productoId)).toBe(
        producto.nivel === "CRITICO" || producto.nivel === "EN_RIESGO",
      );
    }
    await expect(solicitarOrdenSugerida(critico.proveedorId)).rejects.toThrow(
      ErrorDeNegocio,
    );
  });

  it("un proveedor sin críticos ni en riesgo se rechaza", async () => {
    const { tarjetas } = await cargarPlaneacion(HOY);
    const cubierto = tarjetas.find((t) =>
      t.productos.every((p) => p.nivel === "VIGILAR" || p.nivel === "CUBIERTO"),
    );
    await expect(
      solicitarOrdenSugerida(cubierto?.proveedorId ?? "prov-sin-tarjeta"),
    ).rejects.toThrow("no hay nada que sugerir");
  });
});
