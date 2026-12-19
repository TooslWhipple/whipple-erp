import { BatteryCharging, Grid3x3, PackageX } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

import { autorizacionesDemo } from "./datos/demo";
import { TIPO_AUTORIZACION_REPOSICION } from "./dominio/reposicion";

/*
 * Abasto en inventario (sub-plan 10 del catálogo 88): mercancía dañada,
 * inventario visual y control de cascos, sumados al módulo `inventario` sin
 * editar su manifiesto (C7 y C1.3). Solo importa de forma estática los datos
 * planos de `demo.ts` y la constante del tipo de autorización; las alertas se
 * cargan con `import()` para no cerrar el ciclo registro, aporte, servicios y
 * registro (C1.10).
 */
export const aporteInventarioAbasto: AporteDeModulo = {
  modulo: "inventario",
  soluciones: ["mercancia-danada", "inventario-visual", "control-de-cascos"],
  navegacion: [
    {
      ruta: "/inventario/danados",
      etiqueta: "Mercancía dañada",
      icono: PackageX,
      permiso: "inventario.danados.ver",
      solucion: "mercancia-danada",
    },
    {
      ruta: "/inventario/cobertura",
      etiqueta: "Inventario visual",
      icono: Grid3x3,
      permiso: "inventario.cobertura.ver",
      solucion: "inventario-visual",
    },
    {
      ruta: "/inventario/cascos",
      etiqueta: "Control de cascos",
      icono: BatteryCharging,
      permiso: "inventario.cascos.ver",
      solucion: "control-de-cascos",
    },
  ],
  recursos: [
    {
      id: "danados",
      etiqueta: "Mercancía dañada",
      acciones: ["ver", "crear", "editar", "avanzar"],
    },
    { id: "cobertura", etiqueta: "Inventario visual", acciones: ["ver"] },
    {
      id: "reposicion",
      etiqueta: "Reposición sugerida",
      acciones: ["ver", "solicitar", "autorizar"],
    },
    { id: "cascos", etiqueta: "Control de cascos", acciones: ["ver", "crear"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeAbasto(),
  autorizacionesDemo,
  tiposAutorizacion: { [TIPO_AUTORIZACION_REPOSICION]: "Orden de compra sugerida" },
};
