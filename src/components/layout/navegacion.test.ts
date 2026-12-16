import { describe, expect, it } from "vitest";

import { MODULOS_ORIGINALES } from "@/modulos/pruebas";
import { MODULOS } from "@/modulos/registro";
import { solucionesDisponibles } from "@/nucleo/modulos/soluciones";
import { semillaRoles } from "@/nucleo/sesion/semilla";

import {
  buscarPantallas,
  decidirAcceso,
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
});
