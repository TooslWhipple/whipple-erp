import { beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { existenciaDe, existencias } from "../dominio/existencias";
import type { Almacen } from "../dominio/tipos";
import { repoAlmacenes, repoMovimientosInventario } from "./repositorios";
import {
  desactivarAlmacen,
  guardarAlmacen,
  reactivarAlmacen,
  registrarAjuste,
  registrarEntrada,
  registrarEnvioEntreSucursales,
  registrarRecepcionEntreSucursales,
  registrarSalida,
  registrarSalidaDeVenta,
  traspasar,
} from "./servicios";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

async function almacenDe(sucursalId: string, deObra: boolean): Promise<Almacen> {
  const almacen = (await repoAlmacenes.listarTodas()).find(
    (a) => a.sucursalId === sucursalId && Boolean(a.proyectoId) === deObra,
  );
  if (!almacen) throw new Error("La semilla no trae ese almacén.");
  return almacen;
}

/** Un producto con existencia en el almacén general de la matriz. */
async function conExistencia(): Promise<{
  productoId: string;
  cantidad: number;
  almacen: Almacen;
}> {
  const almacen = await almacenDe("suc-001", false);
  const vigente = existencias(await repoMovimientosInventario.listar()).find(
    (e) => e.almacenId === almacen.id && e.cantidad >= 4,
  );
  if (!vigente) throw new Error("La semilla no trae existencias en la matriz.");
  return { productoId: vigente.productoId, cantidad: vigente.cantidad, almacen };
}

async function existenciaActual(productoId: string, almacenId: string) {
  return existenciaDe(
    await repoMovimientosInventario.listarTodas(),
    productoId,
    almacenId,
  );
}

describe("movimientos", () => {
  it("una entrada sube la existencia y lleva la fecha de hoy y la sucursal de su almacén", async () => {
    const almacen = await almacenDe("suc-001", false);
    const producto = (await repoProductos.listar()).find((p) => p.inventariable);
    if (!producto) throw new Error("Sin productos inventariables.");
    const antes = await existenciaActual(producto.id, almacen.id);
    const entrada = await registrarEntrada({
      productoId: producto.id,
      almacenId: almacen.id,
      cantidad: 10,
      costoUnitario: 100,
      origen: "MANUAL",
      referencia: "Nota 55",
    });
    expect(entrada.fecha).toBe(HOY);
    expect(entrada.sucursalId).toBe(almacen.sucursalId);
    expect(entrada.registradoPor).toBe("usr-001");
    const despues = await existenciaActual(producto.id, almacen.id);
    expect(despues.cantidad).toBe(antes.cantidad + 10);
  });

  it("rechaza una entrada de un producto que no es inventariable", async () => {
    const almacen = await almacenDe("suc-001", false);
    const servicio = (await repoProductos.listar()).find((p) => !p.inventariable);
    if (!servicio) throw new Error("Sin servicios en el catálogo.");
    await expect(
      registrarEntrada({
        productoId: servicio.id,
        almacenId: almacen.id,
        cantidad: 1,
        costoUnitario: 10,
        origen: "MANUAL",
        referencia: "X",
      }),
    ).rejects.toThrow(/no es inventariable/);
  });

  it("una salida sale al costo promedio y no puede pasar de lo disponible", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const antes = await existenciaActual(productoId, almacen.id);
    await expect(
      registrarSalida({ productoId, almacenId: almacen.id, cantidad: cantidad + 1 }),
    ).rejects.toThrow(/disponibles/);
    const salida = await registrarSalida({
      productoId,
      almacenId: almacen.id,
      cantidad: 1,
      proyectoId: "proy-0001",
    });
    expect(salida.costoUnitario).toBeCloseTo(antes.costoPromedio, 6);
    expect(salida.referencia).toMatch(/^SAL-2026-\d{4}$/);
    expect(salida.sucursalId).toBe(almacen.sucursalId);
  });

  it("un ajuste exige motivo; el de disminución se valida contra lo disponible", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    await expect(
      registrarAjuste({
        productoId,
        almacenId: almacen.id,
        sentido: "AUMENTO",
        cantidad: 1,
        motivo: " ",
      }),
    ).rejects.toThrow("Escribe el motivo del ajuste.");
    await expect(
      registrarAjuste({
        productoId,
        almacenId: almacen.id,
        sentido: "DISMINUCION",
        cantidad: cantidad + 1,
        motivo: "Merma",
      }),
    ).rejects.toThrow(/disponibles/);
    const ajuste = await registrarAjuste({
      productoId,
      almacenId: almacen.id,
      sentido: "DISMINUCION",
      cantidad: 1,
      motivo: "Merma",
    });
    expect(ajuste.tipo).toBe("SALIDA");
    expect(ajuste.origen).toBe("AJUSTE");
    expect((await existenciaActual(productoId, almacen.id)).cantidad).toBe(cantidad - 1);
  });

  it("un traspaso crea el par de movimientos y conserva la existencia total", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const obra = await almacenDe("suc-001", true);
    const antesObra = await existenciaActual(productoId, obra.id);
    const { salida, entrada } = await traspasar({
      productoId,
      almacenOrigenId: almacen.id,
      almacenDestinoId: obra.id,
      cantidad: 2,
    });
    expect(salida.referencia).toBe(entrada.referencia);
    expect(entrada.costoUnitario).toBe(salida.costoUnitario);
    expect(entrada.sucursalId).toBe(obra.sucursalId);
    expect((await existenciaActual(productoId, almacen.id)).cantidad).toBe(cantidad - 2);
    expect((await existenciaActual(productoId, obra.id)).cantidad).toBe(
      antesObra.cantidad + 2,
    );
  });

  it("un traspaso entre sucursales o al mismo almacén se rechaza", async () => {
    const { productoId, almacen } = await conExistencia();
    const otraSucursal = await almacenDe("suc-002", false);
    const antes = (await repoMovimientosInventario.listarTodas()).length;
    await expect(
      traspasar({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: otraSucursal.id,
        cantidad: 1,
      }),
    ).rejects.toThrow("Solo se traspasa entre almacenes de la misma sucursal.");
    await expect(
      traspasar({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: almacen.id,
        cantidad: 1,
      }),
    ).rejects.toThrow("Elige un almacén de destino distinto al de origen.");
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(antes);
  });

  it("con «Todas» un traspaso se rechaza antes de escribir", async () => {
    const { productoId, almacen } = await conExistencia();
    const obra = await almacenDe("suc-001", true);
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(
      traspasar({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: obra.id,
        cantidad: 1,
      }),
    ).rejects.toThrow("Selecciona una sucursal para operar.");
  });
});

describe("salida por venta", () => {
  it("una venta de 2 piezas baja la existencia con origen VENTA y el id de la factura", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const antes = await existenciaActual(productoId, almacen.id);
    const salida = await registrarSalidaDeVenta({
      productoId,
      almacenId: almacen.id,
      cantidad: 2,
      facturaId: "fac-0099",
      referencia: "VM VM-2026-0001",
    });
    expect(salida).toMatchObject({
      tipo: "SALIDA",
      origen: "VENTA",
      origenId: "fac-0099",
      referencia: "VM VM-2026-0001",
      sucursalId: almacen.sucursalId,
    });
    expect(salida.proyectoId).toBeUndefined();
    expect(salida.costoUnitario).toBeCloseTo(antes.costoPromedio, 6);
    expect((await existenciaActual(productoId, almacen.id)).cantidad).toBe(cantidad - 2);
  });

  it("vender más de lo que hay o un producto no inventariable se rechaza sin dejar movimiento", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const servicio = (await repoProductos.listar()).find((p) => !p.inventariable);
    if (!servicio) throw new Error("Sin servicios en el catálogo.");
    const antes = (await repoMovimientosInventario.listarTodas()).length;
    const venta = { almacenId: almacen.id, facturaId: "fac-1", referencia: "VM 1" };
    await expect(
      registrarSalidaDeVenta({ ...venta, productoId, cantidad: cantidad + 1 }),
    ).rejects.toThrow(ErrorDeNegocio);
    await expect(
      registrarSalidaDeVenta({ ...venta, productoId: servicio.id, cantidad: 1 }),
    ).rejects.toThrow(/no es inventariable/);
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(antes);
  });
});

describe("traspaso entre sucursales", () => {
  it("el envío baja el origen sin subir el destino hasta la recepción, que entra al mismo costo", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const guadalajara = await almacenDe("suc-002", false);
    const antesDestino = await existenciaActual(productoId, guadalajara.id);
    const enviadas = Math.min(5, cantidad);
    const envio = await registrarEnvioEntreSucursales({
      productoId,
      almacenOrigenId: almacen.id,
      almacenDestinoId: guadalajara.id,
      cantidad: enviadas,
      referencia: "TSU-2026-0001",
    });
    expect(envio).toMatchObject({
      tipo: "SALIDA",
      origen: "TRASPASO",
      almacenContraparteId: guadalajara.id,
      referencia: "TSU-2026-0001",
    });
    expect((await existenciaActual(productoId, almacen.id)).cantidad).toBe(
      cantidad - enviadas,
    );
    expect((await existenciaActual(productoId, guadalajara.id)).cantidad).toBe(
      antesDestino.cantidad,
    );

    const entrada = await conContextoDatos({ sucursalActivaId: "suc-002" }, () =>
      registrarRecepcionEntreSucursales({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: guadalajara.id,
        cantidad: enviadas,
        referencia: "TSU-2026-0001",
        costoUnitario: envio.costoUnitario,
      }),
    );
    expect(entrada).toMatchObject({
      tipo: "ENTRADA",
      origen: "TRASPASO",
      almacenContraparteId: almacen.id,
      referencia: "TSU-2026-0001",
      costoUnitario: envio.costoUnitario,
      sucursalId: "suc-002",
    });
    expect((await existenciaActual(productoId, guadalajara.id)).cantidad).toBe(
      antesDestino.cantidad + enviadas,
    );
  });

  it("un envío a la misma sucursal o una recepción fuera de la sucursal activa se rechazan", async () => {
    const { productoId, almacen } = await conExistencia();
    const obra = await almacenDe("suc-001", true);
    const guadalajara = await almacenDe("suc-002", false);
    const antes = (await repoMovimientosInventario.listarTodas()).length;
    await expect(
      registrarEnvioEntreSucursales({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: obra.id,
        cantidad: 1,
        referencia: "TSU-1",
      }),
    ).rejects.toThrow(/usa Traspasos entre almacenes/);
    await expect(
      registrarEnvioEntreSucursales({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: "alm-no-existe",
        cantidad: 1,
        referencia: "TSU-1",
      }),
    ).rejects.toThrow("No se encontró el almacén de destino.");
    await expect(
      registrarRecepcionEntreSucursales({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: guadalajara.id,
        cantidad: 1,
        referencia: "TSU-1",
        costoUnitario: 10,
      }),
    ).rejects.toThrow(/No se encontró el almacén/);
    expect((await repoMovimientosInventario.listarTodas()).length).toBe(antes);
  });

  it("un envío mayor a la existencia o a un destino inactivo se rechaza", async () => {
    const { productoId, cantidad, almacen } = await conExistencia();
    const guadalajara = await almacenDe("suc-002", false);
    await expect(
      registrarEnvioEntreSucursales({
        productoId,
        almacenOrigenId: almacen.id,
        almacenDestinoId: guadalajara.id,
        cantidad: cantidad + 1,
        referencia: "TSU-1",
      }),
    ).rejects.toThrow(/disponibles/);
    await conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
      const vacio = await guardarAlmacen({
        clave: "GDL-VACIO",
        nombre: "Vacío",
        ubicacion: "",
      });
      await desactivarAlmacen(vacio.id);
      await conContextoDatos({ sucursalActivaId: "suc-001" }, () =>
        expect(
          registrarEnvioEntreSucursales({
            productoId,
            almacenOrigenId: almacen.id,
            almacenDestinoId: vacio.id,
            cantidad: 1,
            referencia: "TSU-1",
          }),
        ).rejects.toThrow(/inactivo/),
      );
    });
  });
});

describe("almacenes", () => {
  it("desactivarAlmacen rechaza un almacén con existencias", async () => {
    const { almacen } = await conExistencia();
    await expect(desactivarAlmacen(almacen.id)).rejects.toThrow(/tiene existencias/);
  });

  it("un almacén nuevo sin existencias se desactiva y se reactiva", async () => {
    const almacen = await guardarAlmacen({
      clave: "alm-mty-09",
      nombre: "Patio de maniobras",
      ubicacion: "Apodaca",
    });
    expect(almacen.clave).toBe("ALM-MTY-09");
    expect(almacen.sucursalId).toBe("suc-001");
    expect((await desactivarAlmacen(almacen.id)).activo).toBe(false);
    expect((await reactivarAlmacen(almacen.id)).activo).toBe(true);
  });

  it("la clave del almacén no se repite", async () => {
    const existente = await almacenDe("suc-002", false);
    await expect(
      guardarAlmacen({
        clave: existente.clave.toLowerCase(),
        nombre: "Otro",
        ubicacion: "",
      }),
    ).rejects.toThrow(/Ya hay un almacén/);
  });

  it("un almacén de obra toma la sucursal de su proyecto", async () => {
    const almacen = await guardarAlmacen({
      clave: "ALM-OBRA-X",
      nombre: "Obra nueva",
      ubicacion: "",
      proyectoId: "proy-0001",
    });
    expect(almacen.proyectoId).toBe("proy-0001");
    expect(almacen.sucursalId).toBe("suc-001");
  });

  it("un almacén inactivo no recibe entradas", async () => {
    const almacen = await guardarAlmacen({
      clave: "TMP",
      nombre: "Temporal",
      ubicacion: "",
    });
    await desactivarAlmacen(almacen.id);
    const producto = (await repoProductos.listar()).find((p) => p.inventariable);
    await expect(
      registrarEntrada({
        productoId: producto?.id ?? "",
        almacenId: almacen.id,
        cantidad: 1,
        costoUnitario: 1,
        origen: "MANUAL",
        referencia: "X",
      }),
    ).rejects.toThrow(/inactivo/);
  });
});
