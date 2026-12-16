import { beforeEach, describe, expect, it } from "vitest";

import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { sumasPorCuenta } from "../dominio/balanza";
import { CUENTAS_DE_SISTEMA } from "../dominio/cuentas";
import { esSugerida } from "../dominio/sugeridas";
import { repoCuentasContables, repoPolizas } from "./repositorios";
import {
  MENSAJE_ELIGE_SUCURSAL,
  confirmarPolizaSugerida,
  descartarPolizaSugerida,
  ejecutarContabilidadAutomatica,
  proponerPolizaDeCuenta,
} from "./servicios-automaticas";

const HOY = "2026-12-07";

/** Lo que deja registrar un CFDI recibido del Buzón SAT: una cuenta por pagar de origen BUZON_SAT. */
async function registrarCfdiRecibido(): Promise<string> {
  const cuenta = await repoCuentasPorPagar.crear({
    folio: "CFDI-PRUEBA-1",
    descripcion: "Material eléctrico",
    fechaEmision: "2026-12-03",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "BUZON_SAT",
    uuidFiscal: "AAAA-PRUEBA",
    proveedorId: "prov-0001",
  });
  return cuenta.id;
}

async function venderEnElMes(): Promise<string> {
  const cuenta = await repoCuentasPorCobrar.crear({
    folio: "VENTA-PRUEBA-1",
    descripcion: "Venta",
    fechaEmision: "2026-12-04",
    subtotal: 2_000,
    iva: 320,
    total: 2_320,
    pagado: 0,
    saldo: 2_320,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-0001",
  });
  return cuenta.id;
}

async function polizasDe(origenId: string) {
  return (await repoPolizas.listarTodas()).filter(
    (poliza) => poliza.origenId === origenId,
  );
}

describe("servicios de contabilidad automática", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("proponer la póliza de un CFDI recibido deja un borrador CXP, y no dos", async () => {
    const cuentaId = await registrarCfdiRecibido();
    const sugerida = await proponerPolizaDeCuenta(cuentaId);
    expect(sugerida).toMatchObject({
      estado: "BORRADOR",
      origen: "AUTOMATICA",
      origenTipo: "CXP",
      origenId: cuentaId,
      sucursalId: "suc-001",
    });
    expect(await proponerPolizaDeCuenta(cuentaId)).toBeUndefined();
    expect(await polizasDe(cuentaId)).toHaveLength(1);
  });

  it("la tarea no aplica el borrador del CFDI y sí la póliza de una venta del mes", async () => {
    const cuentaId = await registrarCfdiRecibido();
    await proponerPolizaDeCuenta(cuentaId);
    const ventaId = await venderEnElMes();
    const resultado = await ejecutarContabilidadAutomatica();
    expect(resultado.generadas).toBeGreaterThan(0);
    const [delCfdi] = await polizasDe(cuentaId);
    expect(delCfdi.estado).toBe("BORRADOR");
    const [deLaVenta] = await polizasDe(ventaId);
    expect(deLaVenta).toMatchObject({ estado: "APLICADA", origenTipo: "CXC" });
  });

  it("confirmar el borrador lo aplica y suma al libro", async () => {
    const cuentaId = await registrarCfdiRecibido();
    const sugerida = await proponerPolizaDeCuenta(cuentaId);
    if (!sugerida) throw new Error("Debió sugerirse");
    const proveedores = (await repoCuentasContables.listar()).find(
      (cuenta) => cuenta.codigo === CUENTAS_DE_SISTEMA.PROVEEDORES,
    );
    const abonosAntes =
      sumasPorCuenta(await repoPolizas.listarTodas(), null, HOY).get(
        proveedores?.id ?? "",
      )?.abonos ?? 0;
    const aplicada = await confirmarPolizaSugerida(sugerida.id);
    expect(aplicada.estado).toBe("APLICADA");
    const abonosDespues =
      sumasPorCuenta(await repoPolizas.listarTodas(), null, HOY).get(
        proveedores?.id ?? "",
      )?.abonos ?? 0;
    expect(abonosDespues - abonosAntes).toBeCloseTo(1_160, 2);
  });

  it("una cuenta cancelada no se confirma", async () => {
    const cuentaId = await registrarCfdiRecibido();
    const sugerida = await proponerPolizaDeCuenta(cuentaId);
    if (!sugerida) throw new Error("Debió sugerirse");
    await repoCuentasPorPagar.actualizar(cuentaId, { cancelada: true });
    await expect(confirmarPolizaSugerida(sugerida.id)).rejects.toThrow("se canceló");
  });

  it("descartarlo lo cancela y la siguiente corrida lo vuelve a sugerir sin aplicarlo", async () => {
    const cuentaId = await registrarCfdiRecibido();
    const sugerida = await proponerPolizaDeCuenta(cuentaId);
    if (!sugerida) throw new Error("Debió sugerirse");
    expect((await descartarPolizaSugerida(sugerida.id)).estado).toBe("CANCELADA");
    const resultado = await ejecutarContabilidadAutomatica();
    expect(resultado.sugeridas).toBeGreaterThanOrEqual(1);
    const vigentes = (await polizasDe(cuentaId)).filter(
      (poliza) => poliza.estado !== "CANCELADA",
    );
    expect(vigentes).toHaveLength(1);
    expect(esSugerida(vigentes[0])).toBe(true);
  });

  it("con «Todas las sucursales» pide elegir una", async () => {
    const cuentaId = await registrarCfdiRecibido();
    await conContextoDatos({ sucursalActivaId: null }, async () => {
      await expect(proponerPolizaDeCuenta(cuentaId)).rejects.toThrow(
        MENSAJE_ELIGE_SUCURSAL,
      );
      await expect(ejecutarContabilidadAutomatica()).rejects.toThrow(
        MENSAJE_ELIGE_SUCURSAL,
      );
    });
  });
});

describe("CFDI sembrados por confirmar (paso 26)", () => {
  for (const fecha of [
    "2026-12-02",
    "2026-12-07",
    "2026-12-15",
    "2026-12-17",
    "2026-12-30",
    "2027-01-03",
  ]) {
    it(`${fecha}: la tarea deja al menos 3 pólizas por confirmar en la Matriz, sin aplicarlas`, async () => {
      prepararDatosDePrueba({
        hoy: fecha,
        ahora: `${fecha}T12:00:00-06:00`,
        sucursalActivaId: "suc-001",
      });
      const resultado = await ejecutarContabilidadAutomatica();
      expect(resultado.sugeridas).toBeGreaterThanOrEqual(3);
      const sugeridas = (await repoPolizas.listarTodas()).filter(esSugerida);
      expect(sugeridas.length).toBeGreaterThanOrEqual(3);
      for (const poliza of sugeridas) {
        expect(["CXC", "CXP"]).toContain(poliza.origenTipo);
        expect(poliza.estado).toBe("BORRADOR");
      }
      const otra = await ejecutarContabilidadAutomatica();
      expect(otra).toEqual({ sugeridas: 0, generadas: 0 });
      expect((await repoPolizas.listarTodas()).filter(esSugerida)).toHaveLength(
        sugeridas.length,
      );
    });
  }
});
