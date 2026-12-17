import { beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import { repoAlmacenes, repoMovimientosInventario } from "@/modulos/inventario";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { totalesDeDocumento } from "../dominio/documentos";
import type { PartidaVenta } from "../dominio/tipos";
import { DIRECTOR_GENERAL, VENDEDOR_MATRIZ } from "./demo";
import { repoAutocotizaciones } from "./repositorios-aprobaciones";
import { repoCotizaciones, repoPedidos } from "./repositorios";
import { solicitarAprobacionDeCotizacion } from "./servicios-aprobacion";
import {
  cotizacionesRecotizables,
  disponibilidadPorProducto,
  guardarAutocotizacion,
  type EntradaAutocotizacion,
} from "./servicios-cotizador";

const ENTRADA: EntradaAutocotizacion = {
  clienteId: "cli-0001",
  baseId: "suc-001",
  tipoCambio: 18.5,
  tasaIva: 0.16,
  descuentoSolicitado: 3,
  lineas: [{ productoId: "prod-0025", cantidad: 10 }],
};

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: VENDEDOR_MATRIZ });
});

describe("guardar la autocotización", () => {
  it("crea la cotización en borrador con vigencia de 15 días y su ficha", async () => {
    const { cotizacion, ficha } = await guardarAutocotizacion(ENTRADA);
    expect(cotizacion).toMatchObject({
      estado: "BORRADOR",
      vendedorId: VENDEDOR_MATRIZ,
      fecha: "2026-12-07",
      vigencia: "2026-12-22",
    });
    expect(cotizacion.partidas[0]).toMatchObject({ precioUnitario: 1_775, descuento: 3 });
    expect(ficha).toMatchObject({
      cotizacionId: cotizacion.id,
      baseId: "suc-001",
      descuentoSolicitado: 3,
      sucursalId: cotizacion.sucursalId,
    });
  });

  it("con el Director, que no es vendedor, pide el vendedor", async () => {
    await conContextoDatos({ usuarioId: DIRECTOR_GENERAL }, async () => {
      await expect(guardarAutocotizacion(ENTRADA)).rejects.toThrow(/vendedor/);
      const { cotizacion } = await guardarAutocotizacion({
        ...ENTRADA,
        vendedorId: VENDEDOR_MATRIZ,
      });
      expect(cotizacion.vendedorId).toBe(VENDEDOR_MATRIZ);
    });
  });

  it("rechaza el tope, un paso que no es de medio punto, la cantidad 0 y sin líneas", async () => {
    await expect(
      guardarAutocotizacion({ ...ENTRADA, descuentoSolicitado: 20.5 }),
    ).rejects.toThrow(/20%/);
    await expect(
      guardarAutocotizacion({ ...ENTRADA, descuentoSolicitado: 5.01 }),
    ).rejects.toThrow(/pasos/);
    await expect(
      guardarAutocotizacion({
        ...ENTRADA,
        lineas: [{ productoId: "prod-0025", cantidad: 0 }],
      }),
    ).rejects.toThrow(/cantidad/);
    await expect(guardarAutocotizacion({ ...ENTRADA, lineas: [] })).rejects.toThrow(
      /al menos un producto/,
    );
  });

  it("rechaza un producto en dólares sin tipo de cambio", async () => {
    await expect(
      guardarAutocotizacion({
        ...ENTRADA,
        tipoCambio: 0,
        lineas: [{ productoId: "prod-0023", cantidad: 1 }],
      }),
    ).rejects.toThrow(/tipo de cambio/);
  });

  it("edita la cotización y su ficha, pero no con la autorización pendiente", async () => {
    const { cotizacion, ficha } = await guardarAutocotizacion(ENTRADA);
    const editada = await guardarAutocotizacion(
      { ...ENTRADA, descuentoSolicitado: 8 },
      cotizacion.id,
    );
    expect(editada.ficha.id).toBe(ficha.id);
    expect(editada.ficha.descuentoSolicitado).toBe(8);
    expect(await repoAutocotizaciones.listarTodas()).toHaveLength(1);

    await solicitarAprobacionDeCotizacion(cotizacion.id, "Cliente clave");
    await expect(
      guardarAutocotizacion({ ...ENTRADA, descuentoSolicitado: 2 }, cotizacion.id),
    ).rejects.toThrow(/cancela la solicitud para editar/);
  });
});

describe("disponibilidad en la sucursal que surte", () => {
  async function productoNuevo(): Promise<string> {
    const producto = await repoProductos.crear({
      clave: "PRB-001",
      descripcion: "Cemento de prueba",
      tipo: "PRODUCTO",
      unidad: "PZA",
      precioVenta: 100,
      costo: 70,
      moneda: "MXN",
      tasaIva: 0.16,
      inventariable: true,
      activo: true,
    });
    return producto.id;
  }

  async function pedidoAbierto(productoId: string, cantidad: number, sucursalId: string) {
    const partidas: PartidaVenta[] = [
      {
        productoId,
        descripcion: "Cemento de prueba",
        cantidad,
        unidad: "PZA",
        precioUnitario: 100,
        descuento: 0,
      },
    ];
    await repoPedidos.crear({
      folio: `PED-PRB-${sucursalId}`,
      fecha: "2026-12-07",
      vendedorId: VENDEDOR_MATRIZ,
      clienteId: "cli-0001",
      partidas,
      tasaIva: 0.16,
      ...totalesDeDocumento(partidas, 0.16),
      estado: "ABIERTO",
      sucursalId,
    });
  }

  it("520 en la base menos 260 de un pedido abierto deja 260; un pedido de otra sucursal no resta", async () => {
    const productoId = await productoNuevo();
    const general = (await repoAlmacenes.listarTodas()).find(
      (a) => a.sucursalId === "suc-001" && a.activo && !a.proyectoId,
    );
    expect(general).toBeDefined();
    if (!general) return;
    await repoMovimientosInventario.crear({
      tipo: "ENTRADA",
      origen: "MANUAL",
      productoId,
      almacenId: general.id,
      fecha: "2026-12-01",
      cantidad: 520,
      costoUnitario: 70,
      referencia: "ENT-PRB",
      registradoPor: VENDEDOR_MATRIZ,
      sucursalId: "suc-001",
    });
    await pedidoAbierto(productoId, 260, "suc-001");
    await pedidoAbierto(productoId, 100, "suc-002");

    const fila = (await disponibilidadPorProducto([productoId], "suc-001")).get(
      productoId,
    );
    expect(fila).toEqual({ enBase: 520, comprometidos: 260 });
    expect((fila?.enBase ?? 0) - (fila?.comprometidos ?? 0)).toBe(260);
  });

  it("un producto sin movimientos da cero", async () => {
    const productoId = await productoNuevo();
    expect(
      (await disponibilidadPorProducto([productoId], "suc-001")).get(productoId),
    ).toEqual({ enBase: 0, comprometidos: 0 });
  });
});

describe("recotizar desde el historial", () => {
  it("solo trae las del cliente, con sus partidas con producto y cuántas omitió", async () => {
    const { cotizacion } = await guardarAutocotizacion(ENTRADA);
    const conLibre = await repoCotizaciones.actualizar(cotizacion.id, {
      partidas: [
        ...cotizacion.partidas,
        {
          descripcion: "Flete especial",
          cantidad: 1,
          unidad: "SERVICIO",
          precioUnitario: 900,
          descuento: 0,
        },
      ],
    });
    const recotizables = await cotizacionesRecotizables("cli-0001");
    expect(recotizables.every((r) => r.cotizacion.clienteId === "cli-0001")).toBe(true);
    const propia = recotizables.find((r) => r.cotizacion.id === conLibre.id);
    expect(propia?.partidas).toHaveLength(1);
    expect(propia?.omitidas).toBe(1);
  });
});
