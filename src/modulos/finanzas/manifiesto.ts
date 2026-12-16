import {
  ArrowLeftRight,
  HandCoins,
  Inbox,
  Landmark,
  Receipt,
  Wallet,
} from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

export const manifiestoFinanzas: ManifiestoModulo = {
  id: "finanzas",
  nombre: "Finanzas",
  descripcion: "Cuentas por cobrar y por pagar, pagos, bancos y buzón SAT.",
  icono: Wallet,
  area: "Finanzas y SAT",
  esencial: false,
  requiere: ["catalogos"],
  soluciones: ["cuentas-por-cobrar-y-pagar", "buzon-sat"],
  alertas: async () => (await import("./alertas")).alertasDeFinanzas(),
  navegacion: [
    {
      ruta: "/finanzas/cuentas-por-cobrar",
      etiqueta: "Cuentas por cobrar",
      icono: HandCoins,
      permiso: "finanzas.cuentas-por-cobrar.ver",
      solucion: "cuentas-por-cobrar-y-pagar",
    },
    {
      ruta: "/finanzas/cuentas-por-pagar",
      etiqueta: "Cuentas por pagar",
      icono: Receipt,
      permiso: "finanzas.cuentas-por-pagar.ver",
      solucion: "cuentas-por-cobrar-y-pagar",
    },
    {
      ruta: "/finanzas/pagos",
      etiqueta: "Pagos y cobros",
      icono: ArrowLeftRight,
      permiso: "finanzas.pagos.ver",
      solucion: "cuentas-por-cobrar-y-pagar",
    },
    {
      ruta: "/finanzas/bancos",
      etiqueta: "Bancos",
      icono: Landmark,
      permiso: "finanzas.bancos.ver",
      solucion: "cuentas-por-cobrar-y-pagar",
    },
    {
      ruta: "/finanzas/buzon-sat",
      etiqueta: "Buzón SAT",
      icono: Inbox,
      permiso: "finanzas.buzon-sat.ver",
      solucion: "buzon-sat",
    },
  ],
  recursos: [
    {
      id: "cuentas-por-cobrar",
      etiqueta: "Cuentas por cobrar",
      acciones: ["ver", "crear", "editar", "cancelar", "cobrar"],
    },
    {
      id: "cuentas-por-pagar",
      etiqueta: "Cuentas por pagar",
      acciones: ["ver", "crear", "editar", "cancelar", "pagar"],
    },
    { id: "pagos", etiqueta: "Pagos y cobros", acciones: ["ver"] },
    { id: "bancos", etiqueta: "Bancos", acciones: ["ver", "crear", "editar"] },
    {
      id: "buzon-sat",
      etiqueta: "Buzón SAT",
      acciones: ["ver", "sincronizar", "registrar"],
    },
  ],
};
