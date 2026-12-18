import { describe, expect, it } from "vitest";

import { semillaRoles, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { Rol, Sucursal, Usuario } from "@/nucleo/sesion/tipos";

import {
  IDS_ROLES_LIGADOS_A_UNA_ENTIDAD,
  correoEnUso,
  filtrarUsuarios,
  puedeActivarse,
  puedeCambiarRol,
  puedeDesactivarse,
  rolesSeleccionables,
  type ContextoUsuarios,
} from "./agregados";

const MOMENTO = "2026-12-07T08:00:00";
const HOY = "2026-12-07";

function rol(id: string, deSistema: boolean): Rol {
  return {
    id,
    nombre: id,
    descripcion: "",
    alcance: "GLOBAL",
    deSistema,
    permisos: [],
    rutaInicial: "",
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

function usuario(id: string, rolId: string, extra: Partial<Usuario> = {}): Usuario {
  return {
    id,
    nombre: id,
    correo: `${id}@empresa.com`,
    cargo: "",
    rolId,
    sucursalId: "suc-001",
    activo: true,
    esVendedor: false,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
    ...extra,
  };
}

function sucursal(id: string, activa: boolean): Sucursal {
  return {
    id,
    empresaId: "emp-001",
    codigo: id,
    nombre: id,
    ciudad: "",
    activa,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

const ROLES = [
  rol("rol-admin", true),
  rol("rol-director", true),
  rol("rol-vendedor", false),
];

function contexto(usuarios: Usuario[], usuarioSesionId = "u-sesion"): ContextoUsuarios {
  return { usuarios, roles: ROLES, usuarioSesionId };
}

describe("puedeDesactivarse", () => {
  const admin = usuario("u-admin", "rol-admin");
  const sesion = usuario("u-sesion", "rol-vendedor");

  it("niega al usuario de la sesión", () => {
    const veredicto = puedeDesactivarse(sesion, contexto([sesion, admin]));
    expect(veredicto.permitido).toBe(false);
  });

  it("niega al último activo con rol de sistema", () => {
    const veredicto = puedeDesactivarse(admin, contexto([sesion, admin]));
    expect(veredicto.permitido).toBe(false);
  });

  it("permite si queda otro activo con rol de sistema", () => {
    const otro = usuario("u-otro", "rol-director");
    expect(puedeDesactivarse(admin, contexto([sesion, admin, otro])).permitido).toBe(
      true,
    );
  });

  it("no cuenta como respaldo a un usuario de sistema inactivo", () => {
    const inactivo = usuario("u-otro", "rol-director", { activo: false });
    expect(puedeDesactivarse(admin, contexto([sesion, admin, inactivo])).permitido).toBe(
      false,
    );
  });
});

describe("puedeCambiarRol", () => {
  const admin = usuario("u-admin", "rol-admin");
  const sesion = usuario("u-sesion", "rol-admin");

  it("niega cambiar el rol propio", () => {
    expect(
      puedeCambiarRol(sesion, "rol-vendedor", contexto([sesion, admin])).permitido,
    ).toBe(false);
  });

  it("niega quitar el rol de sistema al último activo", () => {
    const vendedor = usuario("u-sesion", "rol-vendedor");
    expect(
      puedeCambiarRol(admin, "rol-vendedor", contexto([vendedor, admin])).permitido,
    ).toBe(false);
  });

  it("permite cambiar de un rol de sistema a otro y conservar el mismo rol", () => {
    const vendedor = usuario("u-sesion", "rol-vendedor");
    const ctx = contexto([vendedor, admin]);
    expect(puedeCambiarRol(admin, "rol-director", ctx).permitido).toBe(true);
    expect(
      puedeCambiarRol(sesion, "rol-admin", contexto([sesion, admin])).permitido,
    ).toBe(true);
  });

  it("permite quitar el rol de sistema si queda otro activo", () => {
    const vendedor = usuario("u-sesion", "rol-vendedor");
    const otro = usuario("u-otro", "rol-director");
    expect(
      puedeCambiarRol(admin, "rol-vendedor", contexto([vendedor, admin, otro])).permitido,
    ).toBe(true);
  });
});

describe("puedeActivarse", () => {
  it("niega a un usuario de una sucursal inactiva", () => {
    const inactivo = usuario("u-1", "rol-vendedor", {
      activo: false,
      sucursalId: "suc-002",
    });
    const sucursales = [sucursal("suc-001", true), sucursal("suc-002", false)];
    expect(puedeActivarse(inactivo, sucursales).permitido).toBe(false);
  });

  it("permite si la sucursal está activa", () => {
    const inactivo = usuario("u-1", "rol-vendedor", { activo: false });
    expect(puedeActivarse(inactivo, [sucursal("suc-001", true)]).permitido).toBe(true);
  });
});

describe("correoEnUso", () => {
  const usuarios = [usuario("u-1", "rol-vendedor"), usuario("u-2", "rol-vendedor")];

  it("detecta un correo repetido con otras mayúsculas y espacios", () => {
    expect(correoEnUso("  U-1@Empresa.COM ", usuarios)).toBe(true);
  });

  it("no cuenta al propio usuario", () => {
    expect(correoEnUso("u-1@empresa.com", usuarios, "u-1")).toBe(false);
  });

  it("acepta un correo nuevo", () => {
    expect(correoEnUso("nuevo@empresa.com", usuarios)).toBe(false);
  });
});

describe("filtrarUsuarios", () => {
  const usuarios = [
    usuario("u-1", "rol-vendedor"),
    usuario("u-2", "rol-vendedor", { activo: false }),
    usuario("u-3", "rol-admin"),
  ];

  it("combina rol y estado", () => {
    const resultado = filtrarUsuarios(usuarios, {
      rolId: "rol-vendedor",
      estado: "activos",
    });
    expect(resultado.map((u) => u.id)).toEqual(["u-1"]);
  });

  it("sin filtros devuelve todos", () => {
    expect(filtrarUsuarios(usuarios, {})).toHaveLength(3);
  });

  it("filtra solo por estado", () => {
    expect(filtrarUsuarios(usuarios, { estado: "inactivos" }).map((u) => u.id)).toEqual([
      "u-2",
    ]);
  });
});

describe("rolesSeleccionables", () => {
  const roles = semillaRoles(HOY);

  it("en el alta no ofrece el rol contratista, el proveedor, el cliente del portal, el inversionista ni el paciente", () => {
    const ids = rolesSeleccionables(roles).map((r) => r.id);
    expect(ids).not.toContain("rol-contratista");
    expect(ids).not.toContain("rol-proveedor");
    expect(ids).not.toContain("rol-cliente-portal");
    expect(ids).not.toContain("rol-inversionista");
    expect(ids).not.toContain("rol-paciente");
    expect(ids).toHaveLength(roles.length - 5);
  });

  it("al editar conserva el rol que el usuario ya tiene", () => {
    const ids = rolesSeleccionables(roles, "rol-proveedor").map((r) => r.id);
    expect(ids).toContain("rol-proveedor");
    expect(ids).not.toContain("rol-contratista");
  });

  it("cubre exactamente los roles de la semilla cuyos usuarios tienen proveedor, cliente, inversionista o paciente ligado", () => {
    const conEntidad = new Set(
      semillaUsuarios(HOY)
        .filter(
          (u) =>
            u.proveedorId !== undefined ||
            u.clienteId !== undefined ||
            u.inversionistaId !== undefined ||
            u.pacienteId !== undefined,
        )
        .map((u) => u.rolId),
    );
    expect([...conEntidad].sort()).toEqual([...IDS_ROLES_LIGADOS_A_UNA_ENTIDAD].sort());
  });
});
