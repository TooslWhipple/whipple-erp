import { Award, Calculator, Percent, Tag } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

import { autorizacionesDemo } from "./datos/demo";
import { TIPO_AUTORIZACION_COTIZADOR } from "./dominio/cotizador";
import { TIPO_AUTORIZACION_DESCUENTO } from "./dominio/descuentos";

/*
 * Comercial (sub-plan 13 del catálogo 88): cotizador con aprobación del
 * descuento, solicitudes de descuento especial, promociones y programa de
 * puntos, sumados al módulo `ventas` sin editar su manifiesto (C1.3). Solo
 * importa de forma estática iconos, tipos, los datos planos de `demo.ts` y
 * las constantes de sus tipos de autorización; la tarea de caducidad se carga
 * con `import()` (C1.10). Sin alertas: lo que pide atención sale en la bandeja.
 */
export const aporteComercial: AporteDeModulo = {
  modulo: "ventas",
  soluciones: [
    "cotizador",
    "solicitudes-de-descuento",
    "promociones",
    "programa-de-puntos",
  ],
  navegacion: [
    {
      ruta: "/ventas/cotizador",
      etiqueta: "Cotizador",
      icono: Calculator,
      permiso: "ventas.cotizador.ver",
      solucion: "cotizador",
    },
    {
      ruta: "/ventas/descuentos",
      etiqueta: "Solicitudes de descuento",
      icono: Percent,
      permiso: "ventas.descuentos.ver",
      solucion: "solicitudes-de-descuento",
    },
    {
      ruta: "/ventas/promociones",
      etiqueta: "Promociones",
      icono: Tag,
      permiso: "ventas.promociones.ver",
      solucion: "promociones",
    },
    {
      ruta: "/ventas/puntos",
      etiqueta: "Programa de puntos",
      icono: Award,
      permiso: "ventas.puntos.ver",
      solucion: "programa-de-puntos",
    },
  ],
  recursos: [
    {
      id: "cotizador",
      etiqueta: "Cotizador",
      acciones: ["ver", "crear", "autorizar", "autorizar-direccion"],
    },
    {
      id: "descuentos",
      etiqueta: "Solicitudes de descuento",
      acciones: ["ver", "solicitar", "autorizar"],
    },
    { id: "promociones", etiqueta: "Promociones", acciones: ["ver", "editar"] },
    {
      id: "puntos",
      etiqueta: "Programa de puntos",
      acciones: ["ver", "configurar", "canjear"],
    },
  ],
  tareas: async () => (await import("./tareas-comercial")).tareasComerciales(),
  autorizacionesDemo,
  tiposAutorizacion: {
    [TIPO_AUTORIZACION_COTIZADOR]: "Descuento de cotización",
    [TIPO_AUTORIZACION_DESCUENTO]: "Descuento especial en pedido",
  },
};
