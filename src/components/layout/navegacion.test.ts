import { describe, expect, it } from "vitest";

import { MODULOS_ORIGINALES } from "@/modulos/pruebas";
import { MODULOS } from "@/modulos/registro";
import { modulosActivosDe, solucionesDePaquete } from "@/nucleo/modulos/paquetes";
import { solucionesDisponibles } from "@/nucleo/modulos/soluciones";
import { semillaRoles } from "@/nucleo/sesion/semilla";

import {
  buscarPantallas,
  decidirAcceso,
  gruposDeNavegacion,
  gruposPorArea,
  iniciales,
  migasDe,
  moduloDeRuta,
  rutaDeEntrada,
  seccionesVisibles,
} from "./navegacion";

const ROLES = semillaRoles("2026-12-07");
const rol = (id: string) => {
  const encontrado = ROLES.find((r) => r.id === id);
  if (!encontrado) throw new Error(id);
  return encontrado;
};
const MODULOS_COMPLETOS = MODULOS.map((m) => m.id);
const TODAS = solucionesDisponibles(MODULOS);
const activo = { activo: true };

describe("navegación", () => {
  it("un vendedor no ve secciones de finanzas", () => {
    const secciones = seccionesVisibles(
      MODULOS,
      MODULOS_COMPLETOS,
      TODAS,
      rol("rol-vendedor"),
    );
    expect(secciones.map((s) => s.modulo.id)).toEqual([
      "tablero",
      "ventas",
      "catalogos",
      "bandeja",
      "inmuebles",
      "logistica",
      "copiloto",
    ]);
    const logistica = secciones.find((s) => s.modulo.id === "logistica");
    expect(logistica?.items.map((i) => i.etiqueta)).toEqual([
      "Ruta del día",
      "App de asesores",
    ]);
    const ventas = secciones.find((s) => s.modulo.id === "ventas");
    expect(ventas?.items.map((i) => i.etiqueta)).toEqual([
      "Prospectos",
      "Cotizaciones",
      "Pedidos",
      "Facturación",
      "Vendedores y metas",
      "Solicitudes de cliente",
      "Agenda del día",
      "Avisos por WhatsApp",
      "Cotizador",
      "Solicitudes de descuento",
      "Promociones",
      "Programa de puntos",
    ]);
  });

  it("un módulo apagado desaparece de la navegación y su ruta da NO_DISPONIBLE", () => {
    const sinObra = MODULOS_COMPLETOS.filter((id) => id !== "obra");
    const secciones = seccionesVisibles(MODULOS, sinObra, TODAS, rol("rol-director"));
    expect(secciones.map((s) => s.modulo.id)).not.toContain("obra");
    expect(
      decidirAcceso(
        "/obra/pry-0001",
        { usuario: activo, rol: rol("rol-director") },
        sinObra,
        TODAS,
        MODULOS,
      ),
    ).toBe("NO_DISPONIBLE");
  });

  it("una ruta sin permiso da SIN_PERMISO y una permitida PASAR", () => {
    const sesion = { usuario: activo, rol: rol("rol-vendedor") };
    expect(
      decidirAcceso(
        "/finanzas/cuentas-por-cobrar",
        sesion,
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("SIN_PERMISO");
    expect(
      decidirAcceso(
        "/ventas/cotizaciones/cot-0001",
        sesion,
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it("sin sesión da ENTRAR", () => {
    expect(
      decidirAcceso(
        "/tablero",
        { usuario: undefined, rol: undefined },
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("ENTRAR");
  });

  it("una sesión con usuario inexistente o inactivo da ENTRAR", () => {
    expect(
      decidirAcceso(
        "/tablero",
        { usuario: undefined, rol: rol("rol-director") },
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("ENTRAR");
    expect(
      decidirAcceso(
        "/tablero",
        { usuario: { activo: false }, rol: rol("rol-director") },
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("ENTRAR");
  });

  it("con sesión, una ruta que ningún manifiesto posee da PASAR (la pinta la ruta comodín)", () => {
    expect(
      decidirAcceso(
        "/no-existe/tampoco",
        { usuario: activo, rol: rol("rol-vendedor") },
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it('buscarPantallas("polizas") encuentra Pólizas y Pólizas por confirmar', () => {
    const secciones = seccionesVisibles(
      MODULOS,
      MODULOS_COMPLETOS,
      TODAS,
      rol("rol-director"),
    );
    expect(buscarPantallas("polizas", secciones).map((p) => p.item.etiqueta)).toEqual([
      "Pólizas",
      "Pólizas por confirmar",
    ]);
    expect(buscarPantallas("FINANZAS", secciones)).toHaveLength(14);
    expect(buscarPantallas("", secciones).length).toBeGreaterThan(30);
  });

  it("moduloDeRuta y migasDe", () => {
    expect(moduloDeRuta("/compras/ordenes/oc-cxp-0001", MODULOS)?.id).toBe("compras");
    expect(migasDe("/compras/ordenes/oc-cxp-0001", MODULOS)).toEqual([
      { etiqueta: "Compras" },
      { etiqueta: "Órdenes de compra", ruta: "/compras/ordenes" },
      { etiqueta: "Detalle" },
    ]);
    expect(migasDe("/proyectos", MODULOS)).toEqual([{ etiqueta: "Proyectos" }]);
    expect(migasDe("/nada", MODULOS)).toEqual([]);
  });

  it("rutaDeEntrada usa la rutaInicial o la primera pantalla visible", () => {
    expect(rutaDeEntrada(rol("rol-finanzas"), MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/finanzas/cuentas-por-cobrar",
    );
    const comercializadora = MODULOS_COMPLETOS.filter(
      (id) => id !== "proyectos" && id !== "obra",
    );
    expect(rutaDeEntrada(rol("rol-control-obra"), comercializadora, TODAS, MODULOS)).toBe(
      "/tablero",
    );
    expect(
      rutaDeEntrada(rol("rol-contratista"), comercializadora, TODAS, MODULOS),
    ).toBeUndefined();
  });

  it("el Proveedor entra al portal, ve solo Portales y el resto del ERP le da SIN_PERMISO", () => {
    const proveedor = rol("rol-proveedor");
    expect(rutaDeEntrada(proveedor, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/portales/proveedor",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, proveedor);
    expect(secciones.map((s) => s.modulo.id)).toEqual(["portales"]);
    expect(secciones[0].items).toHaveLength(6);
    const sesion = { usuario: activo, rol: proveedor };
    for (const ruta of [
      "/compras/ordenes",
      "/finanzas/cuentas-por-pagar",
      "/tablero",
      "/administracion/catalogo",
    ]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso(
        "/portales/proveedor/pedidos?id=oc-emi-0004",
        sesion,
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it("el Cliente entra a su portal, ve solo las cinco pantallas de Portales y el resto le da SIN_PERMISO (sub-plan 12b)", () => {
    const cliente = rol("rol-cliente-portal");
    expect(rutaDeEntrada(cliente, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/portales/cliente",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, cliente);
    expect(secciones.map((s) => s.modulo.id)).toEqual(["portales"]);
    expect(secciones[0].items.map((i) => i.ruta)).toEqual([
      "/portales/cliente",
      "/portales/cliente/rentas",
      "/portales/cliente/estado-de-cuenta",
      "/portales/cliente/casos",
      "/portales/cliente/salas",
    ]);
    const sesion = { usuario: activo, rol: cliente };
    for (const ruta of [
      "/inmuebles/plazas",
      "/finanzas/cuentas-por-cobrar",
      "/tablero",
      "/portales/proveedor",
      "/espacios/plano",
    ]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso("/portales/cliente/salas", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
  });

  it("la Inversionista entra a su portal, ve solo las tres pantallas de Portales y el resto le da SIN_PERMISO (sub-plan 20)", () => {
    const inversionista = rol("rol-inversionista");
    expect(rutaDeEntrada(inversionista, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/portales/inversionista",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, inversionista);
    expect(secciones.map((s) => s.modulo.id)).toEqual(["portales"]);
    expect(secciones[0].items.map((i) => i.ruta)).toEqual([
      "/portales/inversionista",
      "/portales/inversionista/movimientos",
      "/portales/inversionista/reportes",
    ]);
    const sesion = { usuario: activo, rol: inversionista };
    for (const ruta of [
      "/portales/proveedor",
      "/portales/cliente",
      "/finanzas/cuentas-por-cobrar",
    ]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso(
        "/portales/inversionista/reportes",
        sesion,
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it("la Paciente entra a su app, ve solo las tres pantallas de Portales y el portal de inversionistas le da SIN_PERMISO (sub-plan 20b)", () => {
    const paciente = rol("rol-paciente");
    expect(rutaDeEntrada(paciente, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/portales/salud",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, paciente);
    expect(secciones.map((s) => s.modulo.id)).toEqual(["portales"]);
    expect(secciones[0].items.map((i) => i.ruta)).toEqual([
      "/portales/salud",
      "/portales/salud/citas",
      "/portales/salud/tratamiento",
    ]);
    const sesion = { usuario: activo, rol: paciente };
    for (const ruta of [
      "/portales/inversionista",
      "/portales/proveedor",
      "/portales/cliente",
      "/finanzas/cuentas-por-cobrar",
    ]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso("/portales/salud/citas", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
  });

  it("la Cajera entra a su caja, ve Punto de venta sin Balanceo y no ve Ventas (sub-plan 14)", () => {
    const cajero = rol("rol-cajero");
    expect(rutaDeEntrada(cajero, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/punto-de-venta/caja",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, cajero);
    const modulos = secciones.map((s) => s.modulo.id);
    expect(modulos).toContain("punto-de-venta");
    expect(modulos).not.toContain("ventas");
    expect(
      secciones.find((s) => s.modulo.id === "punto-de-venta")?.items.map((i) => i.ruta),
    ).toEqual([
      "/punto-de-venta/caja",
      "/punto-de-venta/mostrador",
      "/punto-de-venta/venta-rapida",
    ]);
    const sesion = { usuario: activo, rol: cajero };
    for (const ruta of [
      "/punto-de-venta/balanceo",
      "/ventas/pedidos",
      "/finanzas/cuentas-por-cobrar",
    ]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso(
        "/punto-de-venta/mostrador",
        sesion,
        MODULOS_COMPLETOS,
        TODAS,
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it("el Operador de reparto entra a su app, ve solo Logística con una pantalla y el resto le da SIN_PERMISO", () => {
    const operador = rol("rol-operador-campo");
    expect(rutaDeEntrada(operador, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/logistica/reparto",
    );
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, operador);
    expect(secciones.map((s) => s.modulo.id)).toEqual(["logistica"]);
    expect(secciones[0].items.map((i) => i.ruta)).toEqual(["/logistica/reparto"]);
    const sesion = { usuario: activo, rol: operador };
    for (const ruta of ["/ventas/pedidos", "/tablero", "/logistica/planeador"]) {
      expect(decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS), ruta).toBe(
        "SIN_PERMISO",
      );
    }
    expect(
      decidirAcceso("/logistica/reparto", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
  });

  it("con Constructora, el Gerente comercial ve Control de obra solo con licitaciones de venta y contratos marco; Control de obra, además de lo suyo (sub-plan 13b)", () => {
    const soluciones = solucionesDePaquete("constructora", MODULOS);
    const activos = modulosActivosDe(soluciones, MODULOS);
    const obraDe = (rolId: string) =>
      seccionesVisibles(MODULOS, activos, soluciones, rol(rolId)).find(
        (s) => s.modulo.id === "obra",
      );
    const delGerente = obraDe("rol-gerente-ventas");
    expect(delGerente?.modulo.nombre).toBe("Control de obra");
    expect(delGerente?.items.map((i) => i.etiqueta)).toEqual([
      "Licitaciones de venta",
      "Contratos marco",
    ]);
    expect(obraDe("rol-control-obra")?.items.map((i) => i.ruta)).toEqual([
      "/obra",
      "/obra/licitaciones-de-venta",
      "/obra/contratos-marco",
    ]);
  });

  it("iniciales", () => {
    expect(iniciales("Alejandro Garza Treviño")).toBe("AG");
    expect(iniciales("martín")).toBe("M");
  });

  it("con buzon-sat apagada, Finanzas sigue en el menú sin Buzón SAT y su ruta no está disponible", () => {
    const sinBuzon = TODAS.filter((id) => id !== "buzon-sat");
    const director = rol("rol-director");
    const finanzas = seccionesVisibles(
      MODULOS,
      MODULOS_COMPLETOS,
      sinBuzon,
      director,
    ).find((s) => s.modulo.id === "finanzas");
    expect(finanzas?.items.map((i) => i.ruta)).toEqual([
      "/finanzas/cuentas-por-cobrar",
      "/finanzas/cuentas-por-pagar",
      "/finanzas/pagos",
      "/finanzas/bancos",
      "/finanzas/conciliacion",
      "/finanzas/ligas-de-pago",
      "/finanzas/discrepancias",
      "/finanzas/cierre-diario",
      "/finanzas/cobranza",
      "/finanzas/cobranza-automatica",
      "/finanzas/solicitudes-de-credito",
      "/finanzas/credito",
      "/finanzas/hojas-de-recuperacion",
    ]);
    const sesion = { usuario: activo, rol: director };
    expect(
      decidirAcceso("/finanzas/buzon-sat", sesion, MODULOS_COMPLETOS, sinBuzon, MODULOS),
    ).toBe("NO_DISPONIBLE");
    expect(
      decidirAcceso("/catalogos/clientes", sesion, MODULOS_COMPLETOS, [], MODULOS),
    ).toBe("PASAR");
  });

  it("rutaDeEntrada no elige una pantalla cuya solución está apagada", () => {
    const sinBuzon = TODAS.filter((id) => id !== "buzon-sat");
    const conBuzon = { ...rol("rol-finanzas"), rutaInicial: "/finanzas/buzon-sat" };
    expect(rutaDeEntrada(conBuzon, MODULOS_COMPLETOS, TODAS, MODULOS)).toBe(
      "/finanzas/buzon-sat",
    );
    const destino = rutaDeEntrada(conBuzon, MODULOS_COMPLETOS, sinBuzon, MODULOS);
    expect(destino).toBeDefined();
    expect(destino).not.toBe("/finanzas/buzon-sat");
  });

  it("gruposPorArea pone Dirección primero, Plataforma al final y el resto en el orden de AREAS", () => {
    const secciones = seccionesVisibles(
      MODULOS_ORIGINALES,
      MODULOS_ORIGINALES.map((m) => m.id),
      TODAS,
      rol("rol-director"),
    );
    const grupos = gruposPorArea(secciones);
    expect(grupos.map((g) => g.area)).toEqual([
      "Dirección y analítica",
      "Proyectos y obra",
      "Ventas y CRM",
      "Compras e inventario",
      "Finanzas y SAT",
      "Plataforma",
    ]);
    expect(grupos.map((g) => g.secciones.map((s) => s.modulo.id))).toEqual([
      ["tablero"],
      ["proyectos", "obra"],
      ["ventas"],
      ["compras", "inventario"],
      ["finanzas", "contabilidad"],
      ["catalogos", "administracion"],
    ]);
  });

  it("seccionesVisibles conserva el orden del registro", () => {
    const secciones = seccionesVisibles(
      MODULOS_ORIGINALES,
      MODULOS_ORIGINALES.map((m) => m.id),
      TODAS,
      rol("rol-director"),
    );
    expect(secciones.map((s) => s.modulo.id)).toEqual(
      MODULOS_ORIGINALES.map((m) => m.id),
    );
  });

  it("el Jefe de mantenimiento ve Personal solo con Capacitación y la Plantilla le da SIN_PERMISO (sub-plan 16b)", () => {
    const mantenimiento = rol("rol-mantenimiento");
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, mantenimiento);
    expect(
      secciones.find((s) => s.modulo.id === "personal")?.items.map((i) => i.ruta),
    ).toEqual(["/personal/capacitacion"]);
    const sesion = { usuario: activo, rol: mantenimiento };
    expect(
      decidirAcceso("/personal/capacitacion", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
    expect(
      decidirAcceso("/personal/plantilla", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("SIN_PERMISO");
    const director = { usuario: activo, rol: rol("rol-director") };
    expect(
      decidirAcceso("/personal/plantilla", director, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
  });

  it("el Director ve el tablero operativo, por sucursal y los reportes programados en su menú de Tablero; un rol de negocio no (sub-plan 17)", () => {
    const nuevas = ["/tablero/operativo", "/tablero/sucursales", "/tablero/programados"];
    const director = rol("rol-director");
    const tablero = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, director).find(
      (s) => s.modulo.id === "tablero",
    );
    expect(tablero?.items.map((i) => i.ruta)).toEqual(expect.arrayContaining(nuevas));
    for (const id of ["rol-gerente-ventas", "rol-finanzas", "rol-control-obra"]) {
      const sesion = { usuario: activo, rol: rol(id) };
      const delRol = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, rol(id))
        .flatMap((s) => s.items)
        .map((i) => i.ruta);
      for (const ruta of nuevas) {
        expect(delRol, `${id}: ${ruta}`).not.toContain(ruta);
        expect(
          decidirAcceso(ruta, sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
          `${id}: ${ruta}`,
        ).toBe("SIN_PERMISO");
      }
    }
  });

  it("el Vendedor ve el Copiloto de ventas y el de operación le da SIN_PERMISO (sub-plan 18)", () => {
    const sesion = { usuario: activo, rol: rol("rol-vendedor") };
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, sesion.rol);
    expect(
      secciones.find((s) => s.modulo.id === "copiloto")?.items.map((i) => i.ruta),
    ).toEqual(["/copiloto/comercial"]);
    expect(
      decidirAcceso("/copiloto/comercial", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
    expect(
      decidirAcceso("/copiloto/operacion", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("SIN_PERMISO");
  });

  it("el Contador ve Gestión fiscal y el Centro de inteligencia le da SIN_PERMISO (sub-plan 18b)", () => {
    const sesion = { usuario: activo, rol: rol("rol-contador") };
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, sesion.rol);
    expect(
      secciones.find((s) => s.modulo.id === "copiloto")?.items.map((i) => i.ruta),
    ).toEqual(["/copiloto/fiscal"]);
    expect(
      decidirAcceso("/copiloto/fiscal", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("PASAR");
    expect(
      decidirAcceso("/copiloto/inteligencia", sesion, MODULOS_COMPLETOS, TODAS, MODULOS),
    ).toBe("SIN_PERMISO");
  });
});

describe("gruposDeNavegacion", () => {
  const portalesDe = (id: string) =>
    seccionesVisibles(MODULOS, MODULOS_COMPLETOS, TODAS, rol(id)).find(
      (s) => s.modulo.id === "portales",
    )?.items ?? [];

  it("el Administrador ve los portales con un encabezado por público", () => {
    expect(
      gruposDeNavegacion(portalesDe("rol-admin")).map((g) => [g.titulo, g.items.length]),
    ).toEqual([
      ["Proveedor", 6],
      ["Cliente", 5],
      ["Inversionista", 3],
      ["Paciente", 3],
    ]);
  });

  it("un usuario externo ve solo las suyas, sin encabezado", () => {
    expect(
      gruposDeNavegacion(portalesDe("rol-paciente")).map((g) => [
        g.titulo,
        g.items.length,
      ]),
    ).toEqual([[undefined, 3]]);
  });
});
