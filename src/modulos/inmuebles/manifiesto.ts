import { Building2, LayoutGrid, Map as IconoMapa, Tags } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Declara los ocho recursos de inmuebles con todas sus acciones (decisión 17):
 * los roles sembrados ya tienen permisos de cotizaciones, contratos, terrenos y
 * lotes, y el sub-plan 05 agrega sus pantallas como aporte, sin recursos.
 */
export const manifiestoInmuebles: ManifiestoModulo = {
  id: "inmuebles",
  nombre: "Inmuebles",
  descripcion:
    "Plazas comerciales y sus locales: mapa de disponibilidad, plano por planta, precios mínimos y reglas de actualización.",
  icono: Building2,
  area: "Inmobiliario y terrenos",
  esencial: false,
  requiere: ["catalogos"],
  soluciones: ["mapa-de-plazas", "plano-de-locales", "precios-y-reglas"],
  navegacion: [
    {
      ruta: "/inmuebles/mapa",
      etiqueta: "Mapa de plazas",
      icono: IconoMapa,
      permiso: "inmuebles.mapa.ver",
      solucion: "mapa-de-plazas",
    },
    {
      ruta: "/inmuebles/plazas",
      etiqueta: "Plazas y locales",
      icono: LayoutGrid,
      permiso: "inmuebles.plazas.ver",
      solucion: "plano-de-locales",
    },
    {
      ruta: "/inmuebles/precios",
      etiqueta: "Precios y reglas",
      icono: Tags,
      permiso: "inmuebles.precios.ver",
      solucion: "precios-y-reglas",
    },
  ],
  recursos: [
    { id: "mapa", etiqueta: "Mapa de plazas", acciones: ["ver"] },
    { id: "plazas", etiqueta: "Plazas y locales", acciones: ["ver", "editar"] },
    {
      id: "precios",
      etiqueta: "Precios y reglas",
      acciones: ["ver", "editar", "aprobar"],
    },
    {
      id: "cotizaciones",
      etiqueta: "Cotizaciones de renta",
      acciones: ["ver", "crear", "editar"],
    },
    {
      id: "excepciones",
      etiqueta: "Excepciones de precio",
      acciones: ["ver", "solicitar", "autorizar", "aplicar"],
    },
    {
      id: "contratos",
      etiqueta: "Contratos de renta",
      acciones: ["ver", "generar", "firmar"],
    },
    { id: "terrenos", etiqueta: "Terrenos", acciones: ["ver", "crear", "editar"] },
    { id: "lotes", etiqueta: "Lotes", acciones: ["ver", "operar"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeInmuebles(),
  tareas: async () => (await import("./tareas")).tareasDeInmuebles(),
};
