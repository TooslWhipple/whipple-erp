import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoPolizas } from "@/modulos/contabilidad";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { mesDe, sumarMeses } from "@/nucleo/fechas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import { repoLotesDeSincronizacion } from "./repositorios";
import {
  configuracionDeIntegracion,
  guardarConfiguracion,
  sincronizar,
} from "./servicios";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => prepararDatosDePrueba());
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

function mesAnterior(): string {
  return mesDe(sumarMeses(contextoDatos().hoy, -1));
}

describe("sincronizar pólizas", () => {
  it("guarda un lote con su sucursal y la fecha de hoy, y el CSV empieza con los encabezados del destino", async () => {
    const { lote, nombreArchivo, csv } = await sincronizar({
      entidad: "POLIZAS",
      periodo: mesAnterior(),
      automatica: false,
    });
    expect(lote.enviados).toBeGreaterThan(0);
    expect(lote).toMatchObject({
      destino: "SAP_BUSINESS_ONE",
      entidad: "POLIZAS",
      sucursalId: "suc-001",
      fecha: "2026-12-07",
      automatico: false,
      usuarioId: "usr-001",
    });
    expect(csv.startsWith("JdtNum,RefDate,Memo,AccountCode,Debit,Credit,Ref1")).toBe(
      true,
    );
    expect(nombreArchivo).toBe("sap_business_one-polizas-2026-11.csv");
    expect(await repoLotesDeSincronizacion.obtener(lote.id)).toBeDefined();
  });

  it("una borrador y una cancelada del mes no cambian los enviados ni los rechazados", async () => {
    const antes = await sincronizar({
      entidad: "POLIZAS",
      periodo: mesAnterior(),
      automatica: false,
    });
    const base = (await repoPolizas.listar()).find((p) => p.estado === "APLICADA");
    expect(base).toBeDefined();
    if (!base) return;
    for (const estado of ["BORRADOR", "CANCELADA"] as const) {
      await repoPolizas.crear({ ...base, estado, fecha: `${mesAnterior()}-10` });
    }
    const despues = await sincronizar({
      entidad: "POLIZAS",
      periodo: mesAnterior(),
      automatica: false,
    });
    expect(despues.lote.enviados).toBe(antes.lote.enviados);
    expect(despues.lote.rechazados).toBe(antes.lote.rechazados);
  });

  it("sin periodo se rechaza", async () => {
    await expect(sincronizar({ entidad: "POLIZAS", automatica: false })).rejects.toThrow(
      "Elige el mes de las pólizas.",
    );
  });

  it("con la sucursal «Todas» se rechaza con su motivo", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(
      sincronizar({ entidad: "POLIZAS", periodo: mesAnterior(), automatica: false }),
    ).rejects.toThrow("Elige una sucursal para exportar pólizas");
  });

  it("con Contabilidad apagada se rechaza con su motivo", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((id) => id !== "contabilidad"),
    });
    await expect(
      sincronizar({ entidad: "POLIZAS", periodo: mesAnterior(), automatica: false }),
    ).rejects.toThrow("Para exportar pólizas, prende Contabilidad");
  });

  it("un mes sin pólizas da SIN_DATOS", async () => {
    const { lote } = await sincronizar({
      entidad: "POLIZAS",
      periodo: "2019-01",
      automatica: false,
    });
    expect(lote).toMatchObject({ enviados: 0, rechazados: 0, estado: "SIN_DATOS" });
  });
});

describe("sincronizar clientes y proveedores", () => {
  it("manda los activos de la empresa, sin periodo ni sucursal en el lote, y el automático queda a nombre del sistema", async () => {
    const { lote, csv } = await sincronizar({ entidad: "CLIENTES", automatica: true });
    expect(lote.enviados + lote.rechazados).toBeGreaterThan(0);
    expect(lote.periodo).toBeUndefined();
    expect(lote.sucursalId).toBeUndefined();
    expect(lote).toMatchObject({ automatico: true, usuarioId: "sistema" });
    expect(csv.startsWith("CardCode,CardName,CardType")).toBe(true);
  });
});

describe("configuración", () => {
  it("guardar una configuración sin entidades se rechaza y con entidades se conserva", async () => {
    await expect(
      guardarConfiguracion({ destino: "ODOO", entidadesActivas: [], automatica: false }),
    ).rejects.toThrow("Marca al menos una entidad para sincronizar.");
    await guardarConfiguracion({
      destino: "ODOO",
      entidadesActivas: ["CLIENTES"],
      automatica: true,
    });
    expect(await configuracionDeIntegracion()).toMatchObject({
      destino: "ODOO",
      entidadesActivas: ["CLIENTES"],
      automatica: true,
    });
  });
});
