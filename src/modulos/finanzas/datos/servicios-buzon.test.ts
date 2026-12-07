import { beforeEach, describe, expect, it } from "vitest";

import { repoProveedores } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { semillaEmpresas } from "@/nucleo/sesion/semilla";

import { terceroDeFactura } from "../dominio/buzon";
import type { FacturaSat } from "../dominio/tipos";
import { repoCuentasPorPagar, repoFacturasSat } from "./repositorios";
import {
  MENSAJE_ALTA_CLIENTE,
  MENSAJE_PIDE_ALTA_PROVEEDOR,
  MENSAJE_PROVEEDOR_INACTIVO,
  darDeAltaProveedorDeFactura,
  descartarFacturaSat,
  registrarFacturaSat,
  sincronizarBuzon,
} from "./servicios-buzon";
import { cancelarCuenta } from "./servicios";

const HOY = "2026-12-07";

beforeEach(() => {
  prepararDatosDePrueba();
});

/** Una recibida nueva cuyo emisor está activo en el catálogo. */
async function recibidaDeProveedorActivo(): Promise<FacturaSat> {
  const [facturas, proveedores] = await Promise.all([
    repoFacturasSat.listarTodas(),
    repoProveedores.listarTodas(),
  ]);
  const factura = facturas.find(
    (f) =>
      f.estado === "NUEVA" &&
      f.tipo === "RECIBIDA" &&
      terceroDeFactura(f, proveedores, [])?.activo === true,
  );
  if (!factura)
    throw new Error("La semilla no trae una recibida nueva de un proveedor activo.");
  return factura;
}

describe("sincronizarBuzon", () => {
  it("agrega facturas nuevas sin repetir UUID", async () => {
    const antes = await repoFacturasSat.listarTodas();
    const nuevas = await sincronizarBuzon();
    expect(nuevas.length).toBeGreaterThanOrEqual(3);
    expect(nuevas.every((f) => f.estado === "NUEVA" && f.creadoEn.startsWith(HOY))).toBe(
      true,
    );
    await sincronizarBuzon();
    const despues = await repoFacturasSat.listarTodas();
    expect(despues.length).toBeGreaterThan(antes.length + nuevas.length - 1);
    expect(new Set(despues.map((f) => f.uuid)).size).toBe(despues.length);
    expect(new Set(despues.map((f) => f.folio)).size).toBe(despues.length);
  });
});

describe("registrarFacturaSat", () => {
  it("una recibida crea una cuenta por pagar con origen BUZON_SAT, el mismo total y el folio de la factura", async () => {
    const factura = await recibidaDeProveedorActivo();
    const cuenta = await registrarFacturaSat(factura.id, {});
    expect(cuenta).toMatchObject({
      origen: "BUZON_SAT",
      total: factura.total,
      folio: factura.folio,
      uuidFiscal: factura.uuid,
      origenId: factura.id,
      sucursalId: "suc-001",
    });
    expect("proveedorId" in cuenta).toBe(true);
    expect(await repoFacturasSat.obtener(factura.id)).toMatchObject({
      estado: "REGISTRADA",
      cuentaId: cuenta.id,
    });
    expect(await repoCuentasPorPagar.obtener(cuenta.id)).toBeDefined();
  });

  it("registrar la misma factura otra vez se rechaza", async () => {
    const factura = await recibidaDeProveedorActivo();
    await registrarFacturaSat(factura.id, {});
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow("ya se registró");
  });

  it("al cancelar su cuenta la factura vuelve a NUEVA y se puede registrar otra vez", async () => {
    const factura = await recibidaDeProveedorActivo();
    const cuenta = await registrarFacturaSat(factura.id, {});
    await cancelarCuenta("PAGAR", cuenta.id);
    const otra = await registrarFacturaSat(factura.id, {});
    expect(otra.id).not.toBe(cuenta.id);
  });

  it("con un proveedor inactivo se rechaza con su mensaje", async () => {
    const factura = await recibidaDeProveedorActivo();
    const proveedor = terceroDeFactura(factura, await repoProveedores.listarTodas(), []);
    await repoProveedores.actualizar(proveedor?.id ?? "", { activo: false });
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow(
      MENSAJE_PROVEEDOR_INACTIVO,
    );
  });

  it("una emitida a un cliente que no existe se rechaza con su mensaje", async () => {
    const empresa = semillaEmpresas(HOY)[0];
    const factura = await repoFacturasSat.crear({
      tipo: "EMITIDA",
      uuid: "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE",
      serie: "B",
      folio: "B-2026-0999",
      fecha: HOY,
      rfcEmisor: empresa.rfc,
      nombreEmisor: empresa.razonSocial,
      rfcReceptor: "ZZZ010101ZZ9",
      nombreReceptor: "Cliente que no existe",
      concepto: "Servicio",
      subtotal: 100,
      iva: 16,
      total: 116,
      moneda: "MXN",
      estado: "NUEVA",
    });
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow(
      MENSAJE_ALTA_CLIENTE,
    );
  });

  it("una recibida de un RFC sin alta pide darlo de alta; tras el alta se registra", async () => {
    const empresa = semillaEmpresas(HOY)[0];
    const factura = await repoFacturasSat.crear({
      tipo: "RECIBIDA",
      uuid: "11111111-2222-4333-8444-555555555555",
      serie: "R",
      folio: "R-2026-0999",
      fecha: HOY,
      rfcEmisor: "NUE200101AB1",
      nombreEmisor: "Proveedor Nuevo, S.A. de C.V.",
      rfcReceptor: empresa.rfc,
      nombreReceptor: empresa.razonSocial,
      concepto: "Material",
      subtotal: 1000,
      iva: 160,
      total: 1160,
      moneda: "MXN",
      estado: "NUEVA",
    });
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow(
      MENSAJE_PIDE_ALTA_PROVEEDOR,
    );
    const proveedor = await darDeAltaProveedorDeFactura(factura.id);
    expect(proveedor).toMatchObject({
      diasCredito: 30,
      esContratista: false,
      activo: true,
    });
    await expect(darDeAltaProveedorDeFactura(factura.id)).rejects.toThrow(
      "Ya hay un proveedor",
    );
    const cuenta = await registrarFacturaSat(factura.id, {});
    expect(cuenta).toMatchObject({ total: 1160, fechaVencimiento: "2027-01-06" });
  });

  it("con «Todas» las sucursales no se registra", async () => {
    const factura = await recibidaDeProveedorActivo();
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow(
      "Selecciona una sucursal",
    );
  });
});

describe("descartarFacturaSat", () => {
  it("la deja fuera de las pendientes", async () => {
    const factura = await recibidaDeProveedorActivo();
    await descartarFacturaSat(factura.id);
    const pendientes = (await repoFacturasSat.listarTodas()).filter(
      (f) => f.estado === "NUEVA",
    );
    expect(pendientes.some((f) => f.id === factura.id)).toBe(false);
    await expect(descartarFacturaSat(factura.id)).rejects.toThrow("Solo se descarta");
    await expect(registrarFacturaSat(factura.id, {})).rejects.toThrow(
      "ya se registró o se descartó",
    );
  });
});
