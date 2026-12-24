import { beforeEach, describe, expect, it } from "vitest";

import { semillaRoles, semillaUsuarios } from "./semilla";
import { storeSesion } from "./store";
import {
  PERMISO_VISTA_DE_PORTALES,
  PORTALES_EXTERNOS,
  titularDePortal,
  type PortalExterno,
} from "./titular-de-portal";

const HOY = "2026-12-07";
const usuarios = semillaUsuarios(HOY);
const roles = semillaRoles(HOY);
const PORTALES = Object.keys(PORTALES_EXTERNOS) as PortalExterno[];

function sesionDe(usuarioId: string) {
  const usuario = usuarios.find((u) => u.id === usuarioId);
  return { usuario, rol: roles.find((r) => r.id === usuario?.rolId) };
}

function titular(portal: PortalExterno, usuarioId: string, elegidoId?: string) {
  return titularDePortal(portal, sesionDe(usuarioId), elegidoId, usuarios, roles);
}

describe("titularDePortal", () => {
  it("solo Dirección y Administración supervisan los portales", () => {
    const conPermiso = roles.filter((r) =>
      r.permisos.includes(PERMISO_VISTA_DE_PORTALES),
    );
    expect(conPermiso.map((r) => r.id)).toEqual(["rol-director", "rol-admin"]);
  });

  it("la administradora abre cada portal como el titular de su cuenta de demostración", () => {
    expect(PORTALES.map((portal) => [portal, titular(portal, "usr-002")])).toEqual([
      ["proveedor", { titularId: "prov-0004", supervisa: true }],
      ["contratista", { titularId: "prov-0001", supervisa: true }],
      ["cliente", { titularId: "cli-0002", supervisa: true }],
      ["inversionista", { titularId: "inv-0001", supervisa: true }],
      ["paciente", { titularId: "pac-0001", supervisa: true }],
    ]);
  });

  it("quien supervisa ve al titular que elige", () => {
    expect(titular("proveedor", "usr-002", "prov-0009")).toEqual({
      titularId: "prov-0009",
      supervisa: true,
    });
  });

  it("un usuario externo ve solo lo suyo, aunque haya otro elegido", () => {
    expect(titular("proveedor", "usr-016", "prov-0009")).toEqual({
      titularId: "prov-0004",
      supervisa: false,
    });
    expect(titular("cliente", "usr-018", "cli-0009").titularId).toBe("cli-0002");
  });

  it("sin liga y sin permiso no hay titular, ni con uno elegido", () => {
    for (const portal of PORTALES) {
      expect(titular(portal, "usr-009", "x-1")).toEqual({
        titularId: undefined,
        supervisa: false,
      });
    }
  });

  it("sin cuentas activas del portal no hay titular por omisión", () => {
    const inactivos = usuarios.map((u) => ({ ...u, activo: false }));
    expect(
      titularDePortal("cliente", sesionDe("usr-002"), undefined, inactivos, roles),
    ).toEqual({ titularId: undefined, supervisa: true });
  });
});

describe("titulares elegidos de la sesión", () => {
  beforeEach(() => storeSesion.getState().limpiar());

  it("cada portal recuerda el suyo y al cambiar de usuario o salir se olvidan", () => {
    const { elegirTitular, fijarSesion, limpiar } = storeSesion.getState();
    fijarSesion("usr-002", "suc-001");
    elegirTitular("proveedor", "prov-0009");
    elegirTitular("contratista", "prov-0002");
    expect(storeSesion.getState().titularesElegidos).toEqual({
      proveedor: "prov-0009",
      contratista: "prov-0002",
    });
    fijarSesion("usr-001", "suc-001");
    expect(storeSesion.getState().titularesElegidos).toEqual({});
    elegirTitular("cliente", "cli-0003");
    limpiar();
    expect(storeSesion.getState().titularesElegidos).toEqual({});
  });
});
