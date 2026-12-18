import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoInversionistas, repoMovimientosDeCapital } from "./repositorios";
import { leerDatosDelPortalInversionista } from "./lectura";

const HOY = "2026-12-07";

describe("lectura del portal de inversionistas", () => {
  beforeEach(() => {
    prepararDatosDePrueba({ hoy: HOY });
  });

  it("inv-0001 no ve movimientos de otro inversionista", async () => {
    const datos = await leerDatosDelPortalInversionista("inv-0001", HOY);
    expect(datos.movimientos.length).toBeGreaterThan(0);
    expect(datos.movimientos.every((m) => m.inversionistaId === "inv-0001")).toBe(true);
    const todos = await repoMovimientosDeCapital.listarTodas();
    expect(todos.some((m) => m.inversionistaId !== "inv-0001")).toBe(true);
  });

  it("un id que no existe lanza ErrorDeNegocio", async () => {
    await expect(leerDatosDelPortalInversionista("inv-9999", HOY)).rejects.toBeInstanceOf(
      ErrorDeNegocio,
    );
  });

  it("los fondos devueltos son solo aquellos donde tiene compromiso", async () => {
    const datos = await leerDatosDelPortalInversionista("inv-0001", HOY);
    const idsDeCompromisos = new Set(datos.compromisos.map((c) => c.fondoId));
    expect(datos.fondos.map((f) => f.id).sort()).toEqual([...idsDeCompromisos].sort());
    expect(datos.fondos).toHaveLength(2);
    expect(datos.reportes.every((r) => idsDeCompromisos.has(r.fondoId))).toBe(true);
  });

  it("con un hoy anterior deja fuera los movimientos y reportes posteriores y conserva los anteriores", async () => {
    const antes = "2025-12-07";
    const datos = await leerDatosDelPortalInversionista("inv-0001", antes);
    expect(datos.movimientos.length).toBeGreaterThan(0);
    expect(datos.movimientos.every((m) => m.fecha <= antes)).toBe(true);
    expect(datos.reportes.length).toBeGreaterThan(0);
    expect(datos.reportes.every((r) => r.fechaDeCorte <= antes)).toBe(true);
    const completo = await leerDatosDelPortalInversionista("inv-0001", HOY);
    expect(datos.movimientos.length).toBeLessThan(completo.movimientos.length);
  });

  it("lo aportado por el fondo no tiene huecos, no decrece y deja fuera lo posterior a hoy", async () => {
    const antes = "2025-12-07";
    const datos = await leerDatosDelPortalInversionista("inv-0001", antes);
    for (const acumulado of Object.values(datos.aportadoDelFondo)) {
      const claves = Object.keys(acumulado).sort();
      expect(claves.length).toBeGreaterThan(0);
      expect(claves[claves.length - 1]).toBe("2025-T4");
      claves.forEach((clave, i) => {
        if (i > 0) {
          expect(acumulado[clave]).toBeGreaterThanOrEqual(acumulado[claves[i - 1]]);
          const [anio, trimestre] = clave.split("-T").map(Number);
          const [anioPrevio, trimestrePrevio] = claves[i - 1].split("-T").map(Number);
          expect(anio * 4 + trimestre - (anioPrevio * 4 + trimestrePrevio)).toBe(1);
        }
      });
    }
    const todos = await repoMovimientosDeCapital.listarTodas();
    const aportadoHastaAntes = todos
      .filter(
        (m) => m.fondoId === "fon-0001" && m.tipo === "APORTACION" && m.fecha <= antes,
      )
      .reduce((total, m) => total + m.monto, 0);
    expect(datos.aportadoDelFondo["fon-0001"]["2025-T4"]).toBe(aportadoHastaAntes);
  });

  it("un inversionista desactivado lanza ErrorDeNegocio", async () => {
    await repoInversionistas.actualizar("inv-0001", { activo: false });
    await expect(leerDatosDelPortalInversionista("inv-0001", HOY)).rejects.toBeInstanceOf(
      ErrorDeNegocio,
    );
  });
});
