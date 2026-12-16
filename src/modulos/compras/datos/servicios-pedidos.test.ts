import { beforeEach, describe, expect, it } from "vitest";

import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import { repoAlmacenes } from "@/modulos/inventario";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { pedidosAbiertos } from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra } from "./repositorios";
import { repoSeguimientosDePedido } from "./repositorios-abasto";
import { crearOrden } from "./servicios";
import {
  buscarActualizaciones,
  cambiarFechaComprometidaDePedido,
  completarSeguimientos,
  pedirAvisoAlProveedor,
  registrarAvisoDePedido,
} from "./servicios-pedidos";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una orden nueva de la matriz, sin seguimiento. */
async function ordenNueva(): Promise<OrdenCompra> {
  const proveedor = (await repoProveedores.listarTodas()).find(
    (p) => p.activo && !p.esContratista,
  );
  const almacen = (await repoAlmacenes.listar()).find((a) => a.activo && !a.proyectoId);
  const producto = (await repoProductos.listarTodas()).find((p) => p.inventariable);
  if (!proveedor || !almacen || !producto) throw new Error("Faltan datos sembrados.");
  return crearOrden({
    proveedorId: proveedor.id,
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
}

async function seguimientoDeOrden(ordenId: string) {
  return (await repoSeguimientosDePedido.listarTodas()).find(
    (s) => s.ordenId === ordenId,
  );
}

describe("avisos y fecha comprometida", () => {
  it("un aviso de ADUANA con nueva ETA en una orden sin seguimiento lo crea con su bitácora", async () => {
    const orden = await ordenNueva();
    expect(await seguimientoDeOrden(orden.id)).toBeUndefined();
    const seguimiento = await registrarAvisoDePedido(orden.id, {
      fuente: "MANUAL",
      texto: "La mercancía está en aduana",
      etapa: "ADUANA",
      eta: "2026-12-22",
    });
    expect(seguimiento).toMatchObject({
      ordenId: orden.id,
      etapa: "ADUANA",
      eta: "2026-12-22",
      fechaComprometida: "2026-12-20",
      sucursalId: "suc-001",
    });
    expect(seguimiento.bitacora).toHaveLength(1);
  });

  it("con suc-001 activa la orden de suc-002 no se encuentra; en su sucursal sí se escribe", async () => {
    await expect(
      registrarAvisoDePedido("oc-emi-0004", {
        fuente: "PORTAL_PROVEEDOR",
        texto: "Sale mañana",
        etapa: "EN_TRANSITO",
      }),
    ).rejects.toThrow(ErrorDeNegocio);
    const seguimiento = await conContextoDatos({ sucursalActivaId: "suc-002" }, () =>
      registrarAvisoDePedido("oc-emi-0004", {
        fuente: "PORTAL_PROVEEDOR",
        texto: "Sale mañana",
        etapa: "EN_TRANSITO",
      }),
    );
    expect(seguimiento.sucursalId).toBe("suc-002");
  });

  it("un aviso en una orden recibida o cancelada se rechaza", async () => {
    const recibida = (await repoOrdenesCompra.listar()).find((o) =>
      o.partidas.every((p) => p.cantidadRecibida >= p.cantidad),
    );
    if (!recibida) throw new Error("Sin orden recibida.");
    await expect(
      registrarAvisoDePedido(recibida.id, { fuente: "MANUAL", texto: "Hola" }),
    ).rejects.toThrow(ErrorDeNegocio);
  });

  it("cambiar la fecha comprometida sin motivo se rechaza y con motivo queda en la bitácora", async () => {
    const orden = pedidosAbiertos(await repoOrdenesCompra.listar())[0];
    await expect(
      cambiarFechaComprometidaDePedido(orden.id, "2026-12-30", " "),
    ).rejects.toThrow(ErrorDeNegocio);
    const cambiado = await cambiarFechaComprometidaDePedido(
      orden.id,
      "2026-12-30",
      "Acordado con obra",
    );
    expect(cambiado.fechaComprometida).toBe("2026-12-30");
    expect(cambiado.bitacora.at(-1)?.texto).toContain("Acordado con obra");
  });
});

describe("búsqueda de actualizaciones", () => {
  it("la segunda vez el mismo día responde «Sin novedades» sin tocar lo leído ni las fechas comprometidas", async () => {
    const antes = await repoSeguimientosDePedido.listar();
    const primera = await buscarActualizaciones();
    expect(primera).not.toBe("Sin novedades");
    const tras = await repoSeguimientosDePedido.listar();
    for (const seguimiento of tras) {
      const previo = antes.find((s) => s.id === seguimiento.id);
      expect(seguimiento.fechaComprometida).toBe(previo?.fechaComprometida);
    }
    expect(await buscarActualizaciones()).toBe("Sin novedades");
    expect(await repoSeguimientosDePedido.listar()).toEqual(tras);
  });

  it("completarSeguimientos no lee avisos ni mueve etapas", async () => {
    const orden = await ordenNueva();
    const antes = await repoSeguimientosDePedido.listar();
    expect(await completarSeguimientos()).toBe(1);
    const tras = await repoSeguimientosDePedido.listar();
    expect(tras.filter((s) => s.ordenId !== orden.id)).toEqual(antes);
    expect(await seguimientoDeOrden(orden.id)).toMatchObject({
      etapa: "CONFIRMADO",
      bitacora: [],
      sucursalId: "suc-001",
    });
    expect(await completarSeguimientos()).toBe(0);
  });

  it("con «Todas» activa se rechaza sin escribir nada", async () => {
    const antes = await repoSeguimientosDePedido.listarTodas();
    await expect(
      conContextoDatos({ sucursalActivaId: null }, () => buscarActualizaciones()),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
    expect(await repoSeguimientosDePedido.listarTodas()).toEqual(antes);
  });

  it("una orden creada después de la siembra queda con su seguimiento por omisión y la sucursal de la orden", async () => {
    const orden = await ordenNueva();
    await buscarActualizaciones();
    const seguimiento = await seguimientoDeOrden(orden.id);
    expect(seguimiento?.sucursalId).toBe(orden.sucursalId);
    expect(seguimiento?.fechaComprometida).toBe("2026-12-20");
  });
});

describe("aviso al proveedor", () => {
  it("pedir aviso a un proveedor sin correo deja el mensaje FALLIDO, con la sucursal de la orden", async () => {
    const orden = pedidosAbiertos(await repoOrdenesCompra.listar())[0];
    await repoProveedores.actualizar(orden.proveedorId, { correo: undefined });
    const mensaje = await pedirAvisoAlProveedor(orden.id);
    expect(mensaje.estado).toBe("FALLIDO");
    expect(mensaje.sucursalId).toBe(orden.sucursalId);
    expect(mensaje.cuerpo).toContain(orden.folio);
    expect((await repoMensajes.listarTodas()).some((m) => m.id === mensaje.id)).toBe(
      true,
    );
  });
});
