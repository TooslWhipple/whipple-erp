import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";

import { semillaClientes, semillaProveedores } from "@/modulos/catalogos/datos/semillas";

import { expandirPatrones, todosLosPermisos } from "../modulos/rutas";
import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "../rfc";
import {
  IDS_SUCURSALES_DEMO,
  IDS_VENDEDORES_DEMO,
  ROLES,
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
        razonSocial: "Grupo Demo, S.A. de C.V.",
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
      "rol-mantenimiento": [
        "Jefe de mantenimiento",
        "SUCURSAL",
        "/mantenimiento/ordenes",
        false,
      ],
      "rol-proveedor": ["Proveedor", "SUCURSAL", "/portales/proveedor", false],
    };
    const roles = semillaRoles(HOY);
    expect(roles.map((r) => r.id)).toEqual(Object.keys(esperado));
    for (const rol of roles) {
      expect([rol.nombre, rol.alcance, rol.rutaInicial, rol.deSistema], rol.id).toEqual(
        esperado[rol.id],
      );
    }
  });

  it("los roles de sistema tienen todos los permisos, menos los que su definición excluye", () => {
    const todos = todosLosPermisos(MODULOS);
    for (const rol of semillaRoles(HOY).filter((r) => r.deSistema)) {
      const excluidos = ROLES.find((r) => r.id === rol.id)?.sinPermisos ?? [];
      const esperados = todos.filter((codigo) => !excluidos.includes(codigo));
      expect([...rol.permisos].sort(), rol.id).toEqual([...esperados].sort());
    }
  });

  it("solo los roles de sistema ven el Recorrido de demo, y ningún patrón lo da a otro rol", () => {
    const recorrido = "administracion.recorrido.ver";
    expect(todosLosPermisos(MODULOS)).toContain(recorrido);
    const conRecorrido = semillaRoles(HOY)
      .filter((rol) => rol.permisos.includes(recorrido))
      .map((rol) => rol.id);
    expect(conRecorrido).toEqual(["rol-director", "rol-admin"]);
    for (const definicion of ROLES.filter((r) => r.patrones !== undefined)) {
      expect(
        expandirPatrones(definicion.patrones ?? [], MODULOS),
        definicion.id,
      ).not.toContain(recorrido);
    }
  });

  it("el Director general no ve el origen de las soluciones; la Administradora sí", () => {
    const roles = semillaRoles(HOY);
    const conOrigen = roles
      .filter((r) => r.permisos.includes("administracion.catalogo.ver-origen"))
      .map((r) => r.id);
    expect(conOrigen).toEqual(["rol-admin"]);
    const director = roles.find((r) => r.id === "rol-director");
    expect(director?.deSistema).toBe(true);
    expect(director?.permisos).toContain("administracion.catalogo.editar");
    expect(director?.permisos).not.toContain("administracion.catalogo.ver-origen");
  });

  it("siembra los dieciséis usuarios con su rol y sucursal", () => {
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
      ["usr-015", "rol-mantenimiento", "suc-001"],
      ["usr-016", "rol-proveedor", "suc-001"],
    ]);
    expect(usuarios.find((u) => u.id === "usr-015")).toMatchObject({
      nombre: "Raúl Mendoza",
      cargo: "Jefe de mantenimiento",
    });
    expect(usuarios.filter((u) => u.esVendedor).map((u) => u.id)).toEqual(
      IDS_VENDEDORES_DEMO,
    );
    expect(usuarios.find((u) => u.id === "usr-014")?.proveedorId).toBe("prov-0001");
    expect(usuarios.every((u) => u.activo && u.correo.endsWith("@grupodemo.mx"))).toBe(
      true,
    );
    expect(new Set(usuarios.map((u) => u.correo)).size).toBe(usuarios.length);
  });

  it("el RFC de la empresa es válido, de persona moral y ajeno a clientes y proveedores", () => {
    const [empresa] = semillaEmpresas(HOY);
    expect(esRfcValido(empresa.rfc)).toBe(true);
    expect(tipoPersonaDeRfc(empresa.rfc)).toBe("MORAL");
    const terceros = [...semillaClientes(HOY), ...semillaProveedores(HOY)].map((t) =>
      normalizarRfc(t.rfc),
    );
    expect(terceros.length).toBeGreaterThan(0);
    expect(terceros).not.toContain(normalizarRfc(empresa.rfc));
  });

  it("los roles con patrones, menos el contratista y el proveedor, reciben los tres de Mi bandeja", () => {
    const bandeja = [
      "bandeja.pendientes.ver",
      "bandeja.alertas.ver",
      "bandeja.autorizaciones.ver",
    ];
    for (const definicion of ROLES.filter((r) => r.patrones !== undefined)) {
      const patrones = definicion.patrones ?? [];
      if (definicion.id === "rol-contratista" || definicion.id === "rol-proveedor") {
        expect(patrones.some((p) => p.startsWith("bandeja."))).toBe(false);
      } else {
        expect(patrones, definicion.id).toEqual(expect.arrayContaining(bandeja));
      }
    }
    const contador = ROLES.find((r) => r.id === "rol-contador");
    const mantenimiento = ROLES.find((r) => r.id === "rol-mantenimiento");
    expect(contador?.patrones).toEqual(expect.arrayContaining(bandeja));
    expect(mantenimiento?.patrones).toEqual(expect.arrayContaining(bandeja));
    expect(mantenimiento?.patrones).not.toContain("mantenimiento.*");
    expect(mantenimiento?.patrones).not.toContain("mantenimiento.sobregiros.autorizar");
  });

  it("cada código exacto de los roles existe si su módulo ya tiene manifiesto", () => {
    const registrados = new Set(todosLosPermisos(MODULOS));
    const conManifiesto = new Set<string>(MODULOS.map((m) => m.id));
    for (const definicion of ROLES) {
      for (const patron of definicion.patrones ?? []) {
        const segmentos = patron.split(".");
        if (segmentos.includes("*") || !conManifiesto.has(segmentos[0])) continue;
        expect(registrados.has(patron), `${definicion.id}: ${patron}`).toBe(true);
      }
    }
  });

  it("Compras pide las órdenes sugeridas de inventario y no las autoriza; Dirección y Administración sí", () => {
    const abasto = [
      "inventario.danados.ver",
      "inventario.danados.crear",
      "inventario.danados.editar",
      "inventario.danados.avanzar",
      "inventario.cobertura.ver",
      "inventario.reposicion.ver",
      "inventario.reposicion.solicitar",
      "inventario.reposicion.autorizar",
      "inventario.cascos.ver",
      "inventario.cascos.crear",
    ];
    const registrados = new Set(todosLosPermisos(MODULOS));
    for (const codigo of abasto) expect(registrados.has(codigo), codigo).toBe(true);

    const roles = semillaRoles(HOY);
    const compras = roles.find((r) => r.id === "rol-compras");
    const deInventario = expandirPatrones(["inventario.*"], MODULOS);
    expect(compras?.permisos).toContain("inventario.reposicion.solicitar");
    expect(compras?.permisos).not.toContain("inventario.reposicion.autorizar");
    expect(deInventario.filter((c) => !compras?.permisos.includes(c))).toEqual([
      "inventario.reposicion.autorizar",
    ]);
    for (const id of ["rol-director", "rol-admin"]) {
      const rol = roles.find((r) => r.id === id);
      expect(rol?.permisos, id).toEqual(
        expect.arrayContaining([
          "inventario.reposicion.solicitar",
          "inventario.reposicion.autorizar",
        ]),
      );
    }
  });

  it("Compras y almacén, Dirección y Administración traen los permisos del abasto en compras (sub-plan 10b)", () => {
    const abasto = [
      "compras.pedidos.ver",
      "compras.pedidos.actualizar",
      "compras.pedidos.comprometer",
      "compras.recepciones.ver",
      "compras.recepciones.capturar",
      "compras.recepciones.costear",
      "compras.llegadas.ver",
      "compras.llegadas.registrar",
      "compras.planeacion.ver",
      "compras.planeacion.solicitar",
      "compras.scorecard.ver",
    ];
    const registrados = new Set(todosLosPermisos(MODULOS));
    for (const codigo of abasto) expect(registrados.has(codigo), codigo).toBe(true);

    const roles = semillaRoles(HOY);
    const deCompras = expandirPatrones(["compras.*"], MODULOS);
    for (const id of ["rol-compras", "rol-director", "rol-admin"]) {
      const rol = roles.find((r) => r.id === id);
      expect(rol?.permisos, id).toEqual(expect.arrayContaining(deCompras));
      expect(rol?.permisos, id).toEqual(expect.arrayContaining(abasto));
    }
  });

  it("el Proveedor entra al portal como usr-016, ligado a prov-0004, con solo los siete permisos del portal", () => {
    const usuarios = semillaUsuarios(HOY);
    const proveedorDelPortal = usuarios.find((u) => u.id === "usr-016");
    expect(proveedorDelPortal).toMatchObject({
      nombre: "Fernando Lozano Garza",
      rolId: "rol-proveedor",
      sucursalId: "suc-001",
      proveedorId: "prov-0004",
    });
    const correos = usuarios.filter((u) => u.correo === proveedorDelPortal?.correo);
    expect(correos).toHaveLength(1);

    const proveedor = semillaProveedores(HOY).find((p) => p.id === "prov-0004");
    expect(proveedor?.activo).toBe(true);
    expect(proveedor?.esContratista).toBe(false);
    const empresa =
      proveedorDelPortal?.cargo.replace("Ejecutivo de cuenta de ", "") ?? "";
    expect(empresa.length).toBeGreaterThan(0);
    expect(proveedor?.nombre.startsWith(empresa)).toBe(true);

    const rol = semillaRoles(HOY).find((r) => r.id === "rol-proveedor");
    expect([...(rol?.permisos ?? [])].sort()).toEqual(
      [
        "portales.proveedor-inicio.ver",
        "portales.proveedor-pedidos.ver",
        "portales.proveedor-pedidos.avisar",
        "portales.proveedor-danos.ver",
        "portales.proveedor-catalogo.ver",
        "portales.proveedor-facturas.ver",
        "portales.proveedor-estado-de-cuenta.ver",
      ].sort(),
    );
    expect(rol?.permisos.every((p) => p.startsWith("portales."))).toBe(true);
    expect(rol?.permisos.some((p) => p.startsWith("bandeja."))).toBe(false);
  });

  it("es determinista", () => {
    expect(semillaRoles(HOY)).toEqual(semillaRoles(HOY));
    expect(semillaUsuarios(HOY)).toEqual(semillaUsuarios(HOY));
  });
});
