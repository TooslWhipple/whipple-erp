import { FileText, Landmark, Wallet } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Portal de inversionistas (sub-plan 20 del catálogo 88, C9.3): cada
 * inversionista ve sus fondos, sus movimientos de capital y sus estados de
 * cuenta, sumado al módulo `portales` sin editar su manifiesto (C1.3). Las
 * tres pantallas son de `portal-de-inversionistas`; recursos con prefijo
 * `inversionista-`. Solo importa tipos e iconos.
 */
export const aporteInversionistas: AporteDeModulo = {
  modulo: "portales",
  soluciones: ["portal-de-inversionistas"],
  navegacion: [
    {
      ruta: "/portales/inversionista",
      etiqueta: "Mi inversión",
      icono: Landmark,
      permiso: "portales.inversionista-inicio.ver",
      solucion: "portal-de-inversionistas",
      grupo: "Inversionista",
    },
    {
      ruta: "/portales/inversionista/movimientos",
      etiqueta: "Movimientos de capital",
      icono: Wallet,
      permiso: "portales.inversionista-movimientos.ver",
      solucion: "portal-de-inversionistas",
      grupo: "Inversionista",
    },
    {
      ruta: "/portales/inversionista/reportes",
      etiqueta: "Reportes y estados de cuenta",
      icono: FileText,
      permiso: "portales.inversionista-reportes.ver",
      solucion: "portal-de-inversionistas",
      grupo: "Inversionista",
    },
  ],
  recursos: [
    {
      id: "inversionista-inicio",
      etiqueta: "Inicio del portal de inversionistas",
      acciones: ["ver"],
    },
    {
      id: "inversionista-movimientos",
      etiqueta: "Movimientos de capital del inversionista",
      acciones: ["ver"],
    },
    {
      id: "inversionista-reportes",
      etiqueta: "Reportes y estados de cuenta del inversionista",
      acciones: ["ver"],
    },
  ],
};
