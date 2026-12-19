import { CircleUserRound, Fingerprint } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Cliente 360 e identidad única de cliente (sub-plan 08 del catálogo 88),
 * sumados al módulo esencial `catalogos` sin editar su manifiesto (C7 y
 * C1.3). No importa nada de forma estática: la lista, la ficha y su carga
 * leen ventas, finanzas e inmuebles y las cargan las páginas; la alerta se
 * carga con `import()` (C1.10).
 */
export const aporteCliente360: AporteDeModulo = {
  modulo: "catalogos",
  soluciones: ["cliente-360", "identidad-unica-de-cliente"],
  navegacion: [
    {
      ruta: "/catalogos/cliente-360",
      etiqueta: "Cliente 360",
      icono: CircleUserRound,
      permiso: "catalogos.cliente-360.ver",
      solucion: "cliente-360",
    },
    {
      ruta: "/catalogos/identidad",
      etiqueta: "Identidad de clientes",
      icono: Fingerprint,
      permiso: "catalogos.identidad.ver",
      solucion: "identidad-unica-de-cliente",
    },
  ],
  recursos: [
    { id: "cliente-360", etiqueta: "Cliente 360", acciones: ["ver", "registrar"] },
    { id: "identidad", etiqueta: "Identidad de clientes", acciones: ["ver", "resolver"] },
  ],
  alertas: async () => (await import("./cliente-360/alertas")).alertasDeCliente360(),
};
