import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { repoFacturasSat } from "@/modulos/finanzas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";

import { HOY, unCfdi } from "../dominio/fixtures";
import { cargarContextoFiscal } from "./fiscal";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

async function tamanos(): Promise<number[]> {
  const colecciones = await Promise.all([
    repoFacturasSat.listarTodas(),
    repoProveedores.listarTodas(),
    repoClientes.listarTodas(),
    repoEmpresas.listarTodas(),
  ]);
  return colecciones.map((filas) => filas.length);
}

describe("cargarContextoFiscal", () => {
  it("con las semillas trae CFDI, lo recibido del mes y recibidas sin registrar", async () => {
    const { hoy, buzon, faltantes } = await cargarContextoFiscal();
    expect(hoy).toBe(HOY);
    expect(faltantes).toEqual([]);
    expect(buzon?.cfdi.length).toBeGreaterThan(0);
    expect(buzon?.resumen.recibido).toBeGreaterThan(0);
    expect(buzon?.resumen.ivaAcreditable).toBeGreaterThan(0);
    expect(buzon?.anomalias.some((a) => a.severidad === "BAJA")).toBe(true);
  });

  it("una recibida de un RFC sin alta sale como anomalía MEDIA", async () => {
    const [empresa] = await repoEmpresas.listarTodas();
    const { tipo, folio, fecha, concepto, subtotal, iva, total, moneda } = unCfdi();
    const creada = await repoFacturasSat.crear({
      tipo,
      folio,
      fecha,
      concepto,
      subtotal,
      iva,
      total,
      moneda,
      uuid: "sin-alta-0001",
      rfcEmisor: "ZZZ010101ZZ9",
      nombreEmisor: "Proveedor sin alta",
      rfcReceptor: empresa.rfc,
      nombreReceptor: empresa.razonSocial,
      estado: "NUEVA",
    });
    const { buzon } = await cargarContextoFiscal();
    expect(
      buzon?.anomalias
        .filter((a) => a.facturaId === creada.id)
        .map((a) => [a.regla, a.severidad]),
    ).toEqual([["EMISOR_SIN_ALTA", "MEDIA"]]);
  });

  it("no cambia el tamaño de ninguna colección", async () => {
    const antes = await tamanos();
    await cargarContextoFiscal();
    expect(await tamanos()).toEqual(antes);
  });

  it("con Buzón SAT apagado no trae nada y lo anota", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((id) => id !== "buzon-sat"),
    });
    expect(await cargarContextoFiscal()).toEqual({ hoy: HOY, faltantes: ["buzon-sat"] });
  });
});
