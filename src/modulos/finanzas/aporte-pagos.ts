import { CalendarCheck, FileDiff, HandCoins, Link2, ListChecks } from "lucide-react";

import type { AporteDeModulo } from "@/nucleo/modulos/tipos";

/*
 * Conciliación y pagos (sub-plan 07 del catálogo 88), sumados al módulo
 * `finanzas` sin editar su manifiesto (C7 y C1.3): el 09 entra por el mismo
 * lado. Solo importa tipos y datos planos; alertas y tareas se cargan con
 * `import()` para no cerrar el ciclo registro, aporte, servicios y registro
 * (C1.10).
 */
export const aporteFinanzasPagos: AporteDeModulo = {
  modulo: "finanzas",
  soluciones: [
    "pagos-y-conciliacion",
    "discrepancias-de-facturas",
    "cierre-diario-del-asesor",
    "cobranza-multiforma",
  ],
  navegacion: [
    {
      ruta: "/finanzas/conciliacion",
      etiqueta: "Conciliación bancaria",
      icono: ListChecks,
      permiso: "finanzas.conciliacion.ver",
      solucion: "pagos-y-conciliacion",
    },
    {
      ruta: "/finanzas/ligas-de-pago",
      etiqueta: "Ligas de pago y CLABE",
      icono: Link2,
      permiso: "finanzas.ligas.ver",
      solucion: "pagos-y-conciliacion",
    },
    {
      ruta: "/finanzas/discrepancias",
      etiqueta: "Discrepancias de facturas",
      icono: FileDiff,
      permiso: "finanzas.discrepancias.ver",
      solucion: "discrepancias-de-facturas",
    },
    {
      ruta: "/finanzas/cierre-diario",
      etiqueta: "Cierre diario",
      icono: CalendarCheck,
      permiso: "finanzas.cierres.ver",
      solucion: "cierre-diario-del-asesor",
    },
    {
      ruta: "/finanzas/cobranza",
      etiqueta: "Cobranza multiforma",
      icono: HandCoins,
      permiso: "finanzas.cobranza.ver",
      solucion: "cobranza-multiforma",
    },
  ],
  recursos: [
    {
      id: "conciliacion",
      etiqueta: "Conciliación bancaria",
      acciones: ["ver", "ejecutar", "identificar"],
    },
    {
      id: "ligas",
      etiqueta: "Ligas de pago",
      acciones: ["ver", "crear", "enviar"],
    },
    {
      id: "discrepancias",
      etiqueta: "Discrepancias de facturas",
      acciones: ["ver", "editar", "solicitar"],
    },
    {
      id: "cierres",
      etiqueta: "Cierres diarios",
      acciones: ["ver", "cerrar", "integrar"],
    },
    {
      id: "cobranza",
      etiqueta: "Cobranza multiforma",
      acciones: ["ver", "cobrar"],
    },
  ],
  // Discrepancias lee compras: su alerta vive aparte y se carga sola (decisión 14).
  alertas: async () => {
    const [pagos, discrepancias] = await Promise.all([
      import("./alertas-pagos"),
      import("./discrepancias/alertas"),
    ]);
    return [
      ...(await pagos.alertasPagos()),
      ...(await discrepancias.alertasDeDiscrepancias()),
    ];
  },
  tareas: async () => (await import("./tareas-pagos")).tareasDePagos(),
};
