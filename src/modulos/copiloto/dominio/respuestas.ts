import { formatNumero } from "@/nucleo/formato";

import {
  sinDato,
  type FilaDeRespuesta,
  type FuenteDeRespuesta,
  type RespuestaDelCopiloto,
} from "./motor";

/*
 * Lo que comparten las respuestas de los copilotos: las pantallas que citan, el
 * tope de filas de una tarjeta y cómo se nombran las soluciones apagadas.
 */

/** Las pantallas que respaldan las respuestas, con la etiqueta que llevan en el menú. */
export const PANTALLAS = {
  activos: { etiqueta: "Activos por serie", ruta: "/mantenimiento/activos" },
  agenda: { etiqueta: "Agenda del día", ruta: "/ventas/agenda" },
  alertas: { etiqueta: "Alertas", ruta: "/bandeja/alertas" },
  buzonSat: { etiqueta: "Buzón SAT", ruta: "/finanzas/buzon-sat" },
  cobranzaDeRentas: {
    etiqueta: "Cobranza de rentas",
    ruta: "/inmuebles/cobranza-de-rentas",
  },
  centroDeInteligencia: {
    etiqueta: "Centro de inteligencia",
    ruta: "/copiloto/inteligencia",
  },
  cobertura: { etiqueta: "Inventario visual", ruta: "/inventario/cobertura" },
  contratosDeRenta: { etiqueta: "Contratos de renta", ruta: "/inmuebles/contratos" },
  cotizaciones: { etiqueta: "Cotizaciones", ruta: "/ventas/cotizaciones" },
  cuentasPorCobrar: {
    etiqueta: "Cuentas por cobrar",
    ruta: "/finanzas/cuentas-por-cobrar",
  },
  eficiencia: { etiqueta: "Eficiencia semanal", ruta: "/tablero/eficiencia" },
  embarques: { etiqueta: "Embarques", ruta: "/comercio-exterior/embarques" },
  pedidos: { etiqueta: "Pedidos", ruta: "/ventas/pedidos" },
  plazasYLocales: { etiqueta: "Plazas y locales", ruta: "/inmuebles/plazas" },
  polizasPorConfirmar: {
    etiqueta: "Pólizas por confirmar",
    ruta: "/contabilidad/polizas-por-confirmar",
  },
  precios: { etiqueta: "Precios y reglas", ruta: "/inmuebles/precios" },
  reportesProgramados: { etiqueta: "Reportes programados", ruta: "/tablero/programados" },
  rutaDelDia: { etiqueta: "Ruta del día", ruta: "/logistica/ruta-del-dia" },
  tableroDePlaza: { etiqueta: "Tablero de plaza", ruta: "/inmuebles/tablero-de-plaza" },
  tableroOperativo: { etiqueta: "Tablero operativo", ruta: "/tablero/operativo" },
  vendedores: { etiqueta: "Vendedores y metas", ruta: "/ventas/vendedores" },
} as const satisfies Record<string, FuenteDeRespuesta>;

/** Filas que enseña una respuesta; lo demás se ve en la pantalla que la respalda. */
export const MAXIMO_DE_FILAS = 10;

/** Las primeras filas y, si sobran, una más que dice cuántas faltan por ver. */
export function conTope(filas: readonly FilaDeRespuesta[]): FilaDeRespuesta[] {
  const sobran = filas.length - MAXIMO_DE_FILAS;
  if (sobran <= 0) return [...filas];
  return [
    ...filas.slice(0, MAXIMO_DE_FILAS),
    { etiqueta: "En la pantalla completa", valor: `${formatNumero(sobran)} más` },
  ];
}

/** Los nombres de las soluciones como se leen en una respuesta: «A», «B». */
export function nombrarSoluciones(nombres: readonly string[]): string {
  return nombres.map((nombre) => `«${nombre}»`).join(", ");
}

/** Ninguna fuente está prendida: el resumen nombra todas las que faltan. */
export function faltaPrenderTodas(
  titulo: string,
  faltantes: readonly string[],
): RespuestaDelCopiloto {
  return {
    ...sinDato(titulo, `Para responder falta prender ${nombrarSoluciones(faltantes)}.`),
    faltantes,
  };
}

/**
 * Lo prendido no tiene nada que contar: el resumen lo dice y nombra lo apagado,
 * porque sin filas la tarjeta no lista los faltantes aparte.
 */
export function sinDatoConFaltantes(
  titulo: string,
  resumen: string,
  faltantes: readonly string[],
): RespuestaDelCopiloto {
  if (faltantes.length === 0) return sinDato(titulo, resumen);
  return {
    ...sinDato(
      titulo,
      `${resumen} Para completar la respuesta falta prender ${nombrarSoluciones(faltantes)}.`,
    ),
    faltantes,
  };
}
