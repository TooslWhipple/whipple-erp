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
  esencial: false,
  requiere: ["catalogos"],
  navegacion: [
    {
      ruta: "/finanzas/cuentas-por-cobrar",
      etiqueta: "Cuentas por cobrar",
      icono: HandCoins,
      permiso: "finanzas.cuentas-por-cobrar.ver",
    },
    {
      ruta: "/finanzas/cuentas-por-pagar",
      etiqueta: "Cuentas por pagar",
      icono: Receipt,
      permiso: "finanzas.cuentas-por-pagar.ver",
    },
    {
      ruta: "/finanzas/pagos",
      etiqueta: "Pagos y cobros",
      icono: ArrowLeftRight,
      permiso: "finanzas.pagos.ver",
    },
    {
      ruta: "/finanzas/bancos",
      etiqueta: "Bancos",
      icono: Landmark,
      permiso: "finanzas.bancos.ver",
    },
    {
      ruta: "/finanzas/buzon-sat",
      etiqueta: "Buzón SAT",
      icono: Inbox,
      permiso: "finanzas.buzon-sat.ver",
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
