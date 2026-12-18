import { Radar, ScanSearch } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Gestión fiscal y centro de inteligencia (sub-plan 18b del catálogo 88),
 * sumados al módulo `copiloto` sin editar su manifiesto (C1.3): las anomalías
 * de los CFDI con el IVA estimado del mes, y la satisfacción de clientes y
 * socios. Solo importa tipos e iconos (C1.10).
 */
export const aporteFiscalEInteligencia: AporteDeModulo = {
  modulo: "copiloto",
  soluciones: ["gestion-fiscal", "centro-de-inteligencia"],
  navegacion: [
    {
      ruta: "/copiloto/fiscal",
      etiqueta: "Gestión fiscal",
      icono: ScanSearch,
      permiso: "copiloto.fiscal.ver",
      solucion: "gestion-fiscal",
    },
    {
      ruta: "/copiloto/inteligencia",
      etiqueta: "Centro de inteligencia",
      icono: Radar,
      permiso: "copiloto.inteligencia.ver",
      solucion: "centro-de-inteligencia",
    },
  ],
  recursos: [
    { id: "fiscal", etiqueta: "Gestión fiscal", acciones: ["ver"] },
    {
      id: "inteligencia",
      etiqueta: "Centro de inteligencia",
      acciones: ["ver", "dar-seguimiento"],
    },
  ],
};
