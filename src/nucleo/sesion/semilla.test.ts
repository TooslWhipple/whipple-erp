import { describe, expect, it } from "vitest";

import { contratoFactura, semillaContratos } from "@/modulos/inmuebles";
import { semillaInversionistas } from "@/modulos/portales/inversionista/datos/semillas";
import { semillaPacientes } from "@/modulos/portales/salud/datos/semillas";
import { MODULOS } from "@/modulos/registro";

import { semillaClientes, semillaProveedores } from "@/modulos/catalogos/datos/semillas";

import { expandirPatrones, todosLosPermisos } from "../modulos/rutas";
import { esRfcValido, normalizarRfc, tipoPersonaDeRfc } from "../rfc";
import {
  ID_CLIENTE_DEMO_DEL_PORTAL,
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
      "rol-operador-campo": [
        "Operador de reparto",
        "SUCURSAL",
        "/logistica/reparto",
        false,
      ],
      "rol-cliente-portal": ["Cliente", "SUCURSAL", "/portales/cliente", false],
      "rol-cajero": ["Cajero", "SUCURSAL", "/punto-de-venta/caja", false],
      "rol-inversionista": [
        "Inversionista",
        "SUCURSAL",
        "/portales/inversionista",
        false,
      ],
      "rol-paciente": ["Paciente", "SUCURSAL", "/portales/salud", false],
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

  it("siembra los veintiún usuarios con su rol y sucursal", () => {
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
      ["usr-017", "rol-operador-campo", "suc-001"],
      ["usr-018", "rol-cliente-portal", "suc-001"],
      ["usr-019", "rol-cajero", "suc-001"],
      ["usr-020", "rol-inversionista", "suc-001"],
      ["usr-021", "rol-paciente", "suc-001"],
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

  it("los roles con patrones, menos el contratista, el proveedor, el operador de reparto, el cliente del portal, el inversionista y el paciente, reciben los tres de Mi bandeja", () => {
    const bandeja = [
      "bandeja.pendientes.ver",
      "bandeja.alertas.ver",
      "bandeja.autorizaciones.ver",
    ];
    for (const definicion of ROLES.filter((r) => r.patrones !== undefined)) {
      const patrones = definicion.patrones ?? [];
      if (
        definicion.id === "rol-contratista" ||
        definicion.id === "rol-proveedor" ||
        definicion.id === "rol-operador-campo" ||
        definicion.id === "rol-cliente-portal" ||
        definicion.id === "rol-inversionista" ||
        definicion.id === "rol-paciente"
      ) {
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

  it("el Vendedor trae su ruta del día y su app de asesores; el Gerente comercial y Compras, toda logística menos operar el reparto (sub-plans 11 y 11b)", () => {
    const delVendedor = [
      "logistica.ruta-del-dia.ver",
      "logistica.ruta-del-dia.registrar",
      "logistica.ruta-del-dia.solicitar",
      "logistica.asesores.ver",
      "logistica.asesores.operar",
    ];
    const registrados = new Set(todosLosPermisos(MODULOS));
    for (const codigo of delVendedor) expect(registrados.has(codigo), codigo).toBe(true);

    const roles = semillaRoles(HOY);
    const deLogistica = expandirPatrones(["logistica.*"], MODULOS);
    const vendedor = roles.find((r) => r.id === "rol-vendedor");
    expect(vendedor?.permisos.filter((c) => c.startsWith("logistica.")).sort()).toEqual(
      [...delVendedor].sort(),
    );
    const sinOperarReparto = deLogistica.filter((c) => c !== "logistica.reparto.operar");
    for (const id of ["rol-gerente-ventas", "rol-compras"]) {
      const rol = roles.find((r) => r.id === id);
      expect(rol?.permisos, id).toEqual(expect.arrayContaining(sinOperarReparto));
      expect(rol?.permisos, id).toContain("logistica.reparto.ver");
      expect(rol?.permisos, id).not.toContain("logistica.reparto.operar");
    }
    expect(deLogistica).toEqual(
      expect.arrayContaining([
        "logistica.planeador.parametros",
        "logistica.gasolina.autorizar",
      ]),
    );
  });

  it("Gerente comercial y Compras ven y operan la recolección por su comodín; el Vendedor no la ve; el Director general sí (sub-plan 11c)", () => {
    const deRecoleccion = [
      "logistica.recoleccion.ver",
      "logistica.recoleccion.crear",
      "logistica.recoleccion.operar",
      "logistica.recoleccion.cancelar",
    ];
    expect(expandirPatrones(["logistica.*"], MODULOS)).toEqual(
      expect.arrayContaining(deRecoleccion),
    );
    const roles = semillaRoles(HOY);
    const permisosDe = (id: string) => roles.find((r) => r.id === id)?.permisos ?? [];
    for (const id of ["rol-gerente-ventas", "rol-compras", "rol-director"]) {
      expect(permisosDe(id), id).toEqual(expect.arrayContaining(deRecoleccion));
    }
    expect(permisosDe("rol-vendedor")).not.toContain("logistica.recoleccion.ver");
  });

  it("la operación de plazas (sub-plan 12): Finanzas cobra rentas, el Gerente configura comisiones y campañas, el Vendedor consulta y el Jefe de mantenimiento atiende casos", () => {
    const roles = semillaRoles(HOY);
    const permisosDe = (id: string) => roles.find((r) => r.id === id)?.permisos ?? [];
    const registrados = new Set(todosLosPermisos(MODULOS));
    const nuevos: Readonly<Record<string, readonly string[]>> = {
      "rol-finanzas": [
        "inmuebles.rentas.ver",
        "inmuebles.rentas.operar",
        "inmuebles.comisiones.ver",
      ],
      "rol-gerente-ventas": [
        "inmuebles.tablero-de-plaza.ver",
        "inmuebles.casos.ver",
        "inmuebles.campanas.ver",
        "inmuebles.campanas.editar",
        "inmuebles.comisiones.ver",
        "inmuebles.comisiones.configurar",
      ],
      "rol-vendedor": [
        "inmuebles.tablero-de-plaza.ver",
        "inmuebles.casos.ver",
        "inmuebles.campanas.ver",
      ],
      "rol-mantenimiento": [
        "inmuebles.casos.ver",
        "inmuebles.casos.crear",
        "inmuebles.casos.atender",
      ],
    };
    for (const [rolId, codigos] of Object.entries(nuevos)) {
      for (const codigo of codigos) expect(registrados.has(codigo), codigo).toBe(true);
      expect(permisosDe(rolId), rolId).toEqual(expect.arrayContaining([...codigos]));
    }
    const conAlta = roles
      .filter((rol) => !rol.deSistema && rol.permisos.includes("inmuebles.casos.crear"))
      .map((rol) => rol.id);
    expect(conAlta).toEqual(["rol-mantenimiento"]);
    expect(permisosDe("rol-vendedor")).not.toContain("inmuebles.comisiones.configurar");
    expect(permisosDe("rol-vendedor")).not.toContain("inmuebles.comisiones.ver");
    expect(permisosDe("rol-finanzas")).not.toContain("inmuebles.comisiones.configurar");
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

  it("el Operador de reparto entra como usr-017 con solo los dos permisos de la app de reparto (sub-plan 11b)", () => {
    const usuarios = semillaUsuarios(HOY);
    const operador = usuarios.find((u) => u.id === "usr-017");
    expect(operador).toMatchObject({
      nombre: "Óscar Ibarra Treviño",
      cargo: "Operador de reparto",
      rolId: "rol-operador-campo",
      sucursalId: "suc-001",
      esVendedor: false,
    });
    expect(usuarios.filter((u) => u.correo === operador?.correo)).toHaveLength(1);

    const rol = semillaRoles(HOY).find((r) => r.id === "rol-operador-campo");
    expect([...(rol?.permisos ?? [])].sort()).toEqual([
      "logistica.reparto.operar",
      "logistica.reparto.ver",
    ]);
    expect(rol?.permisos.some((p) => p.startsWith("bandeja."))).toBe(false);
  });

  it("el Cliente entra al portal como usr-018, ligado al cliente demo, con solo los ocho permisos del portal (sub-plan 12b)", () => {
    const usuarios = semillaUsuarios(HOY);
    const cliente = usuarios.find((u) => u.id === "usr-018");
    expect(cliente).toMatchObject({
      nombre: "Lucía Garza Montemayor",
      cargo: "Arrendataria",
      rolId: "rol-cliente-portal",
      sucursalId: "suc-001",
      clienteId: ID_CLIENTE_DEMO_DEL_PORTAL,
      activo: true,
      esVendedor: false,
    });
    expect(usuarios.filter((u) => u.correo === cliente?.correo)).toHaveLength(1);
    expect(semillaClientes(HOY).some((c) => c.id === cliente?.clienteId)).toBe(true);

    const rol = semillaRoles(HOY).find((r) => r.id === "rol-cliente-portal");
    expect([...(rol?.permisos ?? [])].sort()).toEqual(
      [
        "portales.cliente-inicio.ver",
        "portales.cliente-rentas.ver",
        "portales.cliente-rentas.pagar",
        "portales.cliente-estado-de-cuenta.ver",
        "portales.cliente-casos.ver",
        "portales.cliente-casos.crear",
        "portales.cliente-salas.ver",
        "portales.cliente-salas.reservar",
      ].sort(),
    );
    expect(rol?.permisos.every((p) => p.startsWith("portales.cliente-"))).toBe(true);
  });

  it("la Inversionista entra al portal como usr-020, ligada a inv-0001, con solo los tres permisos del portal (sub-plan 20)", () => {
    const usuarios = semillaUsuarios(HOY);
    const inversionista = usuarios.find((u) => u.id === "usr-020");
    expect(inversionista).toMatchObject({
      nombre: "Patricia Elizondo Garza",
      cargo: "Inversionista",
      rolId: "rol-inversionista",
      sucursalId: "suc-001",
      inversionistaId: "inv-0001",
      activo: true,
      esVendedor: false,
    });
    expect(usuarios.filter((u) => u.correo === inversionista?.correo)).toHaveLength(1);
    const ficha = semillaInversionistas(HOY).find(
      (i) => i.id === inversionista?.inversionistaId,
    );
    expect(ficha?.activo).toBe(true);

    const roles = semillaRoles(HOY);
    const rol = roles.find((r) => r.id === "rol-inversionista");
    expect([...(rol?.permisos ?? [])].sort()).toEqual(
      [
        "portales.inversionista-inicio.ver",
        "portales.inversionista-movimientos.ver",
        "portales.inversionista-reportes.ver",
      ].sort(),
    );
    for (const otro of roles.filter(
      (r) => !r.deSistema && r.id !== "rol-inversionista",
    )) {
      expect(
        otro.permisos.some((p) => p.startsWith("portales.inversionista-")),
        otro.id,
      ).toBe(false);
    }
  });

  it("la Paciente entra a su app como usr-021, ligada a pac-0001, con solo sus cinco permisos de salud (sub-plan 20b)", () => {
    const usuarios = semillaUsuarios(HOY);
    const paciente = usuarios.find((u) => u.id === "usr-021");
    expect(paciente).toMatchObject({
      nombre: "Andrea Treviño Salinas",
      cargo: "Paciente",
      rolId: "rol-paciente",
      sucursalId: "suc-001",
      pacienteId: "pac-0001",
      activo: true,
      esVendedor: false,
    });
    expect(usuarios.filter((u) => u.correo === paciente?.correo)).toHaveLength(1);
    const ficha = semillaPacientes(HOY).find((p) => p.id === paciente?.pacienteId);
    expect(ficha?.nombre).toBe(paciente?.nombre);

    const roles = semillaRoles(HOY);
    const rol = roles.find((r) => r.id === "rol-paciente");
    expect(rol?.descripcion).toBe(
      "Ve en su app sus citas y su tratamiento, agenda o cancela citas y registra sus tomas",
    );
    expect([...(rol?.permisos ?? [])].sort()).toEqual(
      [
        "portales.salud-inicio.ver",
        "portales.salud-citas.ver",
        "portales.salud-citas.agendar",
        "portales.salud-tratamiento.ver",
        "portales.salud-tratamiento.registrar",
      ].sort(),
    );
    for (const otro of roles.filter((r) => !r.deSistema && r.id !== "rol-paciente")) {
      expect(
        otro.permisos.some((p) => p.startsWith("portales.salud-")),
        otro.id,
      ).toBe(false);
    }
  });

  it("ningún rol de negocio trae permisos de la sincronización con ERP externo (sub-plan 20c)", () => {
    for (const rol of semillaRoles(HOY).filter((r) => !r.deSistema)) {
      expect(
        rol.permisos.some((p) => p.startsWith("administracion.integraciones.")),
        rol.id,
      ).toBe(false);
    }
  });

  it("el Gerente comercial opera todo espacios; los demás roles con patrones no lo ven (sub-plan 12b)", () => {
    const roles = semillaRoles(HOY);
    const deEspacios = todosLosPermisos(MODULOS).filter((p) => p.startsWith("espacios."));
    expect(deEspacios.length).toBeGreaterThan(0);
    const gerente = roles.find((r) => r.id === "rol-gerente-ventas");
    expect(gerente?.permisos).toEqual(expect.arrayContaining(deEspacios));
    const conEspacios = roles
      .filter((r) => !r.deSistema && r.permisos.some((p) => p.startsWith("espacios.")))
      .map((r) => r.id);
    expect(conEspacios).toEqual(["rol-gerente-ventas"]);
  });

  it("el cliente del portal existe, está activo y es el primero con un contrato vigente que factura (sub-plan 12b)", () => {
    const cliente = semillaClientes(HOY).find((c) => c.id === ID_CLIENTE_DEMO_DEL_PORTAL);
    expect(cliente?.activo).toBe(true);
    const titularesQueFacturan = semillaContratos(HOY)
      .filter((contrato) => contrato.estado === "VIGENTE" && contratoFactura(contrato))
      .map((contrato) => contrato.clienteId)
      .toSorted();
    expect(titularesQueFacturan[0]).toBe(ID_CLIENTE_DEMO_DEL_PORTAL);
  });

  it("comercial (sub-plan 13): el Vendedor usa el cotizador y pide descuentos sin autorizar; el Gerente autoriza un nivel; Dirección y Administración, todo", () => {
    const nuevos = [
      "ventas.cotizador.ver",
      "ventas.cotizador.crear",
      "ventas.cotizador.autorizar",
      "ventas.cotizador.autorizar-direccion",
      "ventas.descuentos.ver",
      "ventas.descuentos.solicitar",
      "ventas.descuentos.autorizar",
      "ventas.promociones.ver",
      "ventas.promociones.editar",
      "ventas.puntos.ver",
      "ventas.puntos.configurar",
      "ventas.puntos.canjear",
    ];
    const registrados = todosLosPermisos(MODULOS);
    expect(registrados).toEqual(expect.arrayContaining(nuevos));
    const roles = semillaRoles(HOY);
    const permisos = (id: string) => roles.find((r) => r.id === id)?.permisos ?? [];
    expect(
      permisos("rol-vendedor")
        .filter((p) => nuevos.includes(p))
        .sort(),
    ).toEqual(
      [
        "ventas.cotizador.ver",
        "ventas.cotizador.crear",
        "ventas.descuentos.ver",
        "ventas.descuentos.solicitar",
        "ventas.promociones.ver",
        "ventas.puntos.ver",
      ].sort(),
    );
    expect(permisos("rol-vendedor").some((p) => p.endsWith(".autorizar"))).toBe(false);
    expect(permisos("rol-gerente-ventas")).toEqual(
      expect.arrayContaining([
        "ventas.cotizador.autorizar",
        "ventas.descuentos.autorizar",
      ]),
    );
    expect(permisos("rol-gerente-ventas")).not.toContain(
      "ventas.cotizador.autorizar-direccion",
    );
    for (const id of ["rol-director", "rol-admin"]) {
      expect(permisos(id), id).toEqual(expect.arrayContaining(nuevos));
    }
  });

  it("licitaciones y contratos (sub-plan 13b): el Gerente comercial opera las siete acciones, Control de obra solo ve y nadie más de negocio las trae", () => {
    const siete = [
      "obra.licitaciones-de-venta.ver",
      "obra.licitaciones-de-venta.decidir",
      "obra.licitaciones-de-venta.escanear",
      "obra.contratos-marco.ver",
      "obra.contratos-marco.crear",
      "obra.contratos-marco.editar",
      "obra.contratos-marco.ligar",
    ];
    const registrados = todosLosPermisos(MODULOS);
    expect(registrados).toEqual(expect.arrayContaining(siete));
    expect(
      registrados.filter(
        (p) =>
          p.startsWith("obra.licitaciones-de-venta.") ||
          p.startsWith("obra.contratos-marco."),
      ),
    ).toHaveLength(siete.length);
    const roles = semillaRoles(HOY);
    const permisos = (id: string) =>
      (roles.find((r) => r.id === id)?.permisos ?? [])
        .filter((p) => siete.includes(p))
        .sort();
    expect(permisos("rol-gerente-ventas")).toEqual([...siete].sort());
    expect(permisos("rol-control-obra")).toEqual(
      ["obra.contratos-marco.ver", "obra.licitaciones-de-venta.ver"].sort(),
    );
    expect(permisos("rol-residente")).toEqual([]);
    expect(permisos("rol-vendedor")).toEqual([]);
    const conAlguno = roles
      .filter((r) => !r.deSistema && permisos(r.id).length > 0)
      .map((r) => r.id)
      .sort();
    expect(conAlguno).toEqual(["rol-control-obra", "rol-gerente-ventas"]);
    for (const id of ["rol-director", "rol-admin"]) {
      expect(permisos(id), id).toEqual([...siete].sort());
    }
  });

  it("es determinista", () => {
    expect(semillaRoles(HOY)).toEqual(semillaRoles(HOY));
    expect(semillaUsuarios(HOY)).toEqual(semillaUsuarios(HOY));
  });

  it("la Cajera entra como usr-019 a su caja, con permisos solo de punto de venta y de bandeja, sin balanceo (sub-plan 14)", () => {
    const cajera = semillaUsuarios(HOY).find((u) => u.id === "usr-019");
    expect(cajera).toMatchObject({
      nombre: "Diana Robles Cantú",
      cargo: "Cajera",
      rolId: "rol-cajero",
      sucursalId: "suc-001",
      esVendedor: false,
    });
    const rol = semillaRoles(HOY).find((r) => r.id === "rol-cajero");
    expect(rol?.rutaInicial).toBe("/punto-de-venta/caja");
    expect(
      rol?.permisos.every(
        (p) => p.startsWith("punto-de-venta.") || p.startsWith("bandeja."),
      ),
    ).toBe(true);
    expect(rol?.permisos).toEqual(
      expect.arrayContaining([
        "punto-de-venta.caja.ver",
        "punto-de-venta.caja.operar",
        "punto-de-venta.mostrador.ver",
        "punto-de-venta.mostrador.vender",
        "punto-de-venta.venta-rapida.ver",
        "punto-de-venta.venta-rapida.vender",
      ]),
    );
    expect(rol?.permisos.some((p) => p.startsWith("punto-de-venta.balanceo."))).toBe(
      false,
    );
    expect(rol?.permisos).not.toContain("punto-de-venta.caja.administrar");
    const gerente = semillaRoles(HOY).find((r) => r.id === "rol-gerente-ventas");
    expect(gerente?.permisos).toEqual(
      expect.arrayContaining([
        "punto-de-venta.balanceo.traspasar",
        "punto-de-venta.caja.administrar",
      ]),
    );
  });

  it("comercio exterior (sub-plan 15): Compras opera las tres pantallas, Finanzas solo ve los costos, el Vendedor no ve ninguna y el Director general las tres", () => {
    const deComercioExterior = [
      "comercio-exterior.embarques.ver",
      "comercio-exterior.embarques.crear",
      "comercio-exterior.embarques.editar",
      "comercio-exterior.embarques.avanzar",
      "comercio-exterior.expedientes.ver",
      "comercio-exterior.expedientes.crear",
      "comercio-exterior.expedientes.editar",
      "comercio-exterior.expedientes.liberar",
      "comercio-exterior.costos.ver",
      "comercio-exterior.costos.editar",
    ];
    expect(todosLosPermisos(MODULOS)).toEqual(expect.arrayContaining(deComercioExterior));
    const roles = semillaRoles(HOY);
    const permisosDe = (id: string) => roles.find((r) => r.id === id)?.permisos ?? [];
    const propios = (id: string) =>
      permisosDe(id).filter((p) => p.startsWith("comercio-exterior."));
    expect([...propios("rol-compras")].sort()).toEqual([...deComercioExterior].sort());
    expect(propios("rol-finanzas")).toEqual(["comercio-exterior.costos.ver"]);
    expect(propios("rol-vendedor")).toEqual([]);
    expect(permisosDe("rol-director")).toEqual(
      expect.arrayContaining([
        "comercio-exterior.embarques.ver",
        "comercio-exterior.expedientes.ver",
        "comercio-exterior.costos.ver",
      ]),
    );
  });

  it("servicios (sub-plan 16): Control de obra y Jefe de mantenimiento consultan servicios, expedientes y riesgo sin operarlos; nadie más de negocio los trae ni la eficiencia", () => {
    const consulta = [
      "proyectos.servicios.ver",
      "proyectos.expedientes.ver",
      "proyectos.riesgo.ver",
    ];
    const operacion = ["proyectos.servicios.crear", "proyectos.expedientes.editar"];
    const eficiencia = ["tablero.eficiencia.ver", "tablero.eficiencia.exportar"];
    const registrados = todosLosPermisos(MODULOS);
    expect(registrados).toEqual(
      expect.arrayContaining([...consulta, ...operacion, ...eficiencia]),
    );
    const roles = semillaRoles(HOY);
    const propios = (id: string, codigos: readonly string[]) =>
      (roles.find((r) => r.id === id)?.permisos ?? [])
        .filter((p) => codigos.includes(p))
        .sort();
    const nuevos = [...consulta, ...operacion, ...eficiencia];
    for (const id of ["rol-control-obra", "rol-mantenimiento"]) {
      expect(propios(id, nuevos), id).toEqual([...consulta].sort());
    }
    const conAlguno = roles
      .filter((r) => !r.deSistema && propios(r.id, nuevos).length > 0)
      .map((r) => r.id)
      .sort();
    expect(conAlguno).toEqual(["rol-control-obra", "rol-mantenimiento"]);
    for (const id of ["rol-director", "rol-admin"]) {
      expect(propios(id, nuevos), id).toEqual([...nuevos].sort());
    }
  });

  it("personal (sub-plan 16b): el Jefe de mantenimiento solo ve la capacitación; nadie más de negocio trae personal y los usuarios demo no cambian", () => {
    const dePersonal = [
      "personal.plantilla.ver",
      "personal.plantilla.editar",
      "personal.capacitacion.ver",
      "personal.capacitacion.programar",
      "personal.capacitacion.registrar",
      "personal.capacitacion.configurar",
    ];
    expect(
      [...todosLosPermisos(MODULOS)].filter((p) => p.startsWith("personal.")).sort(),
    ).toEqual([...dePersonal].sort());
    const roles = semillaRoles(HOY);
    const propios = (id: string) =>
      (roles.find((r) => r.id === id)?.permisos ?? []).filter((p) =>
        p.startsWith("personal."),
      );
    expect(propios("rol-mantenimiento")).toEqual(["personal.capacitacion.ver"]);
    for (const id of ["rol-vendedor", "rol-contador", "rol-proveedor"]) {
      expect(propios(id), id).toEqual([]);
    }
    const conAlguno = roles
      .filter((r) => !r.deSistema && propios(r.id).length > 0)
      .map((r) => r.id);
    expect(conAlguno).toEqual(["rol-mantenimiento"]);
    for (const id of ["rol-director", "rol-admin"]) {
      expect([...propios(id)].sort(), id).toEqual([...dePersonal].sort());
    }
    expect(semillaUsuarios(HOY)).toHaveLength(21);
  });

  it("dirección y analítica (sub-plan 17): ningún rol de negocio trae el tablero operativo, por sucursal ni los reportes programados; Dirección y Administración, todos", () => {
    const deDireccion = [
      "tablero.operativo.ver",
      "tablero.sucursales.ver",
      "tablero.sucursales.editar",
      "tablero.programados.ver",
      "tablero.programados.crear",
      "tablero.programados.editar",
      "tablero.programados.ejecutar",
    ];
    const esDeDireccion = (codigo: string) =>
      ["tablero.operativo.", "tablero.sucursales.", "tablero.programados."].some(
        (prefijo) => codigo.startsWith(prefijo),
      );
    expect(todosLosPermisos(MODULOS).filter(esDeDireccion).sort()).toEqual(
      [...deDireccion].sort(),
    );
    const roles = semillaRoles(HOY);
    for (const rol of roles.filter((r) => !r.deSistema)) {
      expect(rol.permisos.filter(esDeDireccion), rol.id).toEqual([]);
    }
    for (const definicion of ROLES.filter((r) => r.patrones !== undefined)) {
      expect(
        expandirPatrones(definicion.patrones ?? [], MODULOS).filter(esDeDireccion),
        definicion.id,
      ).toEqual([]);
    }
    for (const id of ["rol-director", "rol-admin"]) {
      const propios = (roles.find((r) => r.id === id)?.permisos ?? []).filter(
        esDeDireccion,
      );
      expect([...propios].sort(), id).toEqual([...deDireccion].sort());
    }
  });

  it("copilotos (sub-plan 18): el Vendedor y el Gerente traen el de ventas, Compras el de abasto y el de operación es solo de sistema", () => {
    const roles = semillaRoles(HOY);
    const RECURSOS = ["copiloto.operacion.", "copiloto.abasto.", "copiloto.comercial."];
    const deCopilotos = (id: string) =>
      (roles.find((r) => r.id === id)?.permisos ?? []).filter((codigo) =>
        RECURSOS.some((recurso) => codigo.startsWith(recurso)),
      );
    const esperado: Readonly<Record<string, readonly string[]>> = {
      "rol-vendedor": ["copiloto.comercial.ver"],
      "rol-gerente-ventas": ["copiloto.comercial.ver", "copiloto.comercial.supervisar"],
      "rol-compras": ["copiloto.abasto.ver"],
    };
    const registrados = todosLosPermisos(MODULOS);
    for (const rol of roles.filter((r) => !r.deSistema)) {
      expect(deCopilotos(rol.id), rol.id).toEqual(esperado[rol.id] ?? []);
      expect(registrados, rol.id).toEqual(
        expect.arrayContaining([...(esperado[rol.id] ?? [])]),
      );
    }
    for (const id of [
      "rol-contador",
      "rol-proveedor",
      "rol-operador-campo",
      "rol-cliente-portal",
      "rol-cajero",
    ]) {
      expect(
        roles.some((r) => r.id === id),
        id,
      ).toBe(true);
      expect(deCopilotos(id), id).toEqual([]);
    }
  });

  it("gestión fiscal e inteligencia (sub-plan 18b): Contador y Finanzas traen la fiscal, el Gerente comercial la de inteligencia y nadie más", () => {
    const esperado: Readonly<Record<string, readonly string[]>> = {
      "rol-contador": ["copiloto.fiscal.ver"],
      "rol-finanzas": ["copiloto.fiscal.ver"],
      "rol-gerente-ventas": [
        "copiloto.inteligencia.ver",
        "copiloto.inteligencia.dar-seguimiento",
      ],
    };
    const roles = semillaRoles(HOY);
    expect(roles.map((r) => r.id)).toEqual(expect.arrayContaining(Object.keys(esperado)));
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining(Object.values(esperado).flat()),
    );
    for (const rol of roles.filter((r) => !r.deSistema)) {
      const suyos = rol.permisos.filter(
        (codigo) =>
          codigo.startsWith("copiloto.fiscal.") ||
          codigo.startsWith("copiloto.inteligencia."),
      );
      expect(suyos, rol.id).toEqual(esperado[rol.id] ?? []);
    }
  });

  it("ganadería (sub-plans 19 y 19b): ningún rol de negocio trae sus permisos y Director y Administrador los traen todos", () => {
    const esDeGanaderia = (codigo: string) => codigo.startsWith("ganaderia.");
    const registrados = todosLosPermisos(MODULOS).filter(esDeGanaderia);
    expect(registrados).toEqual(
      expect.arrayContaining([
        "ganaderia.corrales.ver",
        "ganaderia.corrales.pesar",
        "ganaderia.alimentacion.ver",
        "ganaderia.alimentacion.registrar",
      ]),
    );
    const roles = semillaRoles(HOY);
    for (const rol of roles.filter((r) => !r.deSistema)) {
      expect(rol.permisos.filter(esDeGanaderia), rol.id).toEqual([]);
    }
    for (const definicion of ROLES.filter((r) => r.patrones !== undefined)) {
      expect(
        expandirPatrones(definicion.patrones ?? [], MODULOS).filter(esDeGanaderia),
        definicion.id,
      ).toEqual([]);
    }
    for (const id of ["rol-director", "rol-admin"]) {
      const propios = (roles.find((r) => r.id === id)?.permisos ?? []).filter(
        esDeGanaderia,
      );
      expect([...propios].sort(), id).toEqual([...registrados].sort());
    }
  });
});
