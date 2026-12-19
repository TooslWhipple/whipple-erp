import { describe, expect, it } from "vitest";

import { anioDe } from "@/nucleo/fechas";

import {
  contratoPorVencer,
  contratoVigenteDe,
  contratosPorLocal,
  ocupacion,
  rangoDePlaza,
} from "../dominio/ocupacion";
import { heredarRegla } from "../dominio/precios";
import { MARGEN_AJUSTADO, margenSobreMinimo } from "../dominio/rentas";
import { ENLACES_DEMO } from "./enlaces-demo";
import {
  MESES_DE_OCUPACION,
  semillaInmuebles,
  semillaOcupacionMensual,
} from "./semillas";

const HOY = "2026-12-13";
const SUCURSALES = ["suc-001", "suc-002"];

describe("semilla de inmuebles", () => {
  const { plazas, locales, contratos, cambios } = semillaInmuebles(HOY);
  const plazaDe = new Map(plazas.map((p) => [p.id, p]));
  const localDe = new Map(locales.map((l) => [l.id, l]));
  const porLocal = contratosPorLocal(contratos);
  const vigenteDe = (localId: string) => contratoVigenteDe(localId, contratos, HOY);

  /** Margen de la renta sobre el mínimo de cada local rentado, con su sucursal y plaza. */
  const margenes = locales.flatMap((local) => {
    const vigente = vigenteDe(local.id);
    return local.estatus === "OCUPADO" && vigente
      ? [
          {
            local,
            margen: margenSobreMinimo(vigente.rentaMensual, local.precioMinimo),
          },
        ]
      : [];
  });

  it("es determinista, cabe en el tope de filas y no repite ids", () => {
    expect(semillaInmuebles(HOY)).toEqual(semillaInmuebles(HOY));
    for (const coleccion of [plazas, locales, contratos, cambios]) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
      expect(new Set(coleccion.map((fila) => fila.id)).size).toBe(coleccion.length);
    }
  });

  it("siembra 12 plazas (10 en operación) y de 280 a 300 locales", () => {
    expect(plazas).toHaveLength(12);
    expect(plazas.filter((p) => p.estatus === "EN_OPERACION")).toHaveLength(10);
    expect(locales.length).toBeGreaterThanOrEqual(280);
    expect(locales.length).toBeLessThanOrEqual(300);
  });

  it("la plaza protagonista tiene dos plantas y está en suc-001", () => {
    const protagonista = plazas.find((p) => p.plantas.length === 2);
    expect(protagonista?.sucursalId).toBe("suc-001");
    const plantas = new Set(
      locales.filter((l) => l.plazaId === protagonista?.id).map((l) => l.plantaId),
    );
    expect(plantas.size).toBe(2);
  });

  it.each(SUCURSALES)(
    "%s tiene plazas en al menos dos rangos de ocupación",
    (sucursal) => {
      const rangos = new Set(
        plazas
          .filter((p) => p.sucursalId === sucursal && p.estatus === "EN_OPERACION")
          .map((p) =>
            rangoDePlaza(
              p,
              locales.filter((l) => l.plazaId === p.id),
            ),
          ),
      );
      expect(rangos.size).toBeGreaterThanOrEqual(2);
    },
  );

  it.each(SUCURSALES)(
    "%s tiene márgenes distintos entre plazas, locales ajustados y bajo el mínimo",
    (sucursal) => {
      const deSucursal = margenes.filter((m) => m.local.sucursalId === sucursal);
      const promedioPorPlaza = new Map<string, number[]>();
      for (const { local, margen } of deSucursal) {
        promedioPorPlaza.set(local.plazaId, [
          ...(promedioPorPlaza.get(local.plazaId) ?? []),
          margen,
        ]);
      }
      const promedios = [...promedioPorPlaza.values()].map(
        (lista) => lista.reduce((s, m) => s + m, 0) / lista.length,
      );
      expect(Math.max(...promedios) - Math.min(...promedios)).toBeGreaterThan(0.04);
      expect(deSucursal.some((m) => m.margen < MARGEN_AJUSTADO)).toBe(true);
      expect(deSucursal.some((m) => m.margen < 0)).toBe(true);
    },
  );

  it("el margen promedio por plaza varía entre 2% y 12%", () => {
    const porPlaza = new Map<string, number[]>();
    for (const { local, margen } of margenes) {
      porPlaza.set(local.plazaId, [...(porPlaza.get(local.plazaId) ?? []), margen]);
    }
    for (const lista of porPlaza.values()) {
      const promedio = lista.reduce((s, m) => s + m, 0) / lista.length;
      expect(promedio).toBeGreaterThanOrEqual(0.02);
      expect(promedio).toBeLessThanOrEqual(0.12);
    }
  });

  it.each(SUCURSALES)(
    "%s tiene contratos por vencer y al menos 3 cambios pendientes",
    (sucursal) => {
      const porVencer = contratos.filter(
        (c) =>
          c.sucursalId === sucursal &&
          contratoPorVencer(c, porLocal.get(c.localId) ?? [], HOY),
      );
      expect(porVencer.length).toBeGreaterThan(0);
      expect(
        cambios.filter((c) => c.sucursalId === sucursal && c.estado === "PENDIENTE")
          .length,
      ).toBeGreaterThanOrEqual(3);
    },
  );

  it("los únicos locales en cotización son los de los contratos en firma", () => {
    const enCotizacion = locales
      .filter((l) => l.estatus === "EN_COTIZACION")
      .map((l) => l.id);
    const enFirma = contratos
      .filter((c) => c.estado === "EN_FIRMA")
      .map((c) => c.localId);
    expect(enCotizacion.toSorted()).toEqual(enFirma.toSorted());
    expect(enFirma).toHaveLength(3);
  });

  it("cada enlace apunta a un local con el estatus esperado y a su contrato", () => {
    for (const enlace of ENLACES_DEMO) {
      expect(localDe.get(enlace.localId)?.estatus).toBe(
        enlace.estado === "EN_FIRMA" ? "EN_COTIZACION" : "OCUPADO",
      );
      expect(contratos.find((c) => c.id === enlace.contratoId)).toMatchObject({
        localId: enlace.localId,
        estado: enlace.estado,
        cotizacionId: enlace.cotizacionId,
      });
    }
  });

  it("cada local ocupado tiene exactamente un contrato vigente con su mismo cliente", () => {
    for (const local of locales.filter((l) => l.estatus === "OCUPADO")) {
      const vigentes = (porLocal.get(local.id) ?? []).filter(
        (c) => c.estado === "VIGENTE" && c.inicio <= HOY,
      );
      expect(vigentes, local.id).toHaveLength(1);
      expect(vigentes[0].clienteId).toBe(local.clienteId);
    }
  });

  it("contratos y cambios llevan la sucursal de la plaza de su local", () => {
    for (const fila of [...contratos, ...cambios]) {
      const local = localDe.get(fila.localId);
      expect(local, fila.id).toBeDefined();
      expect(fila.sucursalId).toBe(plazaDe.get(local?.plazaId ?? "")?.sucursalId);
    }
    for (const local of locales) {
      expect(local.sucursalId).toBe(plazaDe.get(local.plazaId)?.sucursalId);
    }
  });

  it("la regla de cada local que hereda es la de su plaza con su propio cuándo", () => {
    for (const local of locales.filter((l) => l.origenRegla === "HEREDADA")) {
      const plaza = plazaDe.get(local.plazaId);
      expect(plaza).toBeDefined();
      if (plaza)
        expect(local.regla).toEqual(heredarRegla(local.regla, plaza.reglaDefault));
    }
  });

  it("los locales sin contrato vigente tienen su cambio del año, salvo unos 10", () => {
    const anio = anioDe(HOY);
    const conCambio = new Set(
      cambios.filter((c) => c.anio === anio).map((c) => c.localId),
    );
    const sinContrato = locales.filter((l) => vigenteDe(l.id) === undefined);
    const sinCambio = sinContrato.filter((l) => !conCambio.has(l.id));
    expect(sinCambio).toHaveLength(10);
  });

  it("folios de contrato con el formato CTR-AAAA-NNNN sin repetir", () => {
    expect(contratos.every((c) => /^CTR-\d{4}-\d{4}$/.test(c.folio))).toBe(true);
    expect(new Set(contratos.map((c) => c.folio)).size).toBe(contratos.length);
  });

  it("la lista nunca queda bajo el mínimo", () => {
    expect(locales.every((l) => l.precioVigente >= l.precioMinimo)).toBe(true);
  });
});

describe.each(["2026-01-02", HOY, "2027-08-30"])(
  "histórico de ocupación con hoy %s",
  (hoy) => {
    const { plazas, locales } = semillaInmuebles(hoy);
    const historico = semillaOcupacionMensual(hoy);

    it("trae 12 meses por plaza, dentro del tope de filas y con ids únicos", () => {
      expect(historico.length).toBe(plazas.length * MESES_DE_OCUPACION);
      expect(historico.length).toBeLessThanOrEqual(300);
      expect(new Set(historico.map((f) => f.id)).size).toBe(historico.length);
      for (const plaza of plazas) {
        const meses = historico.filter((f) => f.plazaId === plaza.id).map((f) => f.mes);
        expect(meses).toHaveLength(MESES_DE_OCUPACION);
        expect(new Set(meses).size).toBe(MESES_DE_OCUPACION);
        expect(meses).toEqual(meses.toSorted());
      }
    });

    it("el último mes es el actual y cuadra con la ocupación de hoy", () => {
      for (const plaza of plazas) {
        const suyos = locales.filter((l) => l.plazaId === plaza.id);
        const ultimo = historico.filter((f) => f.plazaId === plaza.id).at(-1);
        expect(ultimo?.mes).toBe(hoy.slice(0, 7));
        expect(ultimo?.sucursalId).toBe(plaza.sucursalId);
        expect(ultimo?.locales).toBe(suyos.length);
        expect((ultimo?.ocupados ?? 0) / suyos.length).toBeCloseTo(ocupacion(suyos), 10);
      }
    });

    it("ningún mes tiene más ocupados que locales y la serie no es plana", () => {
      for (const fila of historico) {
        expect(fila.ocupados).toBeGreaterThanOrEqual(0);
        expect(fila.ocupados).toBeLessThanOrEqual(fila.locales);
      }
      const enOperacion = plazas.filter((p) => p.estatus === "EN_OPERACION");
      const conCambios = enOperacion.filter(
        (p) =>
          new Set(historico.filter((f) => f.plazaId === p.id).map((f) => f.ocupados))
            .size > 1,
      );
      expect(conCambios.length).toBeGreaterThan(enOperacion.length / 2);
    });
  },
);
