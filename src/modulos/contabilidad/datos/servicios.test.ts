import { beforeEach, describe, expect, it } from "vitest";

import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { CUENTAS_DE_SISTEMA } from "../dominio/cuentas";
import type { CuentaContable } from "../dominio/tipos";
import {
  repoCuentasContables,
  repoCumplimientos,
  repoObligaciones,
  repoPolizas,
} from "./repositorios";
import {
  aplicarPoliza,
  cancelarPoliza,
  generarPolizasDelMes,
  guardarCuentaContable,
  guardarObligacion,
  guardarPoliza,
  marcarPresentada,
} from "./servicios";

/** Subcuenta que no es de sistema y que la semilla de pólizas no mueve. */
const CODIGO_DEUDORES_DIVERSOS = "1202";

async function cuentaDe(codigo: string): Promise<CuentaContable> {
  const cuenta = (await repoCuentasContables.listar()).find((c) => c.codigo === codigo);
  if (!cuenta) throw new Error(`Falta la cuenta ${codigo}`);
  return cuenta;
}

async function nuevaCuentaPorCobrar(): Promise<void> {
  await repoCuentasPorCobrar.crear({
    folio: "PRUEBA-1",
    descripcion: "Venta de prueba",
    fechaEmision: "2026-12-03",
    subtotal: 1_000,
    iva: 160,
    total: 1_160,
    pagado: 0,
    saldo: 1_160,
    moneda: "MXN",
    cancelada: false,
    origen: "MANUAL",
    clienteId: "cli-0001",
  });
}

describe("servicios de contabilidad", () => {
  beforeEach(() => prepararDatosDePrueba());

  describe("generarPolizasDelMes", () => {
    it("rechaza un mes sembrado o uno futuro", async () => {
      await expect(generarPolizasDelMes("2026-11")).rejects.toThrow(ErrorDeNegocio);
      await expect(generarPolizasDelMes("2027-01")).rejects.toThrow(ErrorDeNegocio);
    });

    it("rechaza generar con la sucursal «Todas»", async () => {
      prepararDatosDePrueba({ sucursalActivaId: null });
      await expect(generarPolizasDelMes("2026-12")).rejects.toThrow(
        "Selecciona una sucursal para operar.",
      );
    });

    it("genera las del mes de la sucursal activa y no duplica al repetir", async () => {
      await nuevaCuentaPorCobrar();
      const primera = await generarPolizasDelMes("2026-12");
      expect(primera.creadas).toBeGreaterThanOrEqual(1);
      const automaticas = (await repoPolizas.listarTodas()).filter(
        (poliza) => poliza.origen === "AUTOMATICA",
      );
      expect(automaticas).toHaveLength(primera.creadas);
      expect(automaticas.every((poliza) => poliza.sucursalId === "suc-001")).toBe(true);
      expect(automaticas.every((poliza) => poliza.estado === "APLICADA")).toBe(true);
      expect(new Set(automaticas.map((poliza) => poliza.folio)).size).toBe(
        automaticas.length,
      );

      const segunda = await generarPolizasDelMes("2026-12");
      expect(segunda.creadas).toBe(0);
      expect(
        (await repoPolizas.listarTodas()).filter(
          (poliza) => poliza.origen === "AUTOMATICA",
        ),
      ).toHaveLength(primera.creadas);
    });
  });

  describe("pólizas manuales", () => {
    it("un borrador descuadrado se guarda pero no se aplica", async () => {
      const caja = await cuentaDe(CUENTAS_DE_SISTEMA.CAJA);
      const bancos = await cuentaDe(CUENTAS_DE_SISTEMA.BANCOS);
      const borrador = await guardarPoliza({
        tipo: "DIARIO",
        fecha: "2026-12-05",
        concepto: "Traspaso a caja",
        movimientos: [
          { cuentaId: caja.id, cargo: 500, abono: 0 },
          { cuentaId: bancos.id, cargo: 0, abono: 300 },
        ],
      });
      expect(borrador.estado).toBe("BORRADOR");
      expect(borrador.folio).toMatch(/^D-2026-\d{4}$/);
      await expect(aplicarPoliza(borrador.id)).rejects.toThrow(
        "Los cargos y los abonos no suman lo mismo.",
      );

      const corregida = await guardarPoliza({
        id: borrador.id,
        tipo: "DIARIO",
        fecha: "2026-12-05",
        concepto: "Traspaso a caja",
        movimientos: [
          { cuentaId: caja.id, cargo: 500, abono: 0 },
          { cuentaId: bancos.id, cargo: 0, abono: 500 },
        ],
      });
      expect((await aplicarPoliza(corregida.id)).estado).toBe("APLICADA");
      await expect(
        guardarPoliza({ ...corregida, movimientos: corregida.movimientos }),
      ).rejects.toThrow("Solo se edita una póliza en borrador");
    });

    it("rechaza guardar un borrador con una cuenta agrupadora", async () => {
      const agrupadora = (await repoCuentasContables.listar()).find((c) => !c.padreId);
      await expect(
        guardarPoliza({
          tipo: "DIARIO",
          fecha: "2026-12-05",
          concepto: "Mal",
          movimientos: [{ cuentaId: agrupadora?.id ?? "", cargo: 10, abono: 0 }],
        }),
      ).rejects.toThrow(/agrupadora/);
    });

    it("se puede cancelar un borrador", async () => {
      const caja = await cuentaDe(CUENTAS_DE_SISTEMA.CAJA);
      const borrador = await guardarPoliza({
        tipo: "EGRESO",
        fecha: "2026-12-05",
        concepto: "Capturada por error",
        movimientos: [{ cuentaId: caja.id, cargo: 10, abono: 0 }],
      });
      expect((await cancelarPoliza(borrador.id)).estado).toBe("CANCELADA");
      await expect(cancelarPoliza(borrador.id)).rejects.toThrow("ya está cancelada");
    });
  });

  describe("guardarCuentaContable", () => {
    it("una cuenta con movimientos solo en otra sucursal tampoco cambia de tipo", async () => {
      const deudores = await cuentaDe(CODIGO_DEUDORES_DIVERSOS);
      const bancos = await cuentaDe(CUENTAS_DE_SISTEMA.BANCOS);
      await repoPolizas.crear({
        sucursalId: "suc-002",
        folio: "D-2026-9999",
        tipo: "DIARIO",
        fecha: "2026-12-02",
        concepto: "En Guadalajara",
        estado: "APLICADA",
        origen: "MANUAL",
        movimientos: [
          { cuentaId: deudores.id, cargo: 100, abono: 0 },
          { cuentaId: bancos.id, cargo: 0, abono: 100 },
        ],
      });
      await expect(
        guardarCuentaContable({ ...deudores, naturaleza: "ACREEDORA" }),
      ).rejects.toThrow("Tiene movimientos: no cambia su tipo ni su naturaleza.");
      await expect(guardarCuentaContable({ ...deudores, activa: false })).rejects.toThrow(
        /movimientos/,
      );
    });

    it("no desactiva una cuenta de sistema y crea una subcuenta válida", async () => {
      const bancos = await cuentaDe(CUENTAS_DE_SISTEMA.BANCOS);
      await expect(guardarCuentaContable({ ...bancos, activa: false })).rejects.toThrow(
        /sistema/,
      );
      const nueva = await guardarCuentaContable({
        codigo: "1104",
        nombre: "Inversiones a la vista",
        tipo: "ACTIVO",
        naturaleza: "DEUDORA",
        rubro: "ACTIVO_CIRCULANTE",
        padreId: bancos.padreId,
        activa: true,
      });
      expect(nueva.id).toMatch(/^cta-/);
      await expect(
        guardarCuentaContable({ ...nueva, id: undefined, nombre: "Otra" }),
      ).rejects.toThrow("Ya hay una cuenta con el código 1104.");
    });
  });

  describe("cumplimiento", () => {
    it("marcarPresentada crea el cumplimiento y luego lo actualiza", async () => {
      const obligacion = await guardarObligacion({
        nombre: "Prueba mensual",
        periodicidad: "MENSUAL",
        diaLimite: 17,
        diasGracia: 0,
        responsableId: "usr-005",
      });
      const creado = await marcarPresentada(
        obligacion.id,
        "2026-11",
        "2026-12-05",
        "ACU-1",
      );
      expect(creado).toMatchObject({ periodo: "2026-11", folioAcuse: "ACU-1" });
      const actualizado = await marcarPresentada(obligacion.id, "2026-11", "2026-12-06");
      expect(actualizado.id).toBe(creado.id);
      expect(actualizado.fechaPresentacion).toBe("2026-12-06");
      const propios = (await repoCumplimientos.listarTodas()).filter(
        (c) => c.obligacionId === obligacion.id,
      );
      expect(propios).toHaveLength(1);
    });

    it("una obligación anual exige su mes límite", async () => {
      await expect(
        guardarObligacion({
          nombre: "Anual",
          periodicidad: "ANUAL",
          diaLimite: 31,
          diasGracia: 0,
          responsableId: "usr-005",
        }),
      ).rejects.toThrow("Elige el mes límite");
      const anual = await guardarObligacion({
        nombre: "Anual",
        periodicidad: "ANUAL",
        diaLimite: 31,
        diasGracia: 0,
        responsableId: "usr-005",
        mesLimite: 3,
      });
      expect((await repoObligaciones.obtener(anual.id))?.mesLimite).toBe(3);
    });
  });
});
