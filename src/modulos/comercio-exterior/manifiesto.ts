import { Calculator, FileCheck2, Ship } from "lucide-react";

import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";

/*
 * Comercio exterior (sub-plan 15 del catálogo 88, C8.2): embarques con sus
 * contenedores, expedientes aduanales y costos logísticos de la importación.
 * No requiere módulos: un embarque puede no tener orden de compra y tolera
 * Compras apagado. Solo importa tipos e iconos; las alertas se cargan con
 * `import()` (C1.10).
 */
export const manifiestoComercioExterior: ManifiestoModulo = {
  id: "comercio-exterior",
  nombre: "Comercio exterior",
  descripcion: "Embarques, expedientes aduanales y costos logísticos de la importación.",
  icono: Ship,
  area: "Campo y logística",
  esencial: false,
  requiere: [],
  soluciones: ["embarques", "expedientes-aduanales", "costos-logisticos"],
  navegacion: [
    {
      ruta: "/comercio-exterior/embarques",
      etiqueta: "Embarques",
      icono: Ship,
      permiso: "comercio-exterior.embarques.ver",
      solucion: "embarques",
    },
    {
      ruta: "/comercio-exterior/expedientes",
      etiqueta: "Expedientes aduanales",
      icono: FileCheck2,
      permiso: "comercio-exterior.expedientes.ver",
      solucion: "expedientes-aduanales",
    },
    {
      ruta: "/comercio-exterior/costos",
      etiqueta: "Costos logísticos",
      icono: Calculator,
      permiso: "comercio-exterior.costos.ver",
      solucion: "costos-logisticos",
    },
  ],
  recursos: [
    {
      id: "embarques",
      etiqueta: "Embarques",
      acciones: ["ver", "crear", "editar", "avanzar"],
    },
    {
      id: "expedientes",
      etiqueta: "Expedientes aduanales",
      acciones: ["ver", "crear", "editar", "liberar"],
    },
    { id: "costos", etiqueta: "Costos logísticos", acciones: ["ver", "editar"] },
  ],
  alertas: async () => (await import("./alertas")).alertasDeComercioExterior(),
};
