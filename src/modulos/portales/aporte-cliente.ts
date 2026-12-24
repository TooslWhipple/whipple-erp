import { CalendarClock, Headset, House, Receipt, ScrollText } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Portal del cliente (sub-plan 12b del catálogo 88, decisiones 10 y 43): la
 * app del arrendatario de un local y del cliente de coworking, sumada al
 * módulo `portales` sin editar su manifiesto (C1.3). Cada pantalla es de
 * `app-del-cliente`; cada sección se enciende con la solución que la alimenta.
 * Recursos con prefijo `cliente-`. Solo importa tipos e iconos.
 */
export const aporteCliente: AporteDeModulo = {
  modulo: "portales",
  soluciones: ["app-del-cliente"],
  navegacion: [
    {
      ruta: "/portales/cliente",
      etiqueta: "Inicio del cliente",
      icono: House,
      permiso: "portales.cliente-inicio.ver",
      solucion: "app-del-cliente",
      grupo: "Cliente",
    },
    {
      ruta: "/portales/cliente/rentas",
      etiqueta: "Mis rentas",
      icono: Receipt,
      permiso: "portales.cliente-rentas.ver",
      solucion: "app-del-cliente",
      grupo: "Cliente",
    },
    {
      ruta: "/portales/cliente/estado-de-cuenta",
      etiqueta: "Estado de cuenta del cliente",
      icono: ScrollText,
      permiso: "portales.cliente-estado-de-cuenta.ver",
      solucion: "app-del-cliente",
      grupo: "Cliente",
    },
    {
      ruta: "/portales/cliente/casos",
      etiqueta: "Mis casos",
      icono: Headset,
      permiso: "portales.cliente-casos.ver",
      solucion: "app-del-cliente",
      grupo: "Cliente",
    },
    {
      ruta: "/portales/cliente/salas",
      etiqueta: "Reservar sala",
      icono: CalendarClock,
      permiso: "portales.cliente-salas.ver",
      solucion: "app-del-cliente",
      grupo: "Cliente",
    },
  ],
  recursos: [
    {
      id: "cliente-inicio",
      etiqueta: "Inicio del portal del cliente",
      acciones: ["ver"],
    },
    { id: "cliente-rentas", etiqueta: "Rentas del cliente", acciones: ["ver", "pagar"] },
    {
      id: "cliente-estado-de-cuenta",
      etiqueta: "Estado de cuenta del cliente",
      acciones: ["ver"],
    },
    { id: "cliente-casos", etiqueta: "Casos del cliente", acciones: ["ver", "crear"] },
    {
      id: "cliente-salas",
      etiqueta: "Reservas de sala del cliente",
      acciones: ["ver", "reservar"],
    },
  ],
};
