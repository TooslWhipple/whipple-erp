import { describe, expect, it } from "vitest";

import {
  CUENTAS_DE_SISTEMA,
  erroresDeCuenta,
  esAfectable,
  esCuentaDeSistema,
  puedeDesactivarse,
  puedeSerPadre,
  type CuentaPropuesta,
} from "./cuentas";
import type { CuentaContable, Poliza } from "./tipos";

const MOMENTO = "2026-01-01T10:00:00-06:00";

function cuenta(
  id: string,
  codigo: string,
  datos: Partial<CuentaContable> = {},
): CuentaContable {
  return {
    id,
    codigo,
    nombre: `Cuenta ${codigo}`,
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    rubro: "ACTIVO_CIRCULANTE",
    activa: true,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...datos,
  };
}

const EFECTIVO = cuenta("c-efectivo", "1100");
const BANCOS = cuenta("c-bancos", CUENTAS_DE_SISTEMA.BANCOS, { padreId: "c-efectivo" });
const CAJA = cuenta("c-caja", "1103", { padreId: "c-efectivo" });
const CAJA_CHICA = cuenta("c-caja-chica", "1105", { padreId: "c-efectivo" });
const PASIVO = cuenta("c-pasivo", "2100", {
  tipo: "PASIVO",
  naturaleza: "ACREEDORA",
  rubro: "PASIVO_CORTO_PLAZO",
});
const CATALOGO = [EFECTIVO, BANCOS, CAJA, CAJA_CHICA, PASIVO];

/** Póliza aplicada con un movimiento en la caja (solo en la sucursal 2). */
const POLIZAS: Poliza[] = [
  {
    id: "pol-1",
    sucursalId: "suc-002",
    folio: "D-2026-0001",
    tipo: "DIARIO",
    fecha: "2026-01-10",
    concepto: "Prueba",
    estado: "APLICADA",
    origen: "MANUAL",
    movimientos: [
      { cuentaId: "c-caja", cargo: 100, abono: 0 },
      { cuentaId: "c-bancos", cargo: 0, abono: 100 },
    ],
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  },
];

function propuesta(
  base: CuentaContable,
  cambios: Partial<CuentaPropuesta>,
): CuentaPropuesta {
  return {
    id: base.id,
    codigo: base.codigo,
    nombre: base.nombre,
    tipo: base.tipo,
    naturaleza: base.naturaleza,
    rubro: base.rubro,
    padreId: base.padreId,
    activa: base.activa,
    ...cambios,
  };
}

describe("esAfectable", () => {
  it("es verdadero solo con cuenta padre", () => {
    expect(esAfectable(CAJA, CATALOGO)).toBe(true);
    expect(esAfectable(EFECTIVO, CATALOGO)).toBe(false);
    expect(esAfectable(cuenta("x", "9", { padreId: "no-existe" }), CATALOGO)).toBe(false);
  });
});

describe("esCuentaDeSistema y puedeDesactivarse", () => {
  it("reconoce las cuentas de sistema por su código", () => {
    expect(esCuentaDeSistema(BANCOS)).toBe(true);
    expect(esCuentaDeSistema({ codigo: CUENTAS_DE_SISTEMA.CAJA })).toBe(true);
    expect(esCuentaDeSistema(CAJA)).toBe(false);
  });

  it("niega desactivar una cuenta de sistema", () => {
    const resultado = puedeDesactivarse(BANCOS, []);
    expect(resultado.puede).toBe(false);
    expect(resultado.puede ? "" : resultado.motivo).toMatch(/sistema/);
  });

  it("niega desactivar una cuenta con movimientos y permite una sin ellos", () => {
    const resultado = puedeDesactivarse(CAJA, POLIZAS);
    expect(resultado.puede).toBe(false);
    expect(resultado.puede ? "" : resultado.motivo).toMatch(/movimientos/);
    expect(puedeDesactivarse(CAJA_CHICA, POLIZAS).puede).toBe(true);
  });

  it("una póliza cancelada no cuenta como movimiento", () => {
    const canceladas = POLIZAS.map((poliza) => ({
      ...poliza,
      estado: "CANCELADA" as const,
    }));
    expect(puedeDesactivarse(CAJA, canceladas).puede).toBe(true);
  });
});

describe("erroresDeCuenta", () => {
  it("acepta una cuenta nueva válida", () => {
    const nueva: CuentaPropuesta = {
      codigo: "1106",
      nombre: "Fondo fijo",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      rubro: "ACTIVO_CIRCULANTE",
      padreId: "c-efectivo",
      activa: true,
    };
    expect(erroresDeCuenta(nueva, CATALOGO, POLIZAS)).toEqual([]);
  });

  it("rechaza un código repetido o no numérico", () => {
    expect(
      erroresDeCuenta(propuesta(CAJA_CHICA, { codigo: "1103" }), CATALOGO, POLIZAS),
    ).toContain("Ya hay una cuenta con el código 1103.");
    expect(
      erroresDeCuenta(propuesta(CAJA_CHICA, { codigo: "11A" }), CATALOGO, POLIZAS)[0],
    ).toMatch(/solo números/);
  });

  it("rechaza cambiar código, tipo o naturaleza de una cuenta de sistema", () => {
    for (const cambio of [
      { codigo: "1109" },
      { naturaleza: "ACREEDORA" as const },
      { tipo: "GASTO" as const, rubro: "RESULTADOS" as const },
    ]) {
      expect(erroresDeCuenta(propuesta(BANCOS, cambio), CATALOGO, [])).toContain(
        "Es una cuenta de sistema: no cambia su código, tipo ni naturaleza.",
      );
    }
  });

  it("rechaza cambiar tipo o naturaleza de una cuenta con movimientos en cualquier sucursal", () => {
    expect(
      erroresDeCuenta(propuesta(CAJA, { naturaleza: "ACREEDORA" }), CATALOGO, POLIZAS),
    ).toContain("Tiene movimientos: no cambia su tipo ni su naturaleza.");
    expect(
      erroresDeCuenta(propuesta(CAJA, { nombre: "Caja general" }), CATALOGO, POLIZAS),
    ).toEqual([]);
  });

  it("rechaza como padre una cuenta con movimientos, de sistema o que ya tiene padre", () => {
    const nueva = (padreId: string): CuentaPropuesta => ({
      codigo: "1199",
      nombre: "Nueva",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      rubro: "ACTIVO_CIRCULANTE",
      padreId,
      activa: true,
    });
    const conMovimientos = erroresDeCuenta(nueva("c-caja"), CATALOGO, POLIZAS);
    expect(conMovimientos).toContain(
      "La cuenta padre tiene movimientos: solo agrupa una cuenta sin movimientos.",
    );
    expect(conMovimientos).toContain(
      "La cuenta padre ya es subcuenta: el catálogo tiene solo dos niveles.",
    );
    expect(erroresDeCuenta(nueva("c-bancos"), CATALOGO, [])).toContain(
      "Una cuenta de sistema no agrupa subcuentas.",
    );
    expect(erroresDeCuenta(nueva("c-caja-chica"), CATALOGO, [])).toContain(
      "La cuenta padre ya es subcuenta: el catálogo tiene solo dos niveles.",
    );
  });

  it("rechaza un padre de otro tipo y un rubro que no es del tipo", () => {
    const errores = erroresDeCuenta(
      {
        codigo: "2199",
        nombre: "Acreedores",
        tipo: "PASIVO",
        naturaleza: "ACREEDORA",
        rubro: "ACTIVO_CIRCULANTE",
        padreId: "c-efectivo",
        activa: true,
      },
      CATALOGO,
      [],
    );
    expect(errores).toContain("La cuenta padre debe ser del mismo tipo.");
    expect(errores).toContain("El rubro no corresponde al tipo de la cuenta.");
  });

  it("no deja colgar de otra cuenta a una agrupadora con subcuentas", () => {
    expect(
      erroresDeCuenta(propuesta(EFECTIVO, { padreId: "c-pasivo" }), CATALOGO, []),
    ).toContain("Tiene subcuentas: no puede quedar bajo otra cuenta.");
  });

  it("no deja cambiar de tipo a una agrupadora con subcuentas", () => {
    expect(
      erroresDeCuenta(
        propuesta(EFECTIVO, { tipo: "GASTO", rubro: "RESULTADOS" }),
        CATALOGO,
        [],
      ),
    ).toContain("Tiene subcuentas: no cambia de tipo.");
    const sinSubcuentas = cuenta("c-sola", "1300");
    expect(
      erroresDeCuenta(
        propuesta(sinSubcuentas, { tipo: "GASTO", rubro: "RESULTADOS" }),
        [...CATALOGO, sinSubcuentas],
        [],
      ),
    ).toEqual([]);
  });
});

describe("puedeSerPadre", () => {
  it("acepta una agrupadora sin movimientos del mismo tipo", () => {
    expect(puedeSerPadre(EFECTIVO, { tipo: "ACTIVO" }, CATALOGO, POLIZAS)).toBe(true);
  });

  it("rechaza otro tipo, a sí misma, una subcuenta y una agrupadora para una cuenta con subcuentas", () => {
    expect(puedeSerPadre(EFECTIVO, { tipo: "PASIVO" }, CATALOGO, [])).toBe(false);
    expect(puedeSerPadre(PASIVO, { id: "c-pasivo", tipo: "PASIVO" }, CATALOGO, [])).toBe(
      false,
    );
    expect(puedeSerPadre(CAJA_CHICA, { tipo: "ACTIVO" }, CATALOGO, [])).toBe(false);
    expect(
      puedeSerPadre(
        cuenta("c-otra", "1400"),
        { id: "c-efectivo", tipo: "ACTIVO" },
        CATALOGO,
        [],
      ),
    ).toBe(false);
  });
});
