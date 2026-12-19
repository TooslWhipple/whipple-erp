import { beforeEach, describe, expect, it } from "vitest";

import {
  esComponente,
  repoActivos,
  repoIngresos,
  repoSedes,
  repoTiposDeEquipo,
  tarifaDeActivo,
} from "@/modulos/mantenimiento";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoServicios } from "./repositorio";

/*
 * Los ids de equipo de `demo.ts` se escriben a mano para que la semilla de
 * servicios no importe `mantenimiento` (decisión 9): esta prueba los ata a la
 * semilla de activos. Si falla porque cambió esa semilla, se corrige `demo.ts`.
 */

describe("servicios sembrados contra la semilla de mantenimiento", () => {
  beforeEach(() => {
    prepararDatosDePrueba();
  });

  it("cada equipo existe, es de la sucursal del servicio y no es una pieza suelta", async () => {
    const [servicios, activos] = await Promise.all([
      repoServicios.listarTodas(),
      repoActivos.listarTodas(),
    ]);
    const porId = new Map(activos.map((a) => [a.id, a]));
    for (const servicio of servicios) {
      for (const activoId of servicio.activoIds) {
        const activo = porId.get(activoId);
        expect(activo, `${servicio.folio}: ${activoId}`).toBeDefined();
        expect(activo?.sucursalId, `${servicio.folio}: ${activoId}`).toBe(
          servicio.sucursalId,
        );
        expect(activo && esComponente(activo), `${servicio.folio}: ${activoId}`).toBe(
          false,
        );
      }
    }
    const ligados = servicios.flatMap((s) => s.activoIds);
    expect(new Set(ligados).size, "un equipo no se liga a dos servicios").toBe(
      ligados.length,
    );
  });

  it("al menos cuatro equipos ligados tienen un ingreso abierto en un taller", async () => {
    const [servicios, ingresos] = await Promise.all([
      repoServicios.listarTodas(),
      repoIngresos.listarTodas(),
    ]);
    const abiertos = new Set(
      ingresos.filter((i) => i.fechaSalida === undefined).map((i) => i.activoId),
    );
    const detenidos = servicios.filter((s) => s.activoIds.some((id) => abiertos.has(id)));
    expect(detenidos.length).toBeGreaterThanOrEqual(4);
  });

  it("la zona de cada servicio es una zona de sede de su sucursal", async () => {
    const [servicios, sedes] = await Promise.all([
      repoServicios.listarTodas(),
      repoSedes.listarTodas(),
    ]);
    for (const servicio of servicios) {
      const zonas = sedes
        .filter((s) => s.sucursalId === servicio.sucursalId)
        .map((s) => s.zona);
      expect(zonas, servicio.folio).toContain(servicio.zona);
    }
  });

  it("hay equipo disponible con tarifa sin ligar a ningún servicio", async () => {
    const [servicios, activos, tipos] = await Promise.all([
      repoServicios.listarTodas(),
      repoActivos.listarTodas(),
      repoTiposDeEquipo.listarTodas(),
    ]);
    const ligados = new Set(servicios.flatMap((s) => s.activoIds));
    expect(
      activos.some(
        (a) =>
          a.estatus === "DISPONIBLE" &&
          tarifaDeActivo(a, tipos) > 0 &&
          !ligados.has(a.id),
      ),
    ).toBe(true);
  });
});
