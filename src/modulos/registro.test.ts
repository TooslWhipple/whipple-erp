import { describe, expect, it } from "vitest";

import { modulosActivosDe, solucionesDePaquete } from "@/nucleo/modulos/paquetes";
import { resolverRuta, todosLosPermisos } from "@/nucleo/modulos/rutas";
import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import { nombreTipoAutorizacion } from "@/nucleo/autorizaciones/reglas";

import { TIPO_EXCEPCION_DE_CREDITO } from "./finanzas/dominio/credito";
import { TIPO_EXCEPCION } from "./inmuebles/comercializacion/dominio/excepcion";
import { TIPO_AUTORIZACION_REPOSICION } from "./inventario/dominio/reposicion";
import { TIPO_AUTORIZACION_SOBREGIRO } from "./mantenimiento/dominio/presupuesto";
import { MODULOS } from "./registro";

/** Las cuatro soluciones que construye el sub-plan 07 del catálogo 88. */
const PAGOS_Y_CONCILIACION: readonly IdSolucion[] = [
  "pagos-y-conciliacion",
  "discrepancias-de-facturas",
  "cierre-diario-del-asesor",
  "cobranza-multiforma",
];

/**
 * Las soluciones que construye el sub-plan 09 del catálogo 88: cobranza,
 * crédito, hojas de recuperación y contabilidad automática.
 */
const COBRANZA_Y_CONTABILIDAD: readonly IdSolucion[] = [
  "cobranza-automatica",
  "solicitudes-de-credito",
  "credito-y-estado-de-cuenta",
  "hojas-de-recuperacion",
  "contabilidad-automatica",
];

/** Las cuatro soluciones que construye el sub-plan 08 del catálogo 88. */
const CLIENTE_360_Y_WHATSAPP: readonly IdSolucion[] = [
  "cliente-360",
  "identidad-unica-de-cliente",
  "agenda-priorizada",
  "avisos-por-whatsapp",
];

const PAQUETES_DE_ESTE_REGISTRO = [
  "constructora",
  "distribuidora",
  "plazas",
  "servicios-industriales",
  "completo",
] as const;

describe("registro de módulos", () => {
  it("no repite ids y conserva los diez módulos originales", () => {
    const ids = MODULOS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    const originales: [IdModulo, string][] = [
      ["tablero", "Tablero"],
      ["proyectos", "Proyectos"],
      ["obra", "Control de obra"],
      ["finanzas", "Finanzas"],
      ["ventas", "Ventas"],
      ["compras", "Compras"],
      ["inventario", "Inventario"],
      ["contabilidad", "Contabilidad"],
      ["catalogos", "Catálogos"],
      ["administracion", "Administración"],
    ];
    for (const [id, nombre] of originales) {
      expect(MODULOS.find((m) => m.id === id)?.nombre, id).toBe(nombre);
    }
    expect(MODULOS.filter((m) => m.esencial).map((m) => m.id)).toEqual([
      "tablero",
      "catalogos",
      "administracion",
    ]);
  });

  it("toda pantalla de un módulo no esencial declara su solución", () => {
    for (const modulo of MODULOS.filter((m) => !m.esencial)) {
      for (const item of modulo.navegacion) {
        expect(item.solucion, item.ruta).toBeDefined();
      }
    }
  });

  it("la solución de cada pantalla es una de las que declara su módulo", () => {
    for (const modulo of MODULOS) {
      for (const item of modulo.navegacion) {
        if (item.solucion) {
          expect(modulo.soluciones, item.ruta).toContain(item.solucion);
        }
      }
    }
  });

  it("cada solución declarada pertenece a su módulo en el catálogo", () => {
    for (const modulo of MODULOS) {
      for (const id of modulo.soluciones) {
        expect(solucionDe(id).modulo, id).toBe(modulo.id);
      }
    }
  });

  it("no hay rutas ni códigos de permiso repetidos", () => {
    const rutas = MODULOS.flatMap((m) => m.navegacion.map((item) => item.ruta));
    expect(new Set(rutas).size).toBe(rutas.length);
    const codigos = todosLosPermisos(MODULOS);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it("todo recurso incluye la acción ver", () => {
    for (const modulo of MODULOS) {
      for (const recurso of modulo.recursos) {
        expect(recurso.acciones, `${modulo.id}.${recurso.id}`).toContain("ver");
      }
    }
  });

  it("cada pantalla exige el ver de un recurso de su módulo", () => {
    const codigos = new Set(todosLosPermisos(MODULOS));
    for (const modulo of MODULOS) {
      for (const item of modulo.navegacion) {
        expect(item.permiso.startsWith(`${modulo.id}.`)).toBe(true);
        expect(item.permiso.endsWith(".ver")).toBe(true);
        expect(codigos.has(item.permiso), item.permiso).toBe(true);
      }
    }
  });

  it("las dependencias requiere existen y no forman ciclos", () => {
    const ids = new Set(MODULOS.map((m) => m.id));
    const visitando = new Set<IdModulo>();
    const terminados = new Set<IdModulo>();
    const visitar = (id: IdModulo) => {
      if (terminados.has(id)) return;
      expect(visitando.has(id), `ciclo en ${id}`).toBe(false);
      visitando.add(id);
      const modulo = MODULOS.find((m) => m.id === id);
      for (const requerido of modulo?.requiere ?? []) {
        expect(ids.has(requerido)).toBe(true);
        visitar(requerido);
      }
      visitando.delete(id);
      terminados.add(id);
    };
    MODULOS.forEach((m) => visitar(m.id));
  });

  it("resolverRuta asigna /ventas/cotizaciones/abc a Cotizaciones", () => {
    expect(resolverRuta("/ventas/cotizaciones/abc", MODULOS)?.item.etiqueta).toBe(
      "Cotizaciones",
    );
    expect(resolverRuta("/obra/pry-0001", MODULOS)?.modulo.id).toBe("obra");
    expect(resolverRuta("/mis-licitaciones/lic-1", MODULOS)?.item.permiso).toBe(
      "obra.portal-contratista.ver",
    );
    expect(resolverRuta("/no-existe", MODULOS)).toBeUndefined();
  });

  it("los paquetes de la oleada 1 prenden los módulos que dice su descripción", () => {
    const OLEADA_1: IdModulo[] = [
      "tablero",
      "proyectos",
      "obra",
      "finanzas",
      "ventas",
      "compras",
      "inventario",
      "contabilidad",
      "catalogos",
      "administracion",
      "bandeja",
      "mapas",
      "inmuebles",
      "mantenimiento",
      "portales",
    ];
    const activos = (paquete: "distribuidora" | "plazas") =>
      modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS)
        .filter((id) => OLEADA_1.includes(id))
        .sort();
    expect(activos("distribuidora")).toEqual(
      [
        "tablero",
        "finanzas",
        "ventas",
        "compras",
        "inventario",
        "contabilidad",
        "catalogos",
        "administracion",
        "bandeja",
        "mapas",
        "mantenimiento",
      ].sort(),
    );
    expect(activos("plazas")).toEqual(
      [
        "tablero",
        "bandeja",
        "inmuebles",
        "mantenimiento",
        "finanzas",
        "contabilidad",
        "catalogos",
        "administracion",
        "portales",
      ].sort(),
    );
  });

  it("el portal de proveedores (sub-plan 10c) estrena portales sin arrastrar módulos y entra con el área Portales y clientes", () => {
    const portales = MODULOS.find((m) => m.id === "portales");
    expect(portales?.requiere).toEqual([]);
    expect(portales?.soluciones).toEqual(["portal-de-proveedores"]);
    const activos = (paquete: Parameters<typeof solucionesDePaquete>[0]) =>
      modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS);
    for (const paquete of ["plazas", "completo"] as const) {
      expect(solucionesDePaquete(paquete, MODULOS), paquete).toContain(
        "portal-de-proveedores",
      );
      expect(activos(paquete), paquete).toContain("portales");
    }
    for (const paquete of [
      "constructora",
      "distribuidora",
      "servicios-industriales",
    ] as const) {
      expect(activos(paquete), paquete).not.toContain("portales");
    }
    expect(activos("plazas")).not.toContain("compras");
    expect(activos("plazas")).not.toContain("inventario");

    const pedidos = resolverRuta("/portales/proveedor/pedidos?id=oc-emi-0004", MODULOS);
    expect(pedidos?.item.etiqueta).toBe("Pedidos");
    expect(pedidos?.item.permiso).toBe("portales.proveedor-pedidos.ver");
    expect(resolverRuta("/portales/proveedor", MODULOS)?.item.etiqueta).toBe("Inicio");
  });

  it("las soluciones de conciliación y pagos entran con el área Finanzas y SAT", () => {
    const CON_FINANZAS = ["constructora", "distribuidora", "plazas", "completo"] as const;
    for (const solucion of PAGOS_Y_CONCILIACION) {
      for (const paquete of CON_FINANZAS) {
        expect(solucionesDePaquete(paquete, MODULOS), `${paquete} ${solucion}`).toContain(
          solucion,
        );
      }
      expect(solucionesDePaquete("servicios-industriales", MODULOS)).not.toContain(
        solucion,
      );
    }
  });

  it("las soluciones de cobranza y contabilidad automática entran con el área Finanzas y SAT", () => {
    const CON_FINANZAS = ["constructora", "distribuidora", "plazas", "completo"] as const;
    for (const solucion of COBRANZA_Y_CONTABILIDAD) {
      for (const paquete of CON_FINANZAS) {
        expect(solucionesDePaquete(paquete, MODULOS), `${paquete} ${solucion}`).toContain(
          solucion,
        );
      }
      expect(solucionesDePaquete("servicios-industriales", MODULOS)).not.toContain(
        solucion,
      );
    }
  });

  it("las soluciones del sub-plan 08 entran en los paquetes de su área", () => {
    const de = (paquete: Parameters<typeof solucionesDePaquete>[0]) =>
      solucionesDePaquete(paquete, MODULOS);
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(de(paquete), paquete).toContain("identidad-unica-de-cliente");
    }
    for (const paquete of ["distribuidora", "completo"] as const) {
      for (const solucion of CLIENTE_360_Y_WHATSAPP) {
        expect(de(paquete), `${paquete} ${solucion}`).toContain(solucion);
      }
    }
    for (const paquete of ["constructora", "plazas", "servicios-industriales"] as const) {
      expect(de(paquete), paquete).not.toContain("cliente-360");
      expect(de(paquete), paquete).not.toContain("agenda-priorizada");
    }
    expect(de("plazas")).not.toContain("avisos-por-whatsapp");
  });

  it("Constructora y Servicios industriales ganan Ventas solo con Avisos por WhatsApp", () => {
    for (const paquete of ["constructora", "servicios-industriales"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(soluciones, paquete).toContain("avisos-por-whatsapp");
      expect(soluciones, paquete).not.toContain("ventas-y-crm");
      const activos = modulosActivosDe(soluciones, MODULOS);
      const sinAvisos = modulosActivosDe(
        soluciones.filter((id) => id !== "avisos-por-whatsapp"),
        MODULOS,
      );
      expect(sinAvisos, paquete).not.toContain("ventas");
      expect([...activos].sort(), paquete).toEqual([...sinAvisos, "ventas"].sort());
      expect(activos, paquete).toContain("finanzas");
      expect(activos, paquete).toContain("catalogos");
    }
    for (const paquete of ["distribuidora", "plazas", "completo"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(modulosActivosDe(soluciones, MODULOS), paquete).toEqual(
        modulosActivosDe(
          soluciones.filter((id) => !CLIENTE_360_Y_WHATSAPP.includes(id)),
          MODULOS,
        ),
      );
    }
    expect(
      modulosActivosDe(solucionesDePaquete("plazas", MODULOS), MODULOS),
    ).not.toContain("ventas");
  });

  it("las soluciones de abasto en inventario (sub-plan 10) entran con el área Compras e inventario", () => {
    const abasto: readonly IdSolucion[] = [
      "mercancia-danada",
      "inventario-visual",
      "control-de-cascos",
    ];
    for (const paquete of ["constructora", "distribuidora", "completo"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of abasto) {
        expect(soluciones, `${paquete} ${solucion}`).toContain(solucion);
      }
    }
    for (const paquete of ["plazas", "servicios-industriales"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of abasto) {
        expect(soluciones, `${paquete} ${solucion}`).not.toContain(solucion);
      }
    }
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(modulosActivosDe(soluciones, MODULOS), paquete).toEqual(
        modulosActivosDe(
          soluciones.filter((id) => !abasto.includes(id)),
          MODULOS,
        ),
      );
    }
  });

  it("compras trae las cinco pantallas del abasto (sub-plan 10b) y entran con el área Compras e inventario", () => {
    const abasto: readonly IdSolucion[] = [
      "pedidos-y-backorder",
      "recepcion-de-mercancia",
      "recepcion-con-documentos",
      "planeacion-mrp",
      "scorecard-de-proveedores",
    ];
    const compras = MODULOS.find((m) => m.id === "compras");
    expect(
      compras?.navegacion
        .filter((item) => item.solucion !== "compras")
        .map((item) => [item.ruta, item.solucion]),
    ).toEqual([
      ["/compras/pedidos", "pedidos-y-backorder"],
      ["/compras/recepciones", "recepcion-de-mercancia"],
      ["/compras/llegadas", "recepcion-con-documentos"],
      ["/compras/planeacion", "planeacion-mrp"],
      ["/compras/scorecard", "scorecard-de-proveedores"],
    ]);
    expect(compras?.soluciones).toEqual(expect.arrayContaining([...abasto]));
    expect(
      resolverRuta("/compras/recepciones/rec-0001/etiquetas", MODULOS)?.item.permiso,
    ).toBe("compras.recepciones.ver");
    for (const paquete of ["constructora", "distribuidora", "completo"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of abasto) {
        expect(soluciones, `${paquete} ${solucion}`).toContain(solucion);
      }
    }
    for (const paquete of ["plazas", "servicios-industriales"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of abasto) {
        expect(soluciones, `${paquete} ${solucion}`).not.toContain(solucion);
      }
    }
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(modulosActivosDe(soluciones, MODULOS), paquete).toEqual(
        modulosActivosDe(
          soluciones.filter((id) => !abasto.includes(id)),
          MODULOS,
        ),
      );
    }
  });

  it("todo tipo de autorización de demostración tiene nombre declarado", () => {
    const tipos = new Set(
      MODULOS.flatMap((m) => m.autorizacionesDemo?.("2026-12-13") ?? []).map(
        (a) => a.tipo,
      ),
    );
    expect(tipos.size).toBeGreaterThan(0);
    for (const tipo of [
      ...tipos,
      TIPO_EXCEPCION,
      TIPO_AUTORIZACION_SOBREGIRO,
      TIPO_EXCEPCION_DE_CREDITO,
      TIPO_AUTORIZACION_REPOSICION,
    ]) {
      expect(nombreTipoAutorizacion(tipo, MODULOS)).not.toBe("Autorización");
    }
  });
});
