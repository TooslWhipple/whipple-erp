import { beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import {
  crearOrden,
  etapaEfectiva,
  repoSeguimientosDePedido,
  seguimientoDe,
  type OrdenCompra,
} from "@/modulos/compras";
import { repoAlmacenes } from "@/modulos/inventario";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { avisarEtapaDePedido } from "./servicios";

/** El proveedor demo del portal (C7). */
const PROVEEDOR_DEMO = "prov-0004";
const OTRO_PROVEEDOR = "prov-0006";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una orden nueva de `prov-0004` en la sucursal de Guadalajara, sin seguimiento. */
async function ordenEnGuadalajara(): Promise<OrdenCompra> {
  return conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
    const almacen = (await repoAlmacenes.listar()).find((a) => a.activo && !a.proyectoId);
    const producto = (await repoProductos.listarTodas()).find((p) => p.inventariable);
    if (!almacen || !producto) throw new Error("Faltan datos sembrados.");
    return crearOrden({
      proveedorId: PROVEEDOR_DEMO,
      almacenId: almacen.id,
      fechaEntrega: "2026-12-20",
      partidas: [
        {
          productoId: producto.id,
          descripcion: producto.descripcion,
          unidad: producto.unidad,
          cantidad: 5,
          costoUnitario: 100,
        },
      ],
    });
  });
}

describe("aviso del proveedor desde el portal", () => {
  it("un aviso de EN_PREPARACION queda en la bitácora con la fuente del portal y la misma fecha comprometida", async () => {
    const orden = await ordenEnGuadalajara();
    expect(orden.sucursalId).toBe("suc-002");
    const antes = await repoSeguimientosDePedido.listarTodas();
    expect(antes.some((s) => s.ordenId === orden.id)).toBe(false);
    expect(etapaEfectiva(seguimientoDe(orden, antes), orden)).toBe("CONFIRMADO");
    expect(contextoDatos().sucursalActivaId).toBe("suc-001");

    const seguimiento = await avisarEtapaDePedido(PROVEEDOR_DEMO, orden.id, {
      texto: "Ya estamos preparando el pedido",
      etapa: "EN_PREPARACION",
      eta: "2026-12-24",
    });
    expect(seguimiento).toMatchObject({
      ordenId: orden.id,
      sucursalId: "suc-002",
      etapa: "EN_PREPARACION",
      eta: "2026-12-24",
      fechaComprometida: "2026-12-20",
      fuente: "PORTAL_PROVEEDOR",
    });
    expect(seguimiento.bitacora.at(-1)).toMatchObject({
      fuente: "PORTAL_PROVEEDOR",
      etapa: "EN_PREPARACION",
    });
    expect(contextoDatos().sucursalActivaId).toBe("suc-001");
  });

  it("avisar una orden de otro proveedor se rechaza", async () => {
    const orden = await ordenEnGuadalajara();
    await expect(
      avisarEtapaDePedido(OTRO_PROVEEDOR, orden.id, { texto: "Aviso ajeno" }),
    ).rejects.toThrow(ErrorDeNegocio);
    await expect(
      avisarEtapaDePedido(PROVEEDOR_DEMO, "oc-no-existe", { texto: "Aviso" }),
    ).rejects.toThrow(ErrorDeNegocio);
  });

  it("avisar una etapa que no ofrece etapasQuePuedeAvisar se rechaza", async () => {
    const orden = await ordenEnGuadalajara();
    for (const etapa of ["CONFIRMADO", "ENTREGADO"] as const) {
      await expect(
        avisarEtapaDePedido(PROVEEDOR_DEMO, orden.id, { texto: "Aviso", etapa }),
      ).rejects.toThrow(ErrorDeNegocio);
    }
    expect(
      (await repoSeguimientosDePedido.listarTodas()).some((s) => s.ordenId === orden.id),
    ).toBe(false);
  });

  it("una fecha estimada anterior a la fecha del pedido se rechaza; solo con texto pasa", async () => {
    const orden = await ordenEnGuadalajara();
    await expect(
      avisarEtapaDePedido(PROVEEDOR_DEMO, orden.id, {
        texto: "Aviso",
        eta: "2020-01-01",
      }),
    ).rejects.toThrow(ErrorDeNegocio);
    const soloTexto = await avisarEtapaDePedido(PROVEEDOR_DEMO, orden.id, {
      texto: "Seguimos en tiempo",
    });
    expect(soloTexto.etapa).toBe("CONFIRMADO");
    expect(soloTexto.bitacora).toHaveLength(1);
  });

  it("el pedido sembrado de prov-0004 en Guadalajara acepta el aviso con el usuario en la matriz", async () => {
    const seguimiento = await avisarEtapaDePedido(PROVEEDOR_DEMO, "oc-emi-0004", {
      texto: "Sale hoy a reparto",
      eta: "2026-12-12",
    });
    expect(seguimiento.sucursalId).toBe("suc-002");
    expect(seguimiento.bitacora.at(-1)?.fuente).toBe("PORTAL_PROVEEDOR");
  });
});
