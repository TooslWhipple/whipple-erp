import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

import { todosLosPermisos } from "../modulos/rutas";
import {
  normalizarPermisos,
  puede,
  sucursalActivaDe,
  sucursalAlCambiar,
} from "./permisos";
import { semillaRoles } from "./semilla";

const ROLES = semillaRoles("2026-12-07");
const rol = (id: string) => ROLES.find((r) => r.id === id);

describe("permisos", () => {
  it("sucursalActivaDe da la del usuario a un rol de sucursal y la elegida a uno global", () => {
    const usuario = { sucursalId: "suc-002" };
    expect(sucursalActivaDe({ alcance: "SUCURSAL" }, usuario, "suc-001")).toBe("suc-002");
    expect(sucursalActivaDe({ alcance: "SUCURSAL" }, usuario, null)).toBe("suc-002");
    expect(sucursalActivaDe({ alcance: "GLOBAL" }, usuario, "suc-001")).toBe("suc-001");
    expect(sucursalActivaDe({ alcance: "GLOBAL" }, usuario, null)).toBeNull();
    expect(sucursalActivaDe(undefined, undefined, "suc-001")).toBeNull();
  });

  it("sucursalAlCambiar ignora el cambio de un rol de sucursal", () => {
    expect(sucursalAlCambiar({ alcance: "SUCURSAL" }, "suc-001", "suc-002")).toBe(
      "suc-001",
    );
    expect(sucursalAlCambiar({ alcance: "GLOBAL" }, "suc-001", "suc-002")).toBe(
      "suc-002",
    );
    expect(sucursalAlCambiar({ alcance: "GLOBAL" }, "suc-001", null)).toBeNull();
  });

  it("puede niega un código ausente y acepta uno presente", () => {
    expect(puede({ permisos: ["ventas.facturas.ver"] }, "ventas.facturas.ver")).toBe(
      true,
    );
    expect(puede({ permisos: ["ventas.facturas.ver"] }, "ventas.facturas.emitir")).toBe(
      false,
    );
    expect(puede(undefined, "ventas.facturas.ver")).toBe(false);
  });

  it("normalizarPermisos agrega el ver del recurso de cualquier acción", () => {
    expect(normalizarPermisos(["finanzas.pagos.ver", "ventas.facturas.emitir"])).toEqual([
      "finanzas.pagos.ver",
      "ventas.facturas.ver",
      "ventas.facturas.emitir",
    ]);
  });

  it("todos los permisos de los roles sembrados existen en el registro", () => {
    const registro = new Set(todosLosPermisos(MODULOS));
    for (const r of ROLES) {
      for (const codigo of r.permisos) {
        expect(registro.has(codigo), `${r.id}: ${codigo}`).toBe(true);
      }
    }
  });

  it("el Vendedor emite facturas y no ve al equipo", () => {
    expect(puede(rol("rol-vendedor"), "ventas.facturas.emitir")).toBe(true);
    expect(puede(rol("rol-vendedor"), "ventas.vendedores.ver-equipo")).toBe(false);
    expect(puede(rol("rol-vendedor"), "finanzas.cuentas-por-cobrar.ver")).toBe(false);
  });

  it("Finanzas puede crear proveedores", () => {
    expect(puede(rol("rol-finanzas"), "catalogos.proveedores.crear")).toBe(true);
    expect(puede(rol("rol-finanzas"), "catalogos.proveedores.eliminar")).toBe(false);
  });

  it("los patrones de dos segmentos cubren el módulo completo", () => {
    expect(puede(rol("rol-contador"), "contabilidad.polizas.aplicar")).toBe(true);
    expect(puede(rol("rol-contador"), "finanzas.cuentas-por-cobrar.ver")).toBe(true);
    expect(puede(rol("rol-contador"), "finanzas.cuentas-por-cobrar.cobrar")).toBe(false);
    expect(rol("rol-contratista")?.permisos).toEqual([
      "obra.portal-contratista.ver",
      "obra.portal-contratista.responder",
    ]);
  });
});
