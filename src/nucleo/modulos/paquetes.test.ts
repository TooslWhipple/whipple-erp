import { Circle } from "lucide-react";
import { describe, expect, it } from "vitest";

import { MODULOS_ORIGINALES as MODULOS } from "@/modulos/pruebas";

import {
  PAQUETES,
  alEncenderSolucion,
  modulosActivosDe,
  puedeApagarseSolucion,
  solucionesDePaquete,
} from "./paquetes";
import type { IdSolucion } from "./soluciones";
import type { ManifiestoModulo } from "./tipos";

const ESENCIALES: IdSolucion[] = ["tablero-ejecutivo", "administracion-y-roles"];

/** Módulo de ejemplo que requiere Control de obra: prueba el cierre transitivo. */
const portales: ManifiestoModulo = {
  id: "portales",
  nombre: "Portales",
  descripcion: "",
  icono: Circle,
  area: "Portales y clientes",
  esencial: false,
  requiere: ["obra"],
  soluciones: ["portal-de-proveedores"],
  navegacion: [],
  recursos: [],
};

/** Módulo de ejemplo que declara la solución autorizaciones. */
const bandeja: ManifiestoModulo = {
  id: "bandeja",
  nombre: "Mi bandeja",
  descripcion: "",
  icono: Circle,
  area: "Plataforma",
  esencial: false,
  requiere: [],
  soluciones: ["autorizaciones"],
  navegacion: [],
  recursos: [],
};

describe("paquetes", () => {
  it("define los cinco paquetes del contrato", () => {
    expect(PAQUETES.map((p) => p.id)).toEqual([
      "constructora",
      "distribuidora",
      "plazas",
      "servicios-industriales",
      "completo",
    ]);
  });

  it("el paquete completo prende todas las disponibles", () => {
    expect(solucionesDePaquete("completo", MODULOS)).toContain("buzon-sat");
    expect(solucionesDePaquete("completo", MODULOS)).toContain("control-de-obra");
  });

  it("solo trae disponibles de sus áreas y las bases de los esenciales", () => {
    expect(solucionesDePaquete("distribuidora", MODULOS)).toEqual([
      "tablero-ejecutivo",
      "cuentas-por-cobrar-y-pagar",
      "buzon-sat",
      "ventas-y-crm",
      "compras",
      "inventario-y-almacenes",
      "contabilidad",
      "administracion-y-roles",
    ]);
  });

  it("agrega la primera base de cada módulo requerido, no las demás", () => {
    expect(solucionesDePaquete("servicios-industriales", MODULOS)).toEqual([
      "tablero-ejecutivo",
      "proyectos-y-presupuesto",
      "control-de-obra",
      "cuentas-por-cobrar-y-pagar",
      "administracion-y-roles",
    ]);
  });

  it("el cierre de requeridos es transitivo", () => {
    const soluciones = solucionesDePaquete("plazas", [...MODULOS, portales]);
    expect(soluciones).toContain("portal-de-proveedores");
    expect(soluciones).toContain("control-de-obra");
    expect(soluciones).toContain("proyectos-y-presupuesto");
    expect(soluciones).not.toContain("ventas-y-crm");
    expect(soluciones).not.toContain("compras");
  });

  it("un módulo está activo por esencial, por solución o por requerido", () => {
    expect(modulosActivosDe([], MODULOS)).toEqual([
      "tablero",
      "catalogos",
      "administracion",
    ]);
    expect(modulosActivosDe(["compras"], MODULOS)).toEqual([
      "tablero",
      "finanzas",
      "compras",
      "inventario",
      "catalogos",
      "administracion",
    ]);
  });

  it("rechaza con motivo apagar las bases de los esenciales", () => {
    const activas = solucionesDePaquete("completo", MODULOS);
    for (const id of ESENCIALES) {
      const revision = puedeApagarseSolucion(id, activas, MODULOS);
      expect(revision.puede).toBe(false);
      if (!revision.puede) expect(revision.motivo).toMatch(/esencial/);
    }
  });

  it("autorizaciones, una vez disponible, siempre está prendida", () => {
    const modulos = [...MODULOS, bandeja];
    const activas = solucionesDePaquete("constructora", modulos);
    expect(activas).toContain("autorizaciones");
    const revision = puedeApagarseSolucion("autorizaciones", activas, modulos);
    expect(revision.puede).toBe(false);
    if (!revision.puede) expect(revision.motivo).toMatch(/Autorizaciones/);
  });

  it("con Compras prendido se apaga buzon-sat pero no cuentas-por-cobrar-y-pagar", () => {
    const activas: IdSolucion[] = [
      ...ESENCIALES,
      "cuentas-por-cobrar-y-pagar",
      "buzon-sat",
      "compras",
      "inventario-y-almacenes",
    ];
    expect(puedeApagarseSolucion("buzon-sat", activas, MODULOS)).toEqual({ puede: true });
    const revision = puedeApagarseSolucion(
      "cuentas-por-cobrar-y-pagar",
      activas,
      MODULOS,
    );
    expect(revision.puede).toBe(false);
    if (!revision.puede) expect(revision.motivo).toContain("Compras");
    expect(
      puedeApagarseSolucion(
        "cuentas-por-cobrar-y-pagar",
        [...ESENCIALES, "cuentas-por-cobrar-y-pagar", "buzon-sat"],
        MODULOS,
      ),
    ).toEqual({ puede: true });
  });

  it("encender control-de-obra con solo los esenciales trae sus bases requeridas", () => {
    expect(alEncenderSolucion("control-de-obra", ESENCIALES, MODULOS)).toEqual([
      "tablero-ejecutivo",
      "proyectos-y-presupuesto",
      "control-de-obra",
      "cuentas-por-cobrar-y-pagar",
      "administracion-y-roles",
    ]);
  });

  it("no agrega una base si el módulo requerido ya tiene otra base activa", () => {
    const activas: IdSolucion[] = [...ESENCIALES, "buzon-sat"];
    expect(alEncenderSolucion("compras", activas, MODULOS)).toEqual([
      "tablero-ejecutivo",
      "buzon-sat",
      "compras",
      "inventario-y-almacenes",
      "administracion-y-roles",
    ]);
  });
});
