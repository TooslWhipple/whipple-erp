import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujo del Recorrido de demo de la sincronización con ERP externo (sub-plan
 * 20c del catálogo 88): el Administrador manda sus clientes y sus pólizas a
 * Dynamics, SAP u Odoo en vez de recapturarlos. `datos.ts` lo lista en los cinco
 * paquetes; el paso de pólizas exige Contabilidad, así Servicios industriales,
 * que no la trae, conserva el de clientes. Todo es diseño propio, por validar
 * con Allan.
 */
export const FLUJOS_INTEGRACIONES = {
  "sincronizacion-erp-externo": {
    id: "sincronizacion-erp-externo",
    titulo: "Sin recapturar en su ERP de siempre",
    gancho:
      "Quien ya tiene Dynamics, SAP u Odoo no recaptura nada: el Whipple ERP le arma el archivo de sus clientes y de sus pólizas, rechaza lo que no cuadra con su motivo y deja la bitácora de cada envío.",
    pasos: [
      {
        id: "clientes",
        ruta: "/administracion/integraciones",
        solucion: "sincronizacion-erp-externo",
        usuarioId: "usr-002",
        queHacer:
          "En «Sincronizar ahora» elige Clientes, pulsa «Sincronizar y descargar» y abre el lote nuevo de la bitácora.",
        frase:
          "Sus clientes salen en el archivo que su ERP espera; el que trae un RFC inválido se rechaza con su motivo y queda en la bitácora.",
      },
      {
        id: "polizas",
        ruta: "/administracion/integraciones",
        solucion: "sincronizacion-erp-externo",
        usuarioId: "usr-002",
        queHacer:
          "En «Configuración» elige Odoo y guarda; en «Sincronizar ahora» elige Pólizas con el mes anterior, sincroniza y abre el lote nuevo.",
        frase:
          "Las pólizas aplicadas del mes salen con una fila por movimiento y las columnas del ERP elegido; la que no cuadra no viaja.",
        requiereTambien: ["contabilidad"],
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
