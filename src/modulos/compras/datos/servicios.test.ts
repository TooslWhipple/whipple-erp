import { beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import {
  registrarPago,
  repoCuentasPorPagar,
  semillaCuentasPorPagar,
} from "@/modulos/finanzas";
import {
  existenciaDe,
  repoAlmacenes,
  repoMovimientosInventario,
  semillaMovimientos,
} from "@/modulos/inventario";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumar } from "@/nucleo/dinero";

import { estadoDeOrden, totalesDeOrden } from "../dominio/compras";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra, repoRecepciones, repoRequisiciones } from "./repositorios";
import {
  anularFacturaDeOrden,
  aprobarRequisicion,
  cancelarOrden,
  crearOrden,
  crearRequisicion,
  editarRequisicion,
  generarOrden,
  rechazarRequisicion,
  recibirOrden,
  registrarFacturaDeOrden,
  solicitarRequisicion,
} from "./servicios";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una orden emitida (sin recepciones) de la matriz, con partidas de producto. */
async function ordenEmitida(): Promise<OrdenCompra> {
  const orden = (await repoOrdenesCompra.listar()).find(
    (o) => estadoDeOrden(o) === "EMITIDA" && o.partidas.every((p) => p.productoId),
  );
  if (!orden) throw new Error("La semilla no trae una orden emitida en la matriz.");
  return orden;
}

async function existenciaEn(orden: OrdenCompra, productoId: string): Promise<number> {
  return existenciaDe(
    await repoMovimientosInventario.listarTodas(),
    productoId,
    orden.almacenId,
  ).cantidad;
}

/** Recibe todo lo pendiente de la orden. */
async function recibirTodo(orden: OrdenCompra) {
  return recibirOrden(orden.id, {
    lineas: orden.partidas.map((p) => ({
      partidaId: p.id,
      cantidad: p.cantidad - p.cantidadRecibida,
    })),
  });
}

async function cumpleInvariante(ordenId: string): Promise<void> {
  const orden = await repoOrdenesCompra.obtener(ordenId);
  const recepciones = (await repoRecepciones.listarTodas()).filter(
    (r) => r.ordenId === ordenId,
  );
  for (const partida of orden?.partidas ?? []) {
    const recibido = sumar(
      recepciones.flatMap((r) =>
        r.lineas.filter((l) => l.partidaId === partida.id).map((l) => l.cantidad),
      ),
    );
    expect(partida.cantidadRecibida).toBe(recibido);
  }
}

describe("recepción de órdenes", () => {
  it("recibir parte de una orden la deja recibida parcial y sube la existencia", async () => {
    const orden = await ordenEmitida();
    const [primera] = orden.partidas;
    const mitad = Math.max(1, Math.floor(primera.cantidad / 2));
    const antes = await existenciaEn(orden, primera.productoId ?? "");
    const {
      orden: recibida,
      recepcion,
      movimientos,
    } = await recibirOrden(orden.id, {
      lineas: [{ partidaId: primera.id, cantidad: mitad }],
    });
    expect(estadoDeOrden(recibida)).toBe(
      mitad < primera.cantidad || orden.partidas.length > 1
        ? "RECIBIDA_PARCIAL"
        : "RECIBIDA",
    );
    expect(recepcion.fecha).toBe(HOY);
    expect(movimientos).toHaveLength(1);
    expect(movimientos[0]).toMatchObject({
      origen: "ORDEN_COMPRA",
      origenId: orden.id,
      referencia: orden.folio,
      costoUnitario: primera.costoUnitario,
      sucursalId: orden.sucursalId,
    });
    expect(await existenciaEn(orden, primera.productoId ?? "")).toBe(antes + mitad);
    await cumpleInvariante(orden.id);
  });

  it("recibir más de lo pendiente se rechaza sin escribir", async () => {
    const orden = await ordenEmitida();
    const [primera] = orden.partidas;
    const recepcionesAntes = (await repoRecepciones.listarTodas()).length;
    await expect(
      recibirOrden(orden.id, {
        lineas: [{ partidaId: primera.id, cantidad: primera.cantidad + 1 }],
      }),
    ).rejects.toThrow(/solo faltan/);
    expect((await repoRecepciones.listarTodas()).length).toBe(recepcionesAntes);
  });

  it("tras recibir en dos partes, lo recibido es la suma de las recepciones", async () => {
    const orden = await ordenEmitida();
    const [primera] = orden.partidas;
    await recibirOrden(orden.id, { lineas: [{ partidaId: primera.id, cantidad: 1 }] });
    const parcial = await repoOrdenesCompra.obtener(orden.id);
    if (!parcial) throw new Error("La orden desapareció.");
    const { orden: completa } = await recibirTodo(parcial);
    expect(estadoDeOrden(completa)).toBe("RECIBIDA");
    await cumpleInvariante(orden.id);
  });

  it("una orden cancelada no se recibe y una con recepciones no se cancela", async () => {
    const orden = await ordenEmitida();
    await recibirOrden(orden.id, {
      lineas: [{ partidaId: orden.partidas[0].id, cantidad: 1 }],
    });
    await expect(cancelarOrden(orden.id)).rejects.toThrow(/ya tiene recepciones/);
    const nueva = (await repoOrdenesCompra.listar()).find(
      (o) => estadoDeOrden(o) === "EMITIDA" && o.id !== orden.id,
    );
    if (!nueva) throw new Error("Falta otra orden emitida.");
    expect((await cancelarOrden(nueva.id)).cancelada).toBe(true);
    await expect(recibirTodo(nueva)).rejects.toThrow(/cancelada/);
  });
});

describe("factura del proveedor", () => {
  it("crea una cuenta por pagar con origen ORDEN_COMPRA por el total de la orden", async () => {
    const orden = await ordenEmitida();
    const { orden: recibida } = await recibirTodo(orden);
    const { orden: facturada, cuenta } = await registrarFacturaDeOrden(recibida.id, {
      folio: "F-9001",
      fecha: HOY,
    });
    expect(cuenta).toMatchObject({
      origen: "ORDEN_COMPRA",
      origenId: orden.id,
      proveedorId: orden.proveedorId,
      clasificacion: "MATERIALES",
      total: totalesDeOrden(orden).total,
      folio: "F-9001",
      fechaEmision: HOY,
    });
    expect(facturada.cuentaPorPagarId).toBe(cuenta.id);
    await expect(
      registrarFacturaDeOrden(orden.id, { folio: "F-9002", fecha: HOY }),
    ).rejects.toThrow(/ya tiene registrada/);
  });

  it("se rechaza sobre una orden recibida parcialmente", async () => {
    const orden = await ordenEmitida();
    await recibirOrden(orden.id, {
      lineas: [{ partidaId: orden.partidas[0].id, cantidad: 1 }],
    });
    await expect(
      registrarFacturaDeOrden(orden.id, { folio: "F-1", fecha: HOY }),
    ).rejects.toThrow("Solo se registra la factura de una orden recibida por completo.");
  });

  it("anular la factura cancela la cuenta y deja la orden sin factura; con pagos se rechaza", async () => {
    const orden = await ordenEmitida();
    await recibirTodo(orden);
    const { cuenta } = await registrarFacturaDeOrden(orden.id, {
      folio: "F-77",
      fecha: HOY,
    });
    const anulada = await anularFacturaDeOrden(orden.id);
    expect(anulada.cuentaPorPagarId).toBeUndefined();
    expect((await repoCuentasPorPagar.obtener(cuenta.id))?.cancelada).toBe(true);

    // De nuevo, con el mismo folio (la cuenta cancelada no lo ocupa), y ahora con un pago.
    const { cuenta: otra } = await registrarFacturaDeOrden(orden.id, {
      folio: "F-77",
      fecha: HOY,
    });
    await registrarPago({
      tipo: "PAGO",
      cuentaId: otra.id,
      monto: 100,
      fecha: HOY,
      metodo: "TRANSFERENCIA",
    });
    await expect(anularFacturaDeOrden(orden.id)).rejects.toThrow(/tiene pagos/);
    expect((await repoOrdenesCompra.obtener(orden.id))?.cuentaPorPagarId).toBe(otra.id);
  });

  it("con «Todas» recibir y facturar se rechazan antes de escribir", async () => {
    const orden = await ordenEmitida();
    prepararDatosDePrueba({ sucursalActivaId: null });
    const recepciones = (await repoRecepciones.listarTodas()).length;
    const cuentas = (await repoCuentasPorPagar.listarTodas()).length;
    const movimientos = (await repoMovimientosInventario.listarTodas()).length;
    await expect(recibirTodo(orden)).rejects.toThrow(
      "Selecciona una sucursal para operar.",
    );
    await expect(
      registrarFacturaDeOrden(orden.id, { folio: "F-1", fecha: HOY }),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
    expect((await repoRecepciones.listarTodas()).length).toBe(recepciones);
    expect((await repoCuentasPorPagar.listarTodas()).length).toBe(cuentas);
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(movimientos);
  });
});

describe("semilla enlazada", () => {
  it("hay exactamente una orden por cada cuenta por pagar de orden de compra, y sus entradas suman lo recibido", async () => {
    const ordenes = await repoOrdenesCompra.listarTodas();
    const entradas = semillaMovimientos(HOY).filter((m) => m.origen === "ORDEN_COMPRA");
    for (const cuenta of semillaCuentasPorPagar(HOY).filter(
      (c) => c.origen === "ORDEN_COMPRA",
    )) {
      const propias = ordenes.filter((o) => o.id === cuenta.origenId);
      expect(propias).toHaveLength(1);
      const [orden] = propias;
      expect(orden.proveedorId).toBe(cuenta.proveedorId);
      expect(orden.fecha).toBe(cuenta.fechaEmision);
      expect(totalesDeOrden(orden).subtotal).toBe(cuenta.subtotal);
      expect(orden.iva).toBe(cuenta.iva);
      expect(orden.sucursalId).toBe(cuenta.sucursalId);
      const recibido = sumar(orden.partidas.map((p) => p.cantidadRecibida));
      const entrado = sumar(
        entradas.filter((m) => m.origenId === orden.id).map((m) => m.cantidad),
      );
      expect(entrado).toBe(recibido);
    }
  });
});

describe("órdenes y requisiciones", () => {
  it("crearOrden tras la semilla devuelve un id nuevo, bien formado y que no repite ninguno", async () => {
    const sembradas = new Set((await repoOrdenesCompra.listarTodas()).map((o) => o.id));
    const almacen = (await repoAlmacenes.listar()).find((a) => a.activo && !a.proyectoId);
    const producto = (await repoProductos.listar()).find(
      (p) => p.inventariable && p.activo,
    );
    if (!almacen || !producto) throw new Error("Faltan datos sembrados.");
    const orden = await crearOrden({
      proveedorId: "prov-0002",
      almacenId: almacen.id,
      partidas: [
        {
          productoId: producto.id,
          descripcion: "",
          unidad: "PZA",
          cantidad: 3,
          costoUnitario: 50,
        },
      ],
    });
    expect(orden.id).toMatch(/^ord-\d{4}$/);
    expect(sembradas.has(orden.id)).toBe(false);
    expect(orden.folio).toMatch(/^OC-2026-\d{4}$/);
    expect(orden.partidas[0].descripcion).toBe(producto.descripcion);
    expect(orden.iva).toBe(24);
    expect(estadoDeOrden(orden)).toBe("EMITIDA");
  });

  it("una requisición pasa de borrador a ordenada y genera su orden", async () => {
    const producto = (await repoProductos.listar()).find(
      (p) => p.inventariable && p.activo,
    );
    const almacen = (await repoAlmacenes.listar()).find((a) => a.activo);
    if (!producto || !almacen) throw new Error("Faltan datos sembrados.");
    const requisicion = await crearRequisicion({
      fechaRequerida: "2026-12-20",
      partidas: [
        { productoId: producto.id, descripcion: "", unidad: "PZA", cantidad: 4 },
        { descripcion: "Lona para cubrir material", unidad: "PZA", cantidad: 2 },
      ],
    });
    expect(requisicion.estado).toBe("BORRADOR");
    expect(requisicion.folio).toMatch(/^REQ-2026-\d{4}$/);
    expect(requisicion.solicitanteId).toBe("usr-001");
    await editarRequisicion(requisicion.id, {
      fechaRequerida: "2026-12-21",
      partidas: requisicion.partidas,
    });
    await expect(aprobarRequisicion(requisicion.id)).rejects.toThrow(
      /No se puede aprobar/,
    );
    await solicitarRequisicion(requisicion.id);
    await expect(
      editarRequisicion(requisicion.id, {
        fechaRequerida: "2026-12-22",
        partidas: requisicion.partidas,
      }),
    ).rejects.toThrow(/borrador/);
    await aprobarRequisicion(requisicion.id);
    const orden = await generarOrden(requisicion.id, {
      proveedorId: "prov-0002",
      almacenId: almacen.id,
      costos: [100, 50],
    });
    const ordenada = await repoRequisiciones.obtener(requisicion.id);
    expect(ordenada?.estado).toBe("ORDENADA");
    expect(ordenada?.ordenId).toBe(orden.id);
    expect(ordenada?.transiciones.map((t) => t.accion)).toEqual([
      "SOLICITAR",
      "APROBAR",
      "ORDENAR",
    ]);
    expect(orden.requisicionId).toBe(requisicion.id);
    expect(totalesDeOrden(orden).subtotal).toBe(500);
  });

  it("rechazar exige motivo y una fecha requerida anterior se rechaza", async () => {
    await expect(
      crearRequisicion({
        fechaRequerida: "2026-12-01",
        partidas: [{ descripcion: "Algo", unidad: "PZA", cantidad: 1 }],
      }),
    ).rejects.toThrow(/fecha requerida/);
    const requisicion = await crearRequisicion({
      fechaRequerida: HOY,
      partidas: [{ descripcion: "Algo", unidad: "PZA", cantidad: 1 }],
    });
    await solicitarRequisicion(requisicion.id);
    await expect(rechazarRequisicion(requisicion.id, "  ")).rejects.toThrow(/motivo/);
    const rechazada = await rechazarRequisicion(requisicion.id, "No hay presupuesto");
    expect(rechazada.estado).toBe("RECHAZADA");
    expect(rechazada.motivoRechazo).toBe("No hay presupuesto");
  });
});
