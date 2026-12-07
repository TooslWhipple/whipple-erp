import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";
import { modulosDePerfil } from "@/nucleo/modulos/perfiles";
import { semillaRoles } from "@/nucleo/sesion/semilla";

import {
  buscarPantallas,
  decidirAcceso,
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
const MODULOS_COMPLETOS = modulosDePerfil("constructora");
const activo = { activo: true };

describe("navegación", () => {
  it("un vendedor no ve secciones de finanzas", () => {
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, rol("rol-vendedor"));
    expect(secciones.map((s) => s.modulo.id)).toEqual(["tablero", "ventas", "catalogos"]);
    const ventas = secciones.find((s) => s.modulo.id === "ventas");
    expect(ventas?.items.map((i) => i.etiqueta)).toEqual([
      "Prospectos",
      "Cotizaciones",
      "Pedidos",
      "Facturación",
      "Vendedores y metas",
      "Solicitudes de cliente",
    ]);
  });

  it("un módulo apagado desaparece de la navegación y su ruta da NO_DISPONIBLE", () => {
    const sinObra = MODULOS_COMPLETOS.filter((id) => id !== "obra");
    const secciones = seccionesVisibles(MODULOS, sinObra, rol("rol-director"));
    expect(secciones.map((s) => s.modulo.id)).not.toContain("obra");
    expect(
      decidirAcceso(
        "/obra/pry-0001",
        { usuario: activo, rol: rol("rol-director") },
        sinObra,
        MODULOS,
      ),
    ).toBe("NO_DISPONIBLE");
  });

  it("una ruta sin permiso da SIN_PERMISO y una permitida PASAR", () => {
    const sesion = { usuario: activo, rol: rol("rol-vendedor") };
    expect(
      decidirAcceso("/finanzas/cuentas-por-cobrar", sesion, MODULOS_COMPLETOS, MODULOS),
    ).toBe("SIN_PERMISO");
    expect(
      decidirAcceso("/ventas/cotizaciones/cot-0001", sesion, MODULOS_COMPLETOS, MODULOS),
    ).toBe("PASAR");
  });

  it("sin sesión da ENTRAR", () => {
    expect(
      decidirAcceso(
        "/tablero",
        { usuario: undefined, rol: undefined },
        MODULOS_COMPLETOS,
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
        MODULOS,
      ),
    ).toBe("ENTRAR");
    expect(
      decidirAcceso(
        "/tablero",
        { usuario: { activo: false }, rol: rol("rol-director") },
        MODULOS_COMPLETOS,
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
        MODULOS,
      ),
    ).toBe("PASAR");
  });

  it('buscarPantallas("polizas") encuentra Pólizas', () => {
    const secciones = seccionesVisibles(MODULOS, MODULOS_COMPLETOS, rol("rol-director"));
    expect(buscarPantallas("polizas", secciones).map((p) => p.item.etiqueta)).toEqual([
      "Pólizas",
    ]);
    expect(buscarPantallas("FINANZAS", secciones)).toHaveLength(5);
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
    expect(rutaDeEntrada(rol("rol-finanzas"), MODULOS_COMPLETOS, MODULOS)).toBe(
      "/finanzas/cuentas-por-cobrar",
    );
    const comercializadora = modulosDePerfil("comercializadora");
    expect(rutaDeEntrada(rol("rol-control-obra"), comercializadora, MODULOS)).toBe(
      "/tablero",
    );
    expect(
      rutaDeEntrada(rol("rol-contratista"), comercializadora, MODULOS),
    ).toBeUndefined();
  });

  it("iniciales", () => {
    expect(iniciales("Alejandro Garza Treviño")).toBe("AG");
    expect(iniciales("martín")).toBe("M");
  });
});
