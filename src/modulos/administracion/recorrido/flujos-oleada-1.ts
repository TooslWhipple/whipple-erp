import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo que solo citan pantallas de la oleada 1 (y
 * de los módulos originales). La clave de cada flujo es su id; `datos.ts`
 * los arma por paquete.
 */
export const FLUJOS_OLEADA_1 = {
  mantenimiento: {
    id: "mantenimiento",
    titulo: "Equipos y mantenimiento bajo control",
    gancho: "Cada equipo tiene su historia y cada gasto extra pide autorización.",
    pasos: [
      {
        id: "mapa",
        ruta: "/mapas/operativo",
        solucion: "mapa-operativo",
        usuarioId: "usr-007",
        queHacer: "Abre un pin de obra o de equipo.",
        frase: "Se ve dónde está cada obra y cada equipo, sin llamar a nadie.",
      },
      {
        id: "ordenes",
        ruta: "/mantenimiento/ordenes",
        solucion: "mantenimiento-de-equipo",
        usuarioId: "usr-015",
        queHacer:
          "Crea una orden de mantenimiento y avánzala; si el presupuesto no alcanza al iniciarla, pide el sobregiro.",
        frase:
          "Cada falla tiene su orden, su responsable y su costo; si pasa del presupuesto, se pide permiso antes de gastar.",
      },
      {
        id: "presupuestos",
        ruta: "/mantenimiento/presupuestos",
        solucion: "mantenimiento-de-equipo",
        usuarioId: "usr-015",
        queHacer: "Ve el presupuesto contra lo gastado.",
        frase: "Se ve cuánto se presupuestó y cuánto se lleva gastado.",
      },
      {
        id: "autorizaciones",
        ruta: "/bandeja/autorizaciones",
        solucion: "autorizaciones",
        usuarioId: "usr-003",
        queHacer: "Entra como Finanzas y autoriza el sobregiro pedido.",
        frase: "Decide quien paga, y queda registrado quién autorizó.",
      },
      {
        id: "talleres",
        ruta: "/mantenimiento/talleres",
        solucion: "talleres",
        usuarioId: "usr-015",
        queHacer: "Abre un taller y sus equipos en servicio.",
        frase:
          "Los equipos que están en taller se ven, con su costo y su fecha de salida.",
      },
      {
        id: "activos",
        ruta: "/mantenimiento/activos",
        solucion: "busqueda-por-serie",
        usuarioId: "usr-015",
        queHacer: "Busca un equipo por su número de serie y abre su historia.",
        frase: "Con el número de serie aparece todo el historial del equipo.",
      },
      {
        id: "renta",
        ruta: "/mantenimiento/equipos-en-renta",
        solucion: "equipos-en-renta",
        usuarioId: "usr-015",
        queHacer: "Muestra qué equipos están rentados y a quién.",
        frase: "Se sabe qué equipo está rentado, a quién y qué falta por cobrar.",
      },
    ],
  },
  plazas: {
    id: "plazas",
    titulo: "Plazas, rentas y terrenos",
    gancho:
      "Cada local se ve en su plano, con su precio mínimo vigilado y su contrato al día.",
    pasos: [
      {
        id: "mapa",
        ruta: "/inmuebles/mapa",
        solucion: "mapa-de-plazas",
        usuarioId: "usr-009",
        queHacer: "Abre una plaza en el mapa.",
        frase: "Todas las plazas del grupo, en un mapa y con su ocupación.",
      },
      {
        id: "plazas",
        ruta: "/inmuebles/plazas",
        solucion: "plano-de-locales",
        usuarioId: "usr-009",
        queHacer: "Abre el plano de una plaza y un local.",
        frase: "Cada local con su estado: libre, apartado o rentado.",
      },
      {
        id: "precios",
        ruta: "/inmuebles/precios",
        solucion: "precios-y-reglas",
        usuarioId: "usr-009",
        queHacer: "Muestra las reglas de precio y el precio mínimo de un local.",
        frase: "Ningún local se renta por debajo del mínimo sin una autorización.",
      },
      {
        id: "cotizaciones",
        ruta: "/inmuebles/cotizaciones",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer: "Abre una cotización de renta.",
        frase: "La cotización sale con el precio vigente y queda lista para contrato.",
      },
      {
        id: "contratos",
        ruta: "/inmuebles/contratos",
        solucion: "erp-de-plazas",
        usuarioId: "usr-009",
        queHacer: "Abre un contrato y su avance de firma.",
        frase: "El contrato se genera, se firma y se vigila desde aquí.",
      },
      {
        id: "terrenos",
        ruta: "/inmuebles/terrenos",
        solucion: "terrenos-y-lotes",
        usuarioId: "usr-009",
        queHacer: "Abre un terreno y el estado de sus lotes.",
        frase: "Los terrenos y sus lotes se venden con el mismo control que los locales.",
      },
      {
        id: "analisis-de-terrenos",
        ruta: "/inmuebles/analisis-de-terrenos",
        solucion: "terrenos-y-lotes",
        usuarioId: "usr-009",
        queHacer: "Abre el mapa de zonas y revisa el desarrollo en rojo.",
        frase:
          "Antes de comprar, cada terreno se revisa contra las zonas de interés y de restricción.",
      },
    ],
  },
  "proyectos-campo": {
    id: "proyectos-campo",
    titulo: "Proyectos y campo",
    gancho: "El proyecto, la cuadrilla y el equipo en el mismo lugar.",
    pasos: [
      {
        id: "proyecto",
        ruta: "/proyectos",
        solucion: "proyectos-y-presupuesto",
        usuarioId: "usr-007",
        queHacer: "Abre un proyecto y su presupuesto.",
        frase: "Cada servicio es un proyecto con su presupuesto.",
      },
      {
        id: "obra",
        ruta: "/obra",
        solucion: "control-de-obra",
        usuarioId: "usr-008",
        queHacer: "Captura el avance de un corte.",
        frase: "El avance se captura donde ocurre el trabajo.",
      },
      {
        id: "mapa",
        ruta: "/mapas/operativo",
        solucion: "mapa-operativo",
        usuarioId: "usr-007",
        queHacer: "Abre un pin de obra.",
        frase: "Se ve dónde trabaja cada cuadrilla.",
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
