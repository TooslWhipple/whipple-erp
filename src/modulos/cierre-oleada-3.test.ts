import { describe, expect, it } from "vitest";

import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import {
  PAQUETES,
  modulosActivosDe,
  solucionesDePaquete,
  type IdPaquete,
} from "@/nucleo/modulos/paquetes";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { solucionesDisponibles, type IdSolucion } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import { SOLUCIONES_OLEADA_3, problemasDeDeclaracion } from "./pruebas";
import { APORTES, MODULOS } from "./registro";

/*
 * Cierre de la oleada 3 del catálogo 88 (sub-plan 17b): fija el total de
 * soluciones disponibles, que las 32 de la oleada entraron por su módulo, sus
 * rutas (C8.3) y lo que trae cada paquete (C8.9).
 */

/** Las soluciones que la oleada 3 hace disponibles (C8.1). */
const NUEVAS_DE_LA_OLEADA = 32;

/** 44 de la oleada 2 y 32 de la 3. */
const DISPONIBLES_AL_CERRAR = 76;

/** Las que entraron por el manifiesto de un módulo nuevo (C8.1); las demás, por un aporte. */
const POR_MANIFIESTO: readonly IdSolucion[] = [
  "planeador-de-rutas",
  "ruta-del-dia",
  "logistica-con-mapa",
  "plano-de-espacios",
  "alta-de-espacio",
  "recepcion-y-check-in",
  "cajas",
  "pos-con-bascula",
  "punto-de-venta-rapido",
  "balanceo-entre-tiendas",
  "embarques",
  "expedientes-aduanales",
  "costos-logisticos",
  "personal-y-capacitacion",
];

/** Cada ruta de C8.3 con la solución de su pantalla (sin las subrutas del portal del cliente). */
const RUTAS_OLEADA_3: readonly (readonly [string, IdSolucion])[] = [
  ["/logistica/planeador", "planeador-de-rutas"],
  ["/logistica/ruta-del-dia", "ruta-del-dia"],
  ["/logistica/monitor", "logistica-con-mapa"],
  ["/logistica/reparto", "app-de-reparto"],
  ["/logistica/seguimiento", "reparto-con-aviso"],
  ["/logistica/asesores", "app-de-asesores"],
  ["/logistica/recoleccion", "rutas-de-recoleccion"],
  ["/inmuebles/cobranza-de-rentas", "cobranza-de-rentas"],
  ["/espacios/plano", "plano-de-espacios"],
  ["/espacios/oficinas", "alta-de-espacio"],
  ["/espacios/recepcion", "recepcion-y-check-in"],
  ["/portales/cliente", "app-del-cliente"],
  ["/ventas/cotizador", "cotizador"],
  ["/ventas/descuentos", "solicitudes-de-descuento"],
  ["/ventas/promociones", "promociones"],
  ["/ventas/puntos", "programa-de-puntos"],
  ["/obra/licitaciones-de-venta", "licitaciones-y-contratos"],
  ["/obra/contratos-marco", "licitaciones-y-contratos"],
  ["/punto-de-venta/caja", "cajas"],
  ["/punto-de-venta/mostrador", "pos-con-bascula"],
  ["/punto-de-venta/venta-rapida", "punto-de-venta-rapido"],
  ["/punto-de-venta/balanceo", "balanceo-entre-tiendas"],
  ["/comercio-exterior/embarques", "embarques"],
  ["/comercio-exterior/expedientes", "expedientes-aduanales"],
  ["/comercio-exterior/costos", "costos-logisticos"],
  ["/proyectos/servicios", "servicios-activos"],
  ["/proyectos/expedientes", "expediente-por-servicio"],
  ["/proyectos/riesgo", "riesgo-economico"],
  ["/tablero/eficiencia", "eficiencia-semanal"],
  ["/personal/plantilla", "personal-y-capacitacion"],
  ["/personal/capacitacion", "personal-y-capacitacion"],
  ["/tablero/operativo", "tablero-operativo"],
  ["/tablero/sucursales", "tablero-por-sucursal"],
  ["/tablero/programados", "reportes-programados"],
];

/** Lo que cada paquete debe traer y lo que no, en módulos (C8.9). Completo se fija aparte. */
const MODULOS_DE_PAQUETE: readonly {
  paquete: IdPaquete;
  incluye: readonly IdModulo[];
  excluye: readonly IdModulo[];
}[] = [
  {
    paquete: "constructora",
    incluye: [
      "logistica",
      "espacios",
      "comercio-exterior",
      "proyectos",
      "obra",
      "inmuebles",
      "tablero",
    ],
    excluye: ["punto-de-venta", "personal", "portales"],
  },
  {
    paquete: "distribuidora",
    incluye: ["logistica", "comercio-exterior", "punto-de-venta", "ventas", "tablero"],
    excluye: ["proyectos", "obra", "inmuebles", "espacios", "personal", "portales"],
  },
  {
    paquete: "plazas",
    incluye: ["inmuebles", "espacios", "portales", "tablero"],
    excluye: [
      "proyectos",
      "obra",
      "logistica",
      "comercio-exterior",
      "punto-de-venta",
      "personal",
      "ventas",
      "compras",
      "inventario",
    ],
  },
  {
    paquete: "servicios-industriales",
    incluye: ["logistica", "comercio-exterior", "proyectos", "obra", "personal"],
    excluye: ["punto-de-venta", "inmuebles", "espacios", "portales"],
  },
];

function activosDe(paquete: IdPaquete): IdModulo[] {
  return modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS);
}

describe("cierre de la oleada 3", () => {
  it(`hay ${DISPONIBLES_AL_CERRAR} soluciones disponibles`, () => {
    expect(solucionesDisponibles(MODULOS)).toHaveLength(DISPONIBLES_AL_CERRAR);
  });

  it(`las ${NUEVAS_DE_LA_OLEADA} de la oleada 3 son distintas y están todas disponibles`, () => {
    expect(new Set(SOLUCIONES_OLEADA_3).size).toBe(NUEVAS_DE_LA_OLEADA);
    const disponibles = solucionesDisponibles(MODULOS);
    expect(SOLUCIONES_OLEADA_3.filter((id) => !disponibles.includes(id))).toEqual([]);
  });

  it("cada una la declara su módulo, por su manifiesto o por un aporte propio (C8.1)", () => {
    expect(
      problemasDeDeclaracion(SOLUCIONES_OLEADA_3, MODULOS, APORTES, POR_MANIFIESTO),
    ).toEqual([]);
  });

  it("quitar un aporte o una solución de un manifiesto deja la declaración incompleta", () => {
    const sinAporteComercial = APORTES.filter(
      (a) => !a.soluciones?.includes("cotizador"),
    );
    expect(
      problemasDeDeclaracion(["cotizador"], MODULOS, sinAporteComercial, POR_MANIFIESTO),
    ).toEqual(["cotizador: ningún aporte la declara y no entra por manifiesto"]);
    const sinCajas = MODULOS.map((m) => ({
      ...m,
      soluciones: m.soluciones.filter((id) => id !== "cajas"),
    }));
    expect(problemasDeDeclaracion(["cajas"], sinCajas, APORTES, POR_MANIFIESTO)).toEqual([
      "cajas: no está en las soluciones de punto-de-venta",
    ]);
  });

  it(`ninguna etiqueta de pantalla de las ${NUEVAS_DE_LA_OLEADA} nombra un sistema de origen`, () => {
    // El nombre y la descripción de las 88 los vigila `cierre-oleada-2.test.ts`.
    const oleada = new Set(SOLUCIONES_OLEADA_3);
    const nombradas = MODULOS.flatMap((modulo) => modulo.navegacion)
      .filter((item) => item.solucion !== undefined && oleada.has(item.solucion))
      .flatMap((item) =>
        sistemasEn(item.etiqueta).map((sistema) => `${item.ruta}: ${sistema}`),
      );
    expect(nombradas).toEqual([]);
  });

  it("cada ruta de C8.3 resuelve a la pantalla de su solución", () => {
    expect(RUTAS_OLEADA_3).toHaveLength(34);
    for (const [ruta, solucion] of RUTAS_OLEADA_3) {
      const resuelta = resolverRuta(ruta, MODULOS);
      expect(resuelta?.item.ruta, ruta).toBe(ruta);
      expect(resuelta?.item.solucion, ruta).toBe(solucion);
    }
  });

  it("cada paquete trae lo que dice C8.9 y ningún módulo que no le corresponde", () => {
    expect(MODULOS_DE_PAQUETE.map((p) => p.paquete)).toEqual(
      PAQUETES.map((p) => p.id).filter((id) => id !== "completo"),
    );
    for (const { paquete, incluye, excluye } of MODULOS_DE_PAQUETE) {
      const activos = activosDe(paquete);
      expect(
        incluye.filter((id) => !activos.includes(id)),
        `${paquete}: le falta`,
      ).toEqual([]);
      expect(
        excluye.filter((id) => activos.includes(id)),
        `${paquete}: no le corresponde`,
      ).toEqual([]);
    }
  });

  it("Completo prende todo módulo con manifiesto en el registro", () => {
    const activos = activosDe("completo");
    expect(MODULOS).toHaveLength(20);
    expect(MODULOS.map((m) => m.id).filter((id) => !activos.includes(id))).toEqual([]);
    expect(activos).not.toContain("copiloto");
    expect(activos).not.toContain("ganaderia");
  });
});
