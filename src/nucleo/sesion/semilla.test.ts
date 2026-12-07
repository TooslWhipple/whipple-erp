import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

import { todosLosPermisos } from "../modulos/rutas";
import {
  IDS_SUCURSALES_DEMO,
  IDS_VENDEDORES_DEMO,
  semillaEmpresas,
  semillaRoles,
  semillaSucursales,
  semillaUsuarios,
} from "./semilla";

const HOY = "2026-12-07";

describe("semilla de sesión", () => {
  it("siembra la empresa y las dos sucursales de C7", () => {
    expect(semillaEmpresas(HOY)).toMatchObject([
      {
        id: "emp-001",
        razonSocial: "Constructora Demo, S.A. de C.V.",
        rfc: "CDE200115AB3",
      },
    ]);
    expect(semillaSucursales(HOY).map((s) => [s.id, s.codigo, s.nombre])).toEqual([
      ["suc-001", "MTY", "Matriz Monterrey"],
      ["suc-002", "GDL", "Sucursal Guadalajara"],
    ]);
    expect(IDS_SUCURSALES_DEMO).toEqual(["suc-001", "suc-002"]);
  });

  it("cada rol tiene la rutaInicial y el alcance de la tabla de C7", () => {
    const esperado: Record<string, [string, string, string, boolean]> = {
      "rol-director": ["Director general", "GLOBAL", "/tablero", true],
      "rol-admin": ["Administrador", "GLOBAL", "/administracion/usuarios", true],
      "rol-finanzas": ["Finanzas", "SUCURSAL", "/finanzas/cuentas-por-cobrar", false],
      "rol-contador": ["Contador", "SUCURSAL", "/contabilidad/polizas", false],
      "rol-compras": ["Compras y almacén", "SUCURSAL", "/compras/requisiciones", false],
      "rol-control-obra": ["Control de obra", "SUCURSAL", "/obra", false],
      "rol-residente": ["Residente de obra", "SUCURSAL", "/obra", false],
      "rol-gerente-ventas": [
        "Gerente comercial",
        "SUCURSAL",
        "/ventas/vendedores",
        false,
      ],
      "rol-vendedor": ["Vendedor", "SUCURSAL", "/ventas/prospectos", false],
      "rol-contratista": ["Contratista", "SUCURSAL", "/mis-licitaciones", false],
    };
    const roles = semillaRoles(HOY);
    expect(roles.map((r) => r.id)).toEqual(Object.keys(esperado));
    for (const rol of roles) {
      expect([rol.nombre, rol.alcance, rol.rutaInicial, rol.deSistema], rol.id).toEqual(
        esperado[rol.id],
      );
    }
  });

  it("los roles de sistema tienen todos los permisos", () => {
    const todos = todosLosPermisos(MODULOS);
    for (const rol of semillaRoles(HOY).filter((r) => r.deSistema)) {
      expect([...rol.permisos].sort()).toEqual([...todos].sort());
    }
  });

  it("siembra los catorce usuarios con su rol y sucursal", () => {
    const usuarios = semillaUsuarios(HOY);
    expect(usuarios.map((u) => [u.id, u.rolId, u.sucursalId])).toEqual([
      ["usr-001", "rol-director", "suc-001"],
      ["usr-002", "rol-admin", "suc-001"],
      ["usr-003", "rol-finanzas", "suc-001"],
      ["usr-004", "rol-finanzas", "suc-002"],
      ["usr-005", "rol-contador", "suc-001"],
      ["usr-006", "rol-compras", "suc-001"],
      ["usr-007", "rol-control-obra", "suc-001"],
      ["usr-008", "rol-residente", "suc-001"],
      ["usr-009", "rol-gerente-ventas", "suc-001"],
      ["usr-010", "rol-vendedor", "suc-001"],
      ["usr-011", "rol-vendedor", "suc-001"],
      ["usr-012", "rol-vendedor", "suc-002"],
      ["usr-013", "rol-residente", "suc-002"],
      ["usr-014", "rol-contratista", "suc-001"],
    ]);
    expect(usuarios.filter((u) => u.esVendedor).map((u) => u.id)).toEqual(
      IDS_VENDEDORES_DEMO,
    );
    expect(usuarios.find((u) => u.id === "usr-014")?.proveedorId).toBe("prov-0001");
    expect(
      usuarios.every((u) => u.activo && u.correo.endsWith("@constructorademo.mx")),
    ).toBe(true);
    expect(new Set(usuarios.map((u) => u.correo)).size).toBe(usuarios.length);
  });

  it("es determinista", () => {
    expect(semillaRoles(HOY)).toEqual(semillaRoles(HOY));
    expect(semillaUsuarios(HOY)).toEqual(semillaUsuarios(HOY));
  });
});
