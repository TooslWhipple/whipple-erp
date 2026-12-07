import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import {
  alternarPermiso,
  alternarPermisosDeModulo,
  alternarRecurso,
  construirMatriz,
  inicioPerdido,
  nombreDeCopia,
  nombreEnUso,
  puedeEliminarse,
  rutasIniciales,
} from "./agregados";

const finanzas = MODULOS.find((m) => m.id === "finanzas")!;
const TODOS: IdModulo[] = MODULOS.map((m) => m.id);
const PAGOS_VER = "finanzas.pagos.ver";
const CXC = "finanzas.cuentas-por-cobrar";
const VENTAS_VER = "ventas.prospectos.ver";

describe("alternarPermiso", () => {
  it("marcar una acción agrega su ver", () => {
    const resultado = alternarPermiso([], `${CXC}.cobrar`, true);
    expect(resultado).toContain(`${CXC}.ver`);
    expect(resultado).toContain(`${CXC}.cobrar`);
  });

  it("desmarcar ver quita todas las acciones de ese recurso y solo de ese", () => {
    const permisos = [
      `${CXC}.ver`,
      `${CXC}.cobrar`,
      `${CXC}.crear`,
      PAGOS_VER,
      VENTAS_VER,
    ];
    const resultado = alternarPermiso(permisos, `${CXC}.ver`, false);
    expect(resultado.sort()).toEqual([PAGOS_VER, VENTAS_VER].sort());
  });

  it("desmarcar una acción distinta de ver conserva el ver", () => {
    const resultado = alternarPermiso(
      [`${CXC}.ver`, `${CXC}.cobrar`],
      `${CXC}.cobrar`,
      false,
    );
    expect(resultado).toEqual([`${CXC}.ver`]);
  });
});

describe("alternarRecurso y alternarPermisosDeModulo", () => {
  it("alternar un recurso de finanzas conserva un permiso de ventas ya presente", () => {
    const marcado = alternarRecurso([VENTAS_VER], finanzas, "cuentas-por-cobrar", true);
    expect(marcado).toContain(VENTAS_VER);
    expect(marcado).toContain(`${CXC}.cancelar`);
    const desmarcado = alternarRecurso(marcado, finanzas, "cuentas-por-cobrar", false);
    expect(desmarcado).toEqual([VENTAS_VER]);
  });

  it("marcar el módulo Finanzas agrega todos sus códigos y desmarcarlo no toca los de otros", () => {
    const marcado = alternarPermisosDeModulo([VENTAS_VER], finanzas, true);
    const totalFinanzas = finanzas.recursos.reduce((n, r) => n + r.acciones.length, 0);
    expect(marcado.filter((c) => c.startsWith("finanzas."))).toHaveLength(totalFinanzas);
    const desmarcado = alternarPermisosDeModulo(marcado, finanzas, false);
    expect(desmarcado).toEqual([VENTAS_VER]);
  });
});

describe("construirMatriz", () => {
  it("pinta solo los módulos activos y cuenta lo marcado", () => {
    const matriz = construirMatriz(MODULOS, ["finanzas"], [`${CXC}.ver`, VENTAS_VER]);
    expect(matriz.map((m) => m.id)).toEqual(["finanzas"]);
    expect(matriz[0].marcados).toBe(1);
    expect(matriz[0].acciones).toContain("pagar");
    const cxc = matriz[0].recursos.find((r) => r.id === "cuentas-por-cobrar");
    expect(cxc?.celdas.find((c) => c.accion === "ver")?.marcada).toBe(true);
  });
});

describe("rutasIniciales e inicioPerdido", () => {
  const permisos = [`${CXC}.ver`, VENTAS_VER];

  it("rutasIniciales excluye la pantalla de un módulo apagado", () => {
    const activos = TODOS.filter((id) => id !== "ventas");
    const rutas = rutasIniciales(permisos, MODULOS, activos).map((r) => r.ruta);
    expect(rutas).toContain("/finanzas/cuentas-por-cobrar");
    expect(rutas).not.toContain("/ventas/prospectos");
  });

  it("inicioPerdido es verdadero si se quitó el ver de la ruta inicial", () => {
    expect(inicioPerdido("/finanzas/cuentas-por-cobrar", [VENTAS_VER])).toBe(true);
  });

  it("inicioPerdido es falso si la ruta conserva su ver, es de un módulo apagado o está vacía", () => {
    expect(inicioPerdido("/finanzas/cuentas-por-cobrar", permisos)).toBe(false);
    expect(inicioPerdido("/ventas/prospectos", permisos)).toBe(false);
    expect(inicioPerdido("", [])).toBe(false);
  });
});

describe("nombres de rol", () => {
  const roles = [
    { id: "r1", nombre: "Finanzas" },
    { id: "r2", nombre: "Compras" },
  ];

  it("nombreEnUso detecta un nombre repetido con otras mayúsculas sin contar al propio rol", () => {
    expect(nombreEnUso("  finanzas ", roles)).toBe(true);
    expect(nombreEnUso("FINANZAS", roles, "r1")).toBe(false);
    expect(nombreEnUso("Ventas", roles)).toBe(false);
  });

  it("nombreDeCopia da Copia de X y numera si ya existe", () => {
    expect(nombreDeCopia("Finanzas", roles)).toBe("Copia de Finanzas");
    const conCopia = [...roles, { id: "r3", nombre: "Copia de Finanzas" }];
    expect(nombreDeCopia("Finanzas", conCopia)).toBe("Copia de Finanzas 2");
    const conDos = [...conCopia, { id: "r4", nombre: "Copia de Finanzas 2" }];
    expect(nombreDeCopia("Finanzas", conDos)).toBe("Copia de Finanzas 3");
  });
});

describe("puedeEliminarse", () => {
  it("niega un rol de sistema", () => {
    expect(puedeEliminarse({ id: "r1", deSistema: true }, []).permitido).toBe(false);
  });

  it("niega un rol con usuarios aunque estén inactivos y dice cuántos", () => {
    const veredicto = puedeEliminarse({ id: "r1", deSistema: false }, [
      { rolId: "r1" },
      { rolId: "r1" },
      { rolId: "r2" },
    ]);
    expect(veredicto.permitido).toBe(false);
    if (!veredicto.permitido) {
      expect(veredicto.motivo).toContain("2 usuarios");
    }
  });

  it("permite un rol propio sin usuarios", () => {
    expect(
      puedeEliminarse({ id: "r1", deSistema: false }, [{ rolId: "r2" }]).permitido,
    ).toBe(true);
  });
});
