import { MessageSquareShare, PackageCheck, Smartphone } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * App de campo (sub-plan 11b del catálogo 88): la app de reparto del operador,
 * el seguimiento con aviso al cliente y la app de asesores, sumadas al módulo
 * `logistica` sin editar su manifiesto (C1.3). Solo importa tipos e iconos
 * (C1.10). Sin alertas, tareas ni autorizaciones.
 */
export const aporteAppDeCampo: AporteDeModulo = {
  modulo: "logistica",
  soluciones: ["app-de-reparto", "reparto-con-aviso", "app-de-asesores"],
  navegacion: [
    {
      ruta: "/logistica/reparto",
      etiqueta: "App de reparto",
      icono: PackageCheck,
      permiso: "logistica.reparto.ver",
      solucion: "app-de-reparto",
    },
    {
      ruta: "/logistica/seguimiento",
      etiqueta: "Seguimiento al cliente",
      icono: MessageSquareShare,
      permiso: "logistica.seguimiento.ver",
      solucion: "reparto-con-aviso",
    },
    {
      ruta: "/logistica/asesores",
      etiqueta: "App de asesores",
      icono: Smartphone,
      permiso: "logistica.asesores.ver",
      solucion: "app-de-asesores",
    },
  ],
  recursos: [
    { id: "reparto", etiqueta: "App de reparto", acciones: ["ver", "operar"] },
    {
      id: "seguimiento",
      etiqueta: "Seguimiento al cliente",
      acciones: ["ver", "avisar"],
    },
    { id: "asesores", etiqueta: "App de asesores", acciones: ["ver", "operar"] },
  ],
};
