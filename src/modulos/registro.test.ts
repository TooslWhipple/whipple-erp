import { describe, expect, it } from "vitest";

import { modulosActivosDe, solucionesDePaquete } from "@/nucleo/modulos/paquetes";
import { resolverRuta, todosLosPermisos } from "@/nucleo/modulos/rutas";
import {
  solucionDe,
  solucionesDisponibles,
  type IdSolucion,
} from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import { nombreTipoAutorizacion } from "@/nucleo/autorizaciones/reglas";

import { TIPO_EXCEPCION_DE_CREDITO } from "./finanzas/dominio/credito";
import { TIPO_EXCEPCION } from "./inmuebles/comercializacion/dominio/excepcion";
import { TIPO_AUTORIZACION_REPOSICION } from "./inventario/dominio/reposicion";
import { TIPO_AUTORIZACION_GASOLINA } from "./logistica/datos/demo";
import { TIPO_AUTORIZACION_SOBREGIRO } from "./mantenimiento/dominio/presupuesto";
import { MODULOS } from "./registro";
import { TIPO_AUTORIZACION_COTIZADOR } from "./ventas/dominio/cotizador";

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

/** Las tres soluciones que construye el sub-plan 11b del catálogo 88. */
const APP_DE_CAMPO: readonly IdSolucion[] = [
  "app-de-reparto",
  "reparto-con-aviso",
  "app-de-asesores",
];

/** La solución que construye el sub-plan 11c del catálogo 88. */
const RECOLECCION: IdSolucion = "rutas-de-recoleccion";

/** La solución nueva del sub-plan 12 del catálogo 88. */
const COBRANZA_DE_RENTAS: IdSolucion = "cobranza-de-rentas";

/** Las cuatro soluciones del sub-plan 13 del catálogo 88 y su pantalla: ruta, etiqueta y permiso. */
const COMERCIAL: readonly (readonly [IdSolucion, string, string, string])[] = [
  ["cotizador", "/ventas/cotizador", "Cotizador", "ventas.cotizador.ver"],
  [
    "solicitudes-de-descuento",
    "/ventas/descuentos",
    "Solicitudes de descuento",
    "ventas.descuentos.ver",
  ],
  ["promociones", "/ventas/promociones", "Promociones", "ventas.promociones.ver"],
  ["programa-de-puntos", "/ventas/puntos", "Programa de puntos", "ventas.puntos.ver"],
];

/** La solución del sub-plan 13b del catálogo 88 y sus dos pantallas: ruta y permiso. */
const LICITACIONES_Y_CONTRATOS: IdSolucion = "licitaciones-y-contratos";
const PANTALLAS_DE_LICITACIONES_Y_CONTRATOS: readonly (readonly [string, string])[] = [
  ["/obra/licitaciones-de-venta", "obra.licitaciones-de-venta.ver"],
  ["/obra/contratos-marco", "obra.contratos-marco.ver"],
];

/** Las cinco pantallas del sub-plan 12: ruta, permiso y solución. */
const PANTALLAS_DE_OPERACION_DE_PLAZAS: readonly (readonly [
  string,
  string,
  IdSolucion,
])[] = [
  ["/inmuebles/cobranza-de-rentas", "inmuebles.rentas.ver", "cobranza-de-rentas"],
  ["/inmuebles/tablero-de-plaza", "inmuebles.tablero-de-plaza.ver", "erp-de-plazas"],
  ["/inmuebles/servicio-a-clientes", "inmuebles.casos.ver", "erp-de-plazas"],
  ["/inmuebles/comisiones", "inmuebles.comisiones.ver", "erp-de-plazas"],
  ["/inmuebles/campanas", "inmuebles.campanas.ver", "erp-de-plazas"],
];

/** Las cinco pantallas del portal del cliente (sub-plan 12b): ruta, etiqueta y permiso. */
const PANTALLAS_DEL_CLIENTE: readonly (readonly [string, string, string])[] = [
  ["/portales/cliente", "Inicio del cliente", "portales.cliente-inicio.ver"],
  ["/portales/cliente/rentas", "Mis rentas", "portales.cliente-rentas.ver"],
  [
    "/portales/cliente/estado-de-cuenta",
    "Estado de cuenta del cliente",
    "portales.cliente-estado-de-cuenta.ver",
  ],
  ["/portales/cliente/casos", "Mis casos", "portales.cliente-casos.ver"],
  ["/portales/cliente/salas", "Reservar sala", "portales.cliente-salas.ver"],
];

/** Las tres soluciones de espacios del sub-plan 12b. */
const SOLUCIONES_DE_ESPACIOS: readonly IdSolucion[] = [
  "plano-de-espacios",
  "alta-de-espacio",
  "recepcion-y-check-in",
];

/** Las cuatro pantallas del punto de venta (sub-plan 14): solución, ruta, etiqueta y permiso. */
const PUNTO_DE_VENTA: readonly (readonly [IdSolucion, string, string, string])[] = [
  ["cajas", "/punto-de-venta/caja", "Caja", "punto-de-venta.caja.ver"],
  [
    "pos-con-bascula",
    "/punto-de-venta/mostrador",
    "Mostrador",
    "punto-de-venta.mostrador.ver",
  ],
  [
    "punto-de-venta-rapido",
    "/punto-de-venta/venta-rapida",
    "Venta rápida",
    "punto-de-venta.venta-rapida.ver",
  ],
  [
    "balanceo-entre-tiendas",
    "/punto-de-venta/balanceo",
    "Balanceo entre tiendas",
    "punto-de-venta.balanceo.ver",
  ],
];

/** Las tres pantallas de comercio exterior (sub-plan 15): solución, ruta, etiqueta y permiso. */
const COMERCIO_EXTERIOR: readonly (readonly [IdSolucion, string, string, string])[] = [
  [
    "embarques",
    "/comercio-exterior/embarques",
    "Embarques",
    "comercio-exterior.embarques.ver",
  ],
  [
    "expedientes-aduanales",
    "/comercio-exterior/expedientes",
    "Expedientes aduanales",
    "comercio-exterior.expedientes.ver",
  ],
  [
    "costos-logisticos",
    "/comercio-exterior/costos",
    "Costos logísticos",
    "comercio-exterior.costos.ver",
  ],
];

/** Los copilotos del sub-plan 18: solución, ruta, etiqueta y permiso. */
const COPILOTOS: readonly (readonly [IdSolucion, string, string, string])[] = [
  [
    "copiloto-operacion",
    "/copiloto/operacion",
    "Copiloto de operación",
    "copiloto.operacion.ver",
  ],
  ["copiloto-abasto", "/copiloto/abasto", "Copiloto de abasto", "copiloto.abasto.ver"],
  [
    "copiloto-comercial",
    "/copiloto/comercial",
    "Copiloto de ventas",
    "copiloto.comercial.ver",
  ],
];

/** Las tres soluciones de logística del sub-plan 11. */
const RUTAS_Y_LOGISTICA: readonly IdSolucion[] = [
  "planeador-de-rutas",
  "ruta-del-dia",
  "logistica-con-mapa",
];

/** Las tres soluciones de servicios del sub-plan 16 (módulo `proyectos`): solución, ruta, etiqueta y permiso. */
const SERVICIOS: readonly (readonly [IdSolucion, string, string, string])[] = [
  [
    "servicios-activos",
    "/proyectos/servicios",
    "Servicios activos",
    "proyectos.servicios.ver",
  ],
  [
    "expediente-por-servicio",
    "/proyectos/expedientes",
    "Expediente por servicio",
    "proyectos.expedientes.ver",
  ],
  ["riesgo-economico", "/proyectos/riesgo", "Riesgo económico", "proyectos.riesgo.ver"],
];

/** Las dos pantallas de personal (sub-plan 16b): ruta, etiqueta y permiso. */
const PERSONAL: readonly (readonly [string, string, string])[] = [
  ["/personal/plantilla", "Plantilla", "personal.plantilla.ver"],
  ["/personal/capacitacion", "Capacitación", "personal.capacitacion.ver"],
];

/** Las tres soluciones de dirección y analítica (sub-plan 17): ruta, etiqueta y permiso. */
const DIRECCION: readonly (readonly [IdSolucion, string, string, string])[] = [
  [
    "tablero-operativo",
    "/tablero/operativo",
    "Tablero operativo",
    "tablero.operativo.ver",
  ],
  [
    "tablero-por-sucursal",
    "/tablero/sucursales",
    "Tablero por sucursal",
    "tablero.sucursales.ver",
  ],
  [
    "reportes-programados",
    "/tablero/programados",
    "Reportes programados",
    "tablero.programados.ver",
  ],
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

  /*
   * Sin módulos raros: los módulos activos de cada paquete con el registro de
   * hoy. Cada hijo de la oleada 3 agrega los módulos de C8.9 solo a la lista
   * de su paquete; si un módulo llega a otro paquete, esta prueba lo delata.
   */
  it("con el registro de hoy, cada paquete prende exactamente sus módulos", () => {
    const ACTIVOS_DE_HOY: Record<Parameters<typeof solucionesDePaquete>[0], IdModulo[]> =
      {
        constructora: [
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
          "logistica",
          "espacios",
          "comercio-exterior",
          "copiloto",
        ],
        distribuidora: [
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
          "logistica",
          "punto-de-venta",
          "comercio-exterior",
          "copiloto",
        ],
        plazas: [
          "tablero",
          "finanzas",
          "contabilidad",
          "catalogos",
          "administracion",
          "bandeja",
          "inmuebles",
          "mantenimiento",
          "portales",
          "espacios",
          "copiloto",
        ],
        "servicios-industriales": [
          "tablero",
          "proyectos",
          "obra",
          "finanzas",
          "ventas",
          "catalogos",
          "administracion",
          "bandeja",
          "mapas",
          "mantenimiento",
          "logistica",
          "comercio-exterior",
          "personal",
          "copiloto",
        ],
        completo: [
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
          "logistica",
          "espacios",
          "punto-de-venta",
          "comercio-exterior",
          "personal",
          "copiloto",
          "ganaderia",
        ],
      };
    for (const [paquete, esperados] of Object.entries(ACTIVOS_DE_HOY)) {
      const activos = modulosActivosDe(
        solucionesDePaquete(paquete as keyof typeof ACTIVOS_DE_HOY, MODULOS),
        MODULOS,
      );
      expect([...activos].sort(), paquete).toEqual([...esperados].sort());
    }
  });

  it("el portal de proveedores (sub-plan 10c) estrena portales sin arrastrar módulos y entra con el área Portales y clientes", () => {
    const portales = MODULOS.find((m) => m.id === "portales");
    expect(portales?.requiere).toEqual([]);
    expect(portales?.soluciones).toEqual([
      "portal-de-proveedores",
      "app-del-cliente",
      "portal-de-inversionistas",
      "app-de-salud",
    ]);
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
      TIPO_AUTORIZACION_GASOLINA,
      TIPO_AUTORIZACION_COTIZADOR,
    ]) {
      expect(nombreTipoAutorizacion(tipo, MODULOS)).not.toBe("Autorización");
    }
  });

  it("logística (sub-plan 11) entra en Constructora, Distribuidora, Servicios industriales y Completo sin requerir módulos", () => {
    const logistica = MODULOS.find((m) => m.id === "logistica");
    expect(logistica?.requiere).toEqual([]);
    expect(logistica?.area).toBe("Campo y logística");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const activos = modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS);
      expect(activos.includes("logistica"), paquete).toBe(paquete !== "plazas");
    }
    const monitor = resolverRuta("/logistica/monitor", MODULOS);
    expect(monitor?.item.etiqueta).toBe("Monitor de unidades");
    expect(monitor?.item.permiso).toBe("logistica.monitor.ver");
    expect(monitor?.item.solucion).toBe("logistica-con-mapa");
  });

  it("la app de campo (sub-plan 11b) entra en los paquetes con Campo y logística y no en Plazas", () => {
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of APP_DE_CAMPO) {
        expect(soluciones.includes(solucion), `${paquete} ${solucion}`).toBe(
          paquete !== "plazas",
        );
      }
    }
    for (const paquete of ["distribuidora", "completo"] as const) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of [...RUTAS_Y_LOGISTICA, ...APP_DE_CAMPO]) {
        expect(soluciones, `${paquete} ${solucion}`).toContain(solucion);
      }
    }
    const dePlazas = solucionesDePaquete("plazas", MODULOS);
    for (const solucion of [...RUTAS_Y_LOGISTICA, ...APP_DE_CAMPO]) {
      expect(dePlazas, solucion).not.toContain(solucion);
    }
    const pantallas = [
      ["/logistica/reparto", "App de reparto", "logistica.reparto.ver", "app-de-reparto"],
      [
        "/logistica/seguimiento",
        "Seguimiento al cliente",
        "logistica.seguimiento.ver",
        "reparto-con-aviso",
      ],
      [
        "/logistica/asesores",
        "App de asesores",
        "logistica.asesores.ver",
        "app-de-asesores",
      ],
    ] as const;
    for (const [ruta, etiqueta, permiso, solucion] of pantallas) {
      const resuelta = resolverRuta(ruta, MODULOS);
      expect(resuelta?.modulo.id, ruta).toBe("logistica");
      expect(resuelta?.item.etiqueta, ruta).toBe(etiqueta);
      expect(resuelta?.item.permiso, ruta).toBe(permiso);
      expect(resuelta?.item.solucion, ruta).toBe(solucion);
    }
  });

  it("las rutas de recolección (sub-plan 11c) quedan disponibles en Constructora, Distribuidora, Servicios industriales y Completo, no en Plazas", () => {
    expect(solucionesDisponibles(MODULOS)).toContain(RECOLECCION);
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(soluciones.includes(RECOLECCION), paquete).toBe(paquete !== "plazas");
    }
    const logistica = MODULOS.find((m) => m.id === "logistica");
    expect(logistica?.requiere).toEqual([]);
    const pantalla = resolverRuta("/logistica/recoleccion", MODULOS);
    expect(pantalla?.modulo.id).toBe("logistica");
    expect(pantalla?.item.etiqueta).toBe("Recolección de residuos");
    expect(pantalla?.item.permiso).toBe("logistica.recoleccion.ver");
    expect(pantalla?.item.solucion).toBe(RECOLECCION);
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "logistica.recoleccion.ver",
        "logistica.recoleccion.crear",
        "logistica.recoleccion.operar",
        "logistica.recoleccion.cancelar",
      ]),
    );
  });

  it("la cobranza de rentas (sub-plan 12) entra a Constructora, Plazas y Completo, y sus cinco pantallas resuelven a su solución", () => {
    expect(solucionesDisponibles(MODULOS)).toContain(COBRANZA_DE_RENTAS);
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes(COBRANZA_DE_RENTAS),
        paquete,
      ).toBe(paquete !== "distribuidora" && paquete !== "servicios-industriales");
    }
    for (const [ruta, permiso, solucion] of PANTALLAS_DE_OPERACION_DE_PLAZAS) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("inmuebles");
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "inmuebles.rentas.operar",
        "inmuebles.casos.crear",
        "inmuebles.casos.atender",
        "inmuebles.comisiones.configurar",
        "inmuebles.campanas.editar",
      ]),
    );
  });

  it("espacios (sub-plan 12b) entra a Constructora, Plazas y Completo sin requerir ni arrastrar módulos", () => {
    const espacios = MODULOS.find((m) => m.id === "espacios");
    expect(espacios?.requiere).toEqual([]);
    expect(espacios?.area).toBe("Inmobiliario y terrenos");
    expect(espacios?.esencial).toBe(false);
    expect(espacios?.soluciones).toEqual(SOLUCIONES_DE_ESPACIOS);
    for (const solucion of SOLUCIONES_DE_ESPACIOS) {
      expect(solucionesDisponibles(MODULOS), solucion).toContain(solucion);
    }
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const activos = modulosActivosDe(solucionesDePaquete(paquete, MODULOS), MODULOS);
      expect(activos.includes("espacios"), paquete).toBe(
        paquete === "constructora" || paquete === "plazas" || paquete === "completo",
      );
    }
    const plano = resolverRuta("/espacios/plano", MODULOS);
    expect(plano?.modulo.id).toBe("espacios");
    expect(plano?.item.permiso).toBe("espacios.plano.ver");
    expect(plano?.item.solucion).toBe("plano-de-espacios");
    expect(resolverRuta("/espacios/oficinas", MODULOS)?.item.solucion).toBe(
      "alta-de-espacio",
    );
    expect(resolverRuta("/espacios/recepcion", MODULOS)?.item.solucion).toBe(
      "recepcion-y-check-in",
    );
  });

  it("el portal del cliente (sub-plan 12b) entra a Plazas y Completo sin arrastrar Compras, Inventario ni Finanzas", () => {
    expect(solucionesDisponibles(MODULOS)).toContain("app-del-cliente");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes("app-del-cliente"),
        paquete,
      ).toBe(paquete === "plazas" || paquete === "completo");
    }
    const soloElPortal = modulosActivosDe(["app-del-cliente"], MODULOS);
    for (const arrastrado of ["compras", "inventario", "finanzas"] as const) {
      expect(soloElPortal).not.toContain(arrastrado);
    }
    for (const [ruta, etiqueta, permiso] of PANTALLAS_DEL_CLIENTE) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("portales");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe("app-del-cliente");
    }
    expect(resolverRuta("/portales/cliente/rentas?id=x", MODULOS)?.item.etiqueta).toBe(
      "Mis rentas",
    );
    const etiquetas = MODULOS.find((m) => m.id === "portales")?.navegacion.map(
      (item) => item.etiqueta,
    );
    expect(new Set(etiquetas).size).toBe(etiquetas?.length);
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "portales.cliente-rentas.pagar",
        "portales.cliente-casos.crear",
        "portales.cliente-salas.reservar",
      ]),
    );
  });

  it("comercial (sub-plan 13): Distribuidora y Completo prenden sus cuatro soluciones, ningún otro paquete; Ventas queda con doce pantallas y el mismo requiere", () => {
    for (const [solucion, ruta, etiqueta, permiso] of COMERCIAL) {
      expect(solucionesDisponibles(MODULOS), solucion).toContain(solucion);
      for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
        expect(solucionesDePaquete(paquete, MODULOS).includes(solucion), paquete).toBe(
          paquete === "distribuidora" || paquete === "completo",
        );
      }
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("ventas");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(resolverRuta("/ventas/cotizador?id=cot-0001", MODULOS)?.item.solucion).toBe(
      "cotizador",
    );
    const ventas = MODULOS.find((m) => m.id === "ventas");
    expect(ventas?.navegacion).toHaveLength(12);
    expect(ventas?.requiere).toEqual(["catalogos", "finanzas"]);
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "ventas.cotizador.crear",
        "ventas.cotizador.autorizar",
        "ventas.cotizador.autorizar-direccion",
        "ventas.descuentos.solicitar",
        "ventas.descuentos.autorizar",
        "ventas.promociones.editar",
        "ventas.puntos.configurar",
        "ventas.puntos.canjear",
      ]),
    );
  });

  it("licitaciones y contratos (sub-plan 13b) entra a Constructora, Servicios industriales y Completo; sus dos rutas ganan a la del expediente y obra conserva su requiere", () => {
    expect(solucionesDisponibles(MODULOS)).toContain(LICITACIONES_Y_CONTRATOS);
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes(LICITACIONES_Y_CONTRATOS),
        paquete,
      ).toBe(
        paquete === "constructora" ||
          paquete === "servicios-industriales" ||
          paquete === "completo",
      );
    }
    for (const [ruta, permiso] of PANTALLAS_DE_LICITACIONES_Y_CONTRATOS) {
      for (const destino of [ruta, `${ruta}?id=x`]) {
        const pantalla = resolverRuta(destino, MODULOS);
        expect(pantalla?.modulo.id, destino).toBe("obra");
        expect(pantalla?.item.ruta, destino).toBe(ruta);
        expect(pantalla?.item.permiso, destino).toBe(permiso);
        expect(pantalla?.item.solucion, destino).toBe(LICITACIONES_Y_CONTRATOS);
      }
    }
    expect(resolverRuta("/obra/proy-0001", MODULOS)?.item.solucion).toBe(
      "control-de-obra",
    );
    const obra = MODULOS.find((m) => m.id === "obra");
    expect(obra?.requiere).toEqual(["proyectos", "finanzas"]);
    expect(obra?.soluciones).toEqual(["control-de-obra", LICITACIONES_Y_CONTRATOS]);
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "obra.licitaciones-de-venta.decidir",
        "obra.licitaciones-de-venta.escanear",
        "obra.contratos-marco.crear",
        "obra.contratos-marco.editar",
        "obra.contratos-marco.ligar",
      ]),
    );
  });

  it("punto de venta (sub-plan 14): Distribuidora y Completo lo traen con sus cuatro soluciones; los demás paquetes no", () => {
    const modulo = MODULOS.find((m) => m.id === "punto-de-venta");
    expect(modulo?.requiere).toEqual(["ventas", "inventario"]);
    expect(modulo?.area).toBe("Ventas y CRM");
    expect(modulo?.esencial).toBe(false);
    expect(modulo?.soluciones).toEqual(PUNTO_DE_VENTA.map(([solucion]) => solucion));
    for (const [solucion] of PUNTO_DE_VENTA) {
      expect(solucionesDisponibles(MODULOS), solucion).toContain(solucion);
    }
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const trae = paquete === "distribuidora" || paquete === "completo";
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(
        modulosActivosDe(soluciones, MODULOS).includes("punto-de-venta"),
        paquete,
      ).toBe(trae);
      for (const [solucion] of PUNTO_DE_VENTA) {
        expect(soluciones.includes(solucion), `${paquete}: ${solucion}`).toBe(trae);
      }
    }
  });

  it("punto de venta (sub-plan 14): prender solo el balanceo prende ventas e inventario, y cada pantalla resuelve a su solución", () => {
    const activos = modulosActivosDe(["balanceo-entre-tiendas"], MODULOS);
    for (const requerido of ["punto-de-venta", "ventas", "inventario"] as const) {
      expect(activos, requerido).toContain(requerido);
    }
    for (const [solucion, ruta, etiqueta, permiso] of PUNTO_DE_VENTA) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("punto-de-venta");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "punto-de-venta.caja.operar",
        "punto-de-venta.caja.administrar",
        "punto-de-venta.mostrador.vender",
        "punto-de-venta.venta-rapida.vender",
        "punto-de-venta.balanceo.traspasar",
      ]),
    );
  });

  it("comercio exterior (sub-plan 15): Constructora, Distribuidora, Servicios industriales y Completo lo traen; Plazas no", () => {
    const modulo = MODULOS.find((m) => m.id === "comercio-exterior");
    expect(modulo?.requiere).toEqual([]);
    expect(modulo?.area).toBe("Campo y logística");
    expect(modulo?.esencial).toBe(false);
    expect(modulo?.alertas).toBeDefined();
    expect(modulo?.soluciones).toEqual(COMERCIO_EXTERIOR.map(([solucion]) => solucion));
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const trae = paquete !== "plazas";
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(
        modulosActivosDe(soluciones, MODULOS).includes("comercio-exterior"),
        paquete,
      ).toBe(trae);
      for (const [solucion] of COMERCIO_EXTERIOR) {
        expect(soluciones.includes(solucion), `${paquete}: ${solucion}`).toBe(trae);
      }
    }
  });

  it("comercio exterior (sub-plan 15): sin Compras sigue activo y cada ruta resuelve a su pantalla con su permiso", () => {
    const activos = modulosActivosDe(["embarques"], MODULOS);
    expect(activos).toContain("comercio-exterior");
    expect(activos).not.toContain("compras");
    for (const [solucion, ruta, etiqueta, permiso] of COMERCIO_EXTERIOR) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("comercio-exterior");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(resolverRuta("/comercio-exterior/embarques?id=x", MODULOS)?.item.permiso).toBe(
      "comercio-exterior.embarques.ver",
    );
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "comercio-exterior.embarques.crear",
        "comercio-exterior.embarques.editar",
        "comercio-exterior.embarques.avanzar",
        "comercio-exterior.expedientes.crear",
        "comercio-exterior.expedientes.editar",
        "comercio-exterior.expedientes.liberar",
        "comercio-exterior.costos.editar",
      ]),
    );
  });

  it("servicios (sub-plan 16): Constructora, Servicios industriales y Completo traen las tres de proyectos; Distribuidora y Plazas no", () => {
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const trae =
        paquete === "constructora" ||
        paquete === "servicios-industriales" ||
        paquete === "completo";
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      for (const [solucion] of SERVICIOS) {
        expect(soluciones.includes(solucion), `${paquete}: ${solucion}`).toBe(trae);
      }
    }
    const proyectos = MODULOS.find((m) => m.id === "proyectos");
    expect(proyectos?.requiere).toEqual(["catalogos"]);
    expect(proyectos?.soluciones).toEqual([
      "proyectos-y-presupuesto",
      ...SERVICIOS.map(([solucion]) => solucion),
    ]);
  });

  it("servicios (sub-plan 16): Eficiencia semanal entra con Dirección y analítica, no en Servicios industriales", () => {
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes("eficiencia-semanal"),
        paquete,
      ).toBe(paquete !== "servicios-industriales");
    }
    const pantalla = resolverRuta("/tablero/eficiencia", MODULOS);
    expect(pantalla?.modulo.id).toBe("tablero");
    expect(pantalla?.item.permiso).toBe("tablero.eficiencia.ver");
    expect(pantalla?.item.solucion).toBe("eficiencia-semanal");
    expect(todosLosPermisos(MODULOS)).toContain("tablero.eficiencia.exportar");
  });

  it("servicios (sub-plan 16): las rutas de proyectos resuelven a la pantalla más larga, no al detalle de proyecto", () => {
    for (const [solucion, ruta, etiqueta, permiso] of SERVICIOS) {
      for (const destino of [ruta, `${ruta}?id=srv-0001`]) {
        const pantalla = resolverRuta(destino, MODULOS);
        expect(pantalla?.modulo.id, destino).toBe("proyectos");
        expect(pantalla?.item.etiqueta, destino).toBe(etiqueta);
        expect(pantalla?.item.permiso, destino).toBe(permiso);
        expect(pantalla?.item.solucion, destino).toBe(solucion);
      }
    }
    expect(resolverRuta("/proyectos/proy-0001", MODULOS)?.item.solucion).toBe(
      "proyectos-y-presupuesto",
    );
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "proyectos.servicios.crear",
        "proyectos.expedientes.editar",
      ]),
    );
  });

  it("personal (sub-plan 16b): Servicios industriales y Completo lo traen sin prender otro módulo; Constructora, Distribuidora y Plazas no", () => {
    const modulo = MODULOS.find((m) => m.id === "personal");
    expect(modulo?.requiere).toEqual([]);
    expect(modulo?.area).toBe("RH y personal");
    expect(modulo?.esencial).toBe(false);
    expect(modulo?.alertas).toBeDefined();
    expect(modulo?.soluciones).toEqual(["personal-y-capacitacion"]);
    expect(solucionesDisponibles(MODULOS)).toContain("personal-y-capacitacion");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const trae = paquete === "servicios-industriales" || paquete === "completo";
      const soluciones = solucionesDePaquete(paquete, MODULOS);
      expect(soluciones.includes("personal-y-capacitacion"), paquete).toBe(trae);
      expect(modulosActivosDe(soluciones, MODULOS).includes("personal"), paquete).toBe(
        trae,
      );
    }
    expect([...modulosActivosDe(["personal-y-capacitacion"], MODULOS)].sort()).toEqual(
      [...modulosActivosDe([], MODULOS), "personal"].sort(),
    );
  });

  it("personal (sub-plan 16b): cada ruta resuelve a su pantalla con su permiso y su solución", () => {
    for (const [ruta, etiqueta, permiso] of PERSONAL) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("personal");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe("personal-y-capacitacion");
    }
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "personal.plantilla.editar",
        "personal.capacitacion.programar",
        "personal.capacitacion.registrar",
        "personal.capacitacion.configurar",
      ]),
    );
  });

  it("dirección y analítica (sub-plan 17): Constructora, Distribuidora, Plazas y Completo traen las tres; Servicios industriales no", () => {
    const soluciones = DIRECCION.map(([solucion]) => solucion);
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const trae = paquete !== "servicios-industriales";
      const delPaquete = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of soluciones) {
        expect(delPaquete.includes(solucion), `${paquete}: ${solucion}`).toBe(trae);
      }
      const sinDireccion = delPaquete.filter((s) => !soluciones.includes(s));
      expect([...modulosActivosDe(delPaquete, MODULOS)].sort(), paquete).toEqual(
        [...modulosActivosDe(sinDireccion, MODULOS)].sort(),
      );
    }
    const tablero = MODULOS.find((m) => m.id === "tablero");
    expect(tablero?.esencial).toBe(true);
    expect(tablero?.requiere).toEqual([]);
    expect(tablero?.soluciones).toEqual(expect.arrayContaining(soluciones));
  });

  it("dirección y analítica (sub-plan 17): las tres rutas resuelven a su pantalla y /tablero sigue en el tablero ejecutivo", () => {
    for (const [solucion, ruta, etiqueta, permiso] of DIRECCION) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("tablero");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(resolverRuta("/tablero", MODULOS)?.item.solucion).toBe("tablero-ejecutivo");
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "tablero.sucursales.editar",
        "tablero.programados.crear",
        "tablero.programados.editar",
        "tablero.programados.ejecutar",
      ]),
    );
    expect(MODULOS.find((m) => m.id === "tablero")?.tareas).toBeDefined();
  });

  it("copiloto (sub-plan 18): Constructora, Distribuidora, Servicios industriales y Completo traen las tres sin prender otro módulo; Plazas no", () => {
    const modulo = MODULOS.find((m) => m.id === "copiloto");
    expect(modulo?.requiere).toEqual([]);
    expect(modulo?.area).toBe("IA y agentes");
    expect(modulo?.esencial).toBe(false);
    const soluciones = COPILOTOS.map(([solucion]) => solucion);
    expect(modulo?.soluciones).toEqual(expect.arrayContaining(soluciones));
    expect(solucionesDisponibles(MODULOS)).toEqual(expect.arrayContaining(soluciones));
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const delPaquete = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of soluciones) {
        expect(delPaquete.includes(solucion), `${paquete}: ${solucion}`).toBe(
          paquete !== "plazas",
        );
      }
    }
    expect([...modulosActivosDe(soluciones, MODULOS)].sort()).toEqual(
      [...modulosActivosDe([], MODULOS), "copiloto"].sort(),
    );
  });

  it("copiloto (sub-plan 18): cada ruta resuelve a su pantalla con su permiso y su solución", () => {
    for (const [solucion, ruta, etiqueta, permiso] of COPILOTOS) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("copiloto");
      expect(pantalla?.item.etiqueta, ruta).toBe(etiqueta);
      expect(pantalla?.item.permiso, ruta).toBe(permiso);
      expect(pantalla?.item.solucion, ruta).toBe(solucion);
    }
    expect(todosLosPermisos(MODULOS)).toContain("copiloto.comercial.supervisar");
  });

  it("gestión fiscal e inteligencia (sub-plan 18b): cada paquete trae las de sus áreas, y Plazas prende el copiloto solo con la fiscal", () => {
    const FUERA_DE: Readonly<Record<string, string>> = {
      "gestion-fiscal": "servicios-industriales",
      "centro-de-inteligencia": "plazas",
    };
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const delPaquete: readonly string[] = solucionesDePaquete(paquete, MODULOS);
      for (const [solucion, fuera] of Object.entries(FUERA_DE)) {
        expect(delPaquete.includes(solucion), `${paquete}: ${solucion}`).toBe(
          paquete !== fuera,
        );
      }
    }
    const delCopiloto = MODULOS.find((m) => m.id === "copiloto")?.soluciones ?? [];
    expect(
      solucionesDePaquete("plazas", MODULOS).filter((id) => delCopiloto.includes(id)),
    ).toEqual(["gestion-fiscal"]);
  });

  it("gestión fiscal e inteligencia (sub-plan 18b): cada ruta resuelve a su pantalla con su permiso y su solución", () => {
    const PANTALLAS_18B = [
      ["gestion-fiscal", "/copiloto/fiscal", "Gestión fiscal", "copiloto.fiscal.ver"],
      [
        "centro-de-inteligencia",
        "/copiloto/inteligencia",
        "Centro de inteligencia",
        "copiloto.inteligencia.ver",
      ],
    ] as const;
    for (const [solucion, ruta, etiqueta, permiso] of PANTALLAS_18B) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("copiloto");
      expect(pantalla?.item, ruta).toMatchObject({ etiqueta, permiso, solucion });
    }
    expect(todosLosPermisos(MODULOS)).toContain("copiloto.inteligencia.dar-seguimiento");
  });

  it("ganadería (sub-planes 19 y 19b): sin requerir módulos, sus cuatro soluciones disponibles y solo en Completo", () => {
    const modulo = MODULOS.find((m) => m.id === "ganaderia");
    expect(modulo?.requiere).toEqual([]);
    expect(modulo?.area).toBe("Operación especializada");
    expect(modulo?.esencial).toBe(false);
    const soluciones = [
      "proyeccion-y-reimplante",
      "alimentacion",
      "simulador-de-compra",
      "cierre-de-ciclo",
    ] as const;
    expect([...(modulo?.soluciones ?? [])].sort()).toEqual([...soluciones].sort());
    expect(solucionesDisponibles(MODULOS)).toEqual(
      expect.arrayContaining([...soluciones]),
    );
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const delPaquete: readonly string[] = solucionesDePaquete(paquete, MODULOS);
      for (const solucion of soluciones) {
        expect(delPaquete.includes(solucion), `${paquete}: ${solucion}`).toBe(
          paquete === "completo",
        );
      }
    }
  });

  it("ganadería (sub-plan 19): cada ruta resuelve a su pantalla con su permiso y su solución", () => {
    const PANTALLAS_19 = [
      [
        "proyeccion-y-reimplante",
        "/ganaderia/corrales",
        "Corrales y proyección",
        "ganaderia.corrales.ver",
      ],
      [
        "alimentacion",
        "/ganaderia/alimentacion",
        "Alimentación",
        "ganaderia.alimentacion.ver",
      ],
    ] as const;
    for (const [solucion, ruta, etiqueta, permiso] of PANTALLAS_19) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("ganaderia");
      expect(pantalla?.item, ruta).toMatchObject({ etiqueta, permiso, solucion });
    }
    expect(todosLosPermisos(MODULOS)).toEqual(
      expect.arrayContaining([
        "ganaderia.corrales.pesar",
        "ganaderia.alimentacion.registrar",
      ]),
    );
  });

  it("ganadería (sub-plan 19b): el simulador y el cierre resuelven a su pantalla con su permiso y su solución", () => {
    const PANTALLAS_19B = [
      [
        "simulador-de-compra",
        "/ganaderia/simulador",
        "Simulador de compra",
        "ganaderia.simulador.ver",
      ],
      ["cierre-de-ciclo", "/ganaderia/cierre", "Cierre de ciclo", "ganaderia.cierre.ver"],
    ] as const;
    for (const [solucion, ruta, etiqueta, permiso] of PANTALLAS_19B) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("ganaderia");
      expect(pantalla?.item, ruta).toMatchObject({ etiqueta, permiso, solucion });
    }
    expect(todosLosPermisos(MODULOS)).toContain("ganaderia.cierre.cerrar");
  });

  it("el portal de inversionistas (sub-plan 20) entra a Plazas e inmobiliarias y Completo sin cambiar los módulos de ningún paquete", () => {
    expect(solucionesDisponibles(MODULOS)).toContain("portal-de-inversionistas");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes("portal-de-inversionistas"),
        paquete,
      ).toBe(paquete === "plazas" || paquete === "completo");
    }
    const PANTALLAS_20 = [
      ["/portales/inversionista", "Mi inversión", "portales.inversionista-inicio.ver"],
      [
        "/portales/inversionista/movimientos",
        "Movimientos de capital",
        "portales.inversionista-movimientos.ver",
      ],
      [
        "/portales/inversionista/reportes",
        "Reportes y estados de cuenta",
        "portales.inversionista-reportes.ver",
      ],
    ] as const;
    for (const [ruta, etiqueta, permiso] of PANTALLAS_20) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("portales");
      expect(pantalla?.item, ruta).toMatchObject({
        etiqueta,
        permiso,
        solucion: "portal-de-inversionistas",
      });
    }
  });

  it("la app de salud (sub-plan 20b) entra a Plazas e inmobiliarias y Completo sin cambiar los módulos de ningún paquete", async () => {
    expect(solucionesDisponibles(MODULOS)).toContain("app-de-salud");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes("app-de-salud"),
        paquete,
      ).toBe(paquete === "plazas" || paquete === "completo");
    }
    const PANTALLAS_20B = [
      ["/portales/salud", "Mi salud", "portales.salud-inicio.ver"],
      ["/portales/salud/citas", "Mis citas", "portales.salud-citas.ver"],
      ["/portales/salud/tratamiento", "Mi tratamiento", "portales.salud-tratamiento.ver"],
    ] as const;
    for (const [ruta, etiqueta, permiso] of PANTALLAS_20B) {
      const pantalla = resolverRuta(ruta, MODULOS);
      expect(pantalla?.modulo.id, ruta).toBe("portales");
      expect(pantalla?.item, ruta).toMatchObject({
        etiqueta,
        permiso,
        solucion: "app-de-salud",
      });
    }
    const codigos = todosLosPermisos(MODULOS);
    expect(codigos).toContain("portales.salud-citas.agendar");
    expect(codigos).toContain("portales.salud-tratamiento.registrar");
    const tareas = await MODULOS.find((m) => m.id === "portales")?.tareas?.();
    expect(tareas?.map((t) => t.clave)).toContain("portales.recordatorios-de-citas");
  });

  it("la sincronización con ERP externo (sub-plan 20c) entra a los cinco paquetes sin prender ningún módulo nuevo", async () => {
    expect(solucionesDisponibles(MODULOS)).toContain("sincronizacion-erp-externo");
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      expect(
        solucionesDePaquete(paquete, MODULOS).includes("sincronizacion-erp-externo"),
        paquete,
      ).toBe(true);
    }
    const pantalla = resolverRuta("/administracion/integraciones", MODULOS);
    expect(pantalla?.modulo.id).toBe("administracion");
    expect(pantalla?.item).toMatchObject({
      etiqueta: "Sincronización con ERP externo",
      permiso: "administracion.integraciones.ver",
      solucion: "sincronizacion-erp-externo",
    });
    const codigos = todosLosPermisos(MODULOS);
    expect(codigos).toContain("administracion.integraciones.sincronizar");
    expect(codigos).toContain("administracion.integraciones.configurar");
    const tareas = await MODULOS.find((m) => m.id === "administracion")?.tareas?.();
    expect(tareas?.map((t) => t.clave)).toContain(
      "administracion.sincronizacion-erp-externo",
    );
  });

  it("el análisis de terrenos (sub-plan 21d) cuelga de Terrenos y lotes con el permiso de ver terrenos, en los paquetes que la traen", () => {
    const pantalla = resolverRuta("/inmuebles/analisis-de-terrenos", MODULOS);
    expect(pantalla?.modulo.id).toBe("inmuebles");
    expect(pantalla?.item).toMatchObject({
      etiqueta: "Análisis de terrenos",
      permiso: "inmuebles.terrenos.ver",
      solucion: "terrenos-y-lotes",
    });
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const conTerrenos = solucionesDePaquete(paquete, MODULOS).includes(
        "terrenos-y-lotes",
      );
      expect(conTerrenos, paquete).toBe(
        ["constructora", "plazas", "completo"].includes(paquete),
      );
    }
  });

  it("el asistente de plazas (sub-plan 21d) cuelga de la operación de plazas con el permiso del Tablero de plaza, aunque Copiloto esté apagado", () => {
    const pantalla = resolverRuta("/copiloto/plazas", MODULOS);
    expect(pantalla?.modulo.id).toBe("inmuebles");
    expect(pantalla?.item).toMatchObject({
      etiqueta: "Asistente de plazas",
      permiso: "inmuebles.tablero-de-plaza.ver",
      solucion: "erp-de-plazas",
    });
    for (const paquete of PAQUETES_DE_ESTE_REGISTRO) {
      const conPlazas = solucionesDePaquete(paquete, MODULOS).includes("erp-de-plazas");
      expect(conPlazas, paquete).toBe(
        ["constructora", "plazas", "completo"].includes(paquete),
      );
    }
    const delCopiloto = MODULOS.find((m) => m.id === "copiloto")?.soluciones ?? [];
    expect(delCopiloto).not.toContain("erp-de-plazas");
  });
});
