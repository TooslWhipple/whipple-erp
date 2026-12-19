import { kpisCartera } from "@/modulos/finanzas";
import {
  DIAS_POR_VENCER,
  ETIQUETA_RANGO_RENTA,
  esCuentaDeRenta,
  filasEnOperacionPorOcupacion,
  indicadoresPlazas,
  proximosVencimientos,
  type FilaPlaza,
  type Plaza,
} from "@/modulos/inmuebles";
import { etiquetaDeFrecuencia } from "@/modulos/tablero";
import {
  formatCantidad,
  formatFecha,
  formatMesAnio,
  formatMoneda,
  formatPorcentaje,
  normalizarBusqueda,
} from "@/nucleo/formato";
import { promedio } from "@/nucleo/numeros";

import { PERMISO_DE_RENTAS, type ContextoDePlazas } from "../datos/plazas";
import {
  ESTADOS_DEL_NORTE,
  carteraPorPlaza,
  esDelNorte,
  plazasEnOperacion,
  rentasContraMinimo,
  serieDeOcupacion,
  tonoDeOcupacion,
} from "../dominio/plazas";
import {
  faltaPrender,
  sinDato,
  type FilaDeRespuesta,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";
import { PANTALLAS, conTope } from "../dominio/respuestas";

/*
 * Lo que sabe contestar el copiloto de plazas (sub-plan 21d): ocupación, el
 * histórico del norte, vacantes, rentas contra el mínimo, cartera de rentas,
 * contratos por vencer y los reportes programados. Solo lee (decisión 53).
 */

/** El tipo de reporte programado que manda la foto semanal de las plazas. */
const REPORTE_DE_PLAZAS = "ocupacion-semanal-plazas";

const locales = (cuantos: number) => formatCantidad(cuantos, "local", "locales");

const nombreYCiudad = (plaza: Pick<Plaza, "nombre" | "ciudad">) =>
  `${plaza.nombre} · ${plaza.ciudad}`;

/** Ocupación de una plaza como fila: porcentaje, rentados y su barra. */
function filaDeOcupacion({ plaza, resumen }: FilaPlaza): FilaDeRespuesta {
  return {
    etiqueta: nombreYCiudad(plaza),
    valor: `${formatPorcentaje(resumen.ocupacion)} · ${resumen.rentados} de ${locales(resumen.total)}`,
    tono: tonoDeOcupacion(resumen.ocupacion),
    progreso: resumen.ocupacion,
  };
}

/** Las plazas en operación con su estado; sin el plano de locales, `undefined`. */
function estadosDe(contexto: ContextoDePlazas): FilaPlaza[] | undefined {
  if (contexto.locales === undefined) return undefined;
  return filasEnOperacionPorOcupacion(
    contexto.plazas,
    contexto.locales,
    contexto.contratos ?? [],
    contexto.hoy,
  );
}

function ocupacionPorPlaza(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Ocupación por plaza";
  const estados = estadosDe(contexto);
  if (estados === undefined) return faltaPrender("plano-de-locales", titulo);
  if (estados.length === 0) {
    return sinDato(titulo, "No hay plazas en operación en la sucursal elegida.");
  }
  return {
    titulo: `Ocupación general: ${formatPorcentaje(indicadoresPlazas(estados).ocupacion)}`,
    resumen:
      "De la menos ocupada a la más ocupada. Las plazas en preventa todavía no cuentan.",
    filas: conTope(estados.map(filaDeOcupacion)),
    fuentes: [PANTALLAS.plazasYLocales],
    faltantes: [],
  };
}

function ocupacionDelNorte(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Ocupación de las plazas del norte";
  if (contexto.historico === undefined) return faltaPrender("erp-de-plazas", titulo);
  const delNorte = plazasEnOperacion(contexto.plazas).filter(esDelNorte);
  const serie = serieDeOcupacion(
    contexto.historico,
    delNorte.map((plaza) => plaza.id),
  );
  if (serie.length === 0) {
    return sinDato(
      titulo,
      `No hay plazas en operación en ${ESTADOS_DEL_NORTE.join(" ni en ")} con histórico en la sucursal elegida.`,
    );
  }
  const primero = serie[0];
  const ultimo = serie[serie.length - 1];
  return {
    titulo: `Plazas del norte: de ${formatPorcentaje(primero.fraccion)} a ${formatPorcentaje(ultimo.fraccion)} en ${formatCantidad(serie.length, "mes", "meses")}`,
    resumen: `${formatCantidad(delNorte.length, "plaza", "plazas")} en operación en ${ESTADOS_DEL_NORTE.join(" y ")}. Promedio del periodo: ${formatPorcentaje(promedio(serie.map((punto) => punto.fraccion)))}.`,
    // Sin tope: la serie completa es la respuesta.
    filas: serie.map((punto) => ({
      etiqueta: formatMesAnio(punto.mes),
      valor: `${formatPorcentaje(punto.fraccion)} · ${punto.ocupados} de ${locales(punto.locales)}`,
      tono: tonoDeOcupacion(punto.fraccion),
      progreso: punto.fraccion,
    })),
    fuentes: [PANTALLAS.tableroDePlaza],
    faltantes: [],
  };
}

function localesVacantes(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Locales vacantes";
  const estados = estadosDe(contexto);
  if (estados === undefined) return faltaPrender("plano-de-locales", titulo);
  const vacantes = estados
    .flatMap(({ plaza, locales: suyos }) =>
      suyos
        .filter((local) => local.estatus === "DISPONIBLE")
        .map((local) => ({ plaza, local })),
    )
    .sort(
      (a, b) =>
        (a.local.libreDesde ?? contexto.hoy).localeCompare(
          b.local.libreDesde ?? contexto.hoy,
        ) || a.local.codigo.localeCompare(b.local.codigo),
    );
  if (vacantes.length === 0) {
    return sinDato(
      titulo,
      "Todos los locales de las plazas en operación están rentados o en trato.",
    );
  }
  const conVacantes = new Set(vacantes.map(({ plaza }) => plaza.id)).size;
  return {
    titulo: `${locales(vacantes.length)} ${vacantes.length === 1 ? "vacante" : "vacantes"} en ${formatCantidad(conVacantes, "plaza", "plazas")}`,
    resumen:
      "Primero los que llevan más tiempo libres, con su superficie y su precio de lista.",
    filas: conTope(
      vacantes.map(({ plaza, local }) => ({
        etiqueta: `${local.codigo} · ${plaza.nombre}`,
        valor: local.libreDesde
          ? `${local.areaM2} m² · ${formatMoneda(local.precioVigente)} al mes · libre desde ${formatFecha(local.libreDesde)}`
          : `${local.areaM2} m² · ${formatMoneda(local.precioVigente)} al mes`,
      })),
    ),
    fuentes: [PANTALLAS.plazasYLocales],
    faltantes: [],
  };
}

/** Rangos de renta que se reportan: debajo del mínimo, en el mínimo y hasta 5% arriba. */
const RANGOS_APRETADOS = new Set(["BAJO_MINIMO", "EN_MINIMO", "HASTA_5"]);

function rentasBajoMinimo(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Rentas contra el mínimo";
  if (!contexto.conPrecios) return faltaPrender("precios-y-reglas", titulo);
  if (contexto.locales === undefined) return faltaPrender("plano-de-locales", titulo);
  if (contexto.contratos === undefined) return faltaPrender("erp-de-plazas", titulo);
  const apretadas = rentasContraMinimo(
    contexto.plazas,
    contexto.locales,
    contexto.contratos,
    contexto.hoy,
  ).filter((renta) => RANGOS_APRETADOS.has(renta.comparacion.rango));
  if (apretadas.length === 0) {
    return sinDato(
      titulo,
      "Todas las rentas vigentes van más de 5% arriba de su mínimo.",
    );
  }
  const bajo = apretadas.filter((r) => r.comparacion.rango === "BAJO_MINIMO").length;
  return {
    titulo: `${formatCantidad(bajo, "renta", "rentas")} bajo el mínimo · ${formatCantidad(apretadas.length - bajo, "ajustada", "ajustadas")}`,
    resumen:
      "Rentas vigentes debajo del mínimo autorizado o hasta 5% arriba, de la más apretada a la más holgada.",
    filas: conTope(
      apretadas.map((renta) => ({
        etiqueta: `${renta.local.codigo} · ${renta.plaza.nombre}`,
        valor: `${formatMoneda(renta.contrato.rentaMensual)} contra ${formatMoneda(renta.local.precioMinimo)} · ${ETIQUETA_RANGO_RENTA[renta.comparacion.rango]}`,
        tono: renta.tono,
      })),
    ),
    fuentes: [PANTALLAS.precios],
    faltantes: [],
  };
}

function carteraDeRentas(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Cartera de rentas";
  if (contexto.cuentas === undefined) return faltaPrender("cobranza-de-rentas", titulo);
  if (contexto.locales === undefined) return faltaPrender("plano-de-locales", titulo);
  if (contexto.contratos === undefined) return faltaPrender("erp-de-plazas", titulo);
  const kpis = kpisCartera(contexto.cuentas.filter(esCuentaDeRenta), contexto.hoy);
  if (kpis.saldo <= 0) {
    return {
      ...sinDato(titulo, "No hay rentas por cobrar."),
      fuentes: [PANTALLAS.cobranzaDeRentas],
    };
  }
  const porPlaza = carteraPorPlaza(
    contexto.cuentas,
    contexto.plazas,
    contexto.locales,
    contexto.contratos,
    contexto.hoy,
  );
  return {
    titulo: `${formatMoneda(kpis.saldo)} de rentas por cobrar`,
    resumen:
      kpis.vencido > 0
        ? `${formatMoneda(kpis.vencido)} ya vencido en ${formatCantidad(kpis.cuentasVencidas, "cuenta", "cuentas")}. Primero la plaza que más debe.`
        : "Nada vencido todavía. Primero la plaza que más debe.",
    filas: conTope(
      porPlaza.map((fila) => ({
        etiqueta: nombreYCiudad(fila.plaza),
        valor:
          fila.vencido > 0
            ? `${formatMoneda(fila.saldo)} · vencido ${formatMoneda(fila.vencido)}`
            : formatMoneda(fila.saldo),
        tono: fila.vencido > 0 ? "rojo" : "verde",
      })),
    ),
    fuentes: [PANTALLAS.cobranzaDeRentas],
    faltantes: [],
  };
}

function contratosPorVencer(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Contratos por vencer";
  if (contexto.contratos === undefined) return faltaPrender("erp-de-plazas", titulo);
  if (contexto.locales === undefined) return faltaPrender("plano-de-locales", titulo);
  const plazaDe = new Map(contexto.plazas.map((plaza) => [plaza.id, plaza.nombre]));
  const vencimientos = proximosVencimientos(
    contexto.locales,
    contexto.contratos,
    contexto.hoy,
  );
  if (vencimientos.length === 0) {
    return sinDato(
      titulo,
      `Ningún contrato vigente vence en los próximos ${DIAS_POR_VENCER} días sin renovación.`,
    );
  }
  return {
    titulo: `${formatCantidad(vencimientos.length, "contrato vence", "contratos vencen")} en ${DIAS_POR_VENCER} días o menos`,
    resumen: "Del más próximo al más lejano; los ya vencidos sin renovar van primero.",
    filas: conTope(
      vencimientos.map(({ contrato, local, dias }) => ({
        etiqueta: `${contrato.folio} · ${local.codigo} · ${plazaDe.get(local.plazaId) ?? local.plazaId}`,
        valor:
          dias < 0
            ? `Venció el ${formatFecha(contrato.fin)}`
            : `Vence el ${formatFecha(contrato.fin)} · ${formatCantidad(dias, "día", "días")}`,
        tono: dias < 0 ? "rojo" : "ambar",
      })),
    ),
    fuentes: [PANTALLAS.contratosDeRenta],
    faltantes: [],
  };
}

function reportesDePlazas(contexto: ContextoDePlazas): RespuestaDelCopiloto {
  const titulo = "Reportes programados de plazas";
  if (contexto.programados === undefined) {
    return faltaPrender("reportes-programados", titulo);
  }
  const dePlazas = contexto.programados.filter((r) => r.tipo === REPORTE_DE_PLAZAS);
  if (dePlazas.length === 0) {
    return {
      ...sinDato(
        titulo,
        "No hay reportes de plazas programados. Prográmalo en Reportes programados con el tipo «Ocupación semanal de plazas».",
      ),
      fuentes: [PANTALLAS.reportesProgramados],
    };
  }
  return {
    titulo: formatCantidad(
      dePlazas.length,
      "reporte de plazas programado",
      "reportes de plazas programados",
    ),
    resumen:
      "Llegan por correo con la ocupación, las vacantes y los contratos por vencer de cada plaza. La frecuencia y los destinatarios se cambian en Reportes programados.",
    filas: dePlazas.map((reporte) => ({
      etiqueta: reporte.nombre,
      valor: reporte.activo
        ? `${etiquetaDeFrecuencia(reporte)} · ${formatCantidad(reporte.destinatarioIds.length, "destinatario", "destinatarios")}`
        : "Pausado",
      tono: reporte.activo ? "verde" : "neutro",
    })),
    fuentes: [PANTALLAS.reportesProgramados],
    faltantes: [],
  };
}

/** Contratos por vencer de una plaza: en ámbar si hay alguno. */
function filaDePorVencer(porVencer: number): FilaDeRespuesta {
  const fila = {
    etiqueta: "Contratos por vencer",
    valor: formatCantidad(porVencer, "contrato", "contratos"),
  };
  return porVencer > 0 ? { ...fila, tono: "ambar" } : fila;
}

/** La plaza que nombra la pregunta, con o sin la palabra «Plaza». */
function plazaMencionada(pregunta: string, plazas: readonly Plaza[]): Plaza | undefined {
  const texto = normalizarBusqueda(pregunta);
  return plazas.find((plaza) => {
    const nombre = normalizarBusqueda(plaza.nombre);
    return texto.includes(nombre) || texto.includes(nombre.replace(/^plaza /, ""));
  });
}

/**
 * Si la pregunta nombra una plaza, su ocupación, sus vacantes, sus contratos
 * por vencer y, si el contexto trae la cobranza de rentas (solución prendida y
 * permiso de rentas), su saldo; si no la nombra, `undefined` y contesta el
 * catálogo.
 */
export function responderPlaza(
  pregunta: string,
  contexto: ContextoDePlazas,
): RespuestaDelCopiloto | undefined {
  const plaza = plazaMencionada(pregunta, contexto.plazas);
  if (!plaza) return undefined;
  if (plaza.estatus === "PREVENTA") {
    return {
      ...sinDato(
        plaza.nombre,
        `${plaza.nombre} está en preventa: todavía no tiene ocupación que medir.`,
      ),
      fuentes: [PANTALLAS.plazasYLocales],
    };
  }
  const estado = estadosDe(contexto)?.find((e) => e.plaza.id === plaza.id);
  if (estado === undefined) return faltaPrender("plano-de-locales", plaza.nombre);
  const saldo =
    contexto.cuentas && contexto.contratos
      ? (carteraPorPlaza(
          contexto.cuentas,
          [plaza],
          estado.locales,
          contexto.contratos,
          contexto.hoy,
        ).at(0)?.saldo ?? 0)
      : undefined;
  return {
    titulo: plaza.nombre,
    resumen:
      saldo === undefined
        ? `${plaza.ciudad}, ${plaza.estado}. Su ocupación, sus vacantes y sus contratos por vencer.`
        : `${plaza.ciudad}, ${plaza.estado}. Su ocupación, sus vacantes, sus contratos por vencer y lo que debe de rentas.`,
    filas: [
      filaDeOcupacion(estado),
      { etiqueta: "Locales vacantes", valor: locales(estado.resumen.disponibles) },
      filaDePorVencer(estado.resumen.porVencer),
      ...(saldo === undefined
        ? []
        : [{ etiqueta: "Rentas por cobrar", valor: formatMoneda(saldo) }]),
    ],
    fuentes: [PANTALLAS.plazasYLocales],
    faltantes: [],
  };
}

export const INTENCIONES_DE_PLAZAS: readonly Intencion<ContextoDePlazas>[] = [
  {
    id: "ocupacion-por-plaza",
    pregunta: "¿Cómo va la ocupación de cada plaza?",
    grupo: "Ocupación",
    claves: ["ocupacion", "cada plaza", "como va", "ocupad", "llena"],
    perfiles: ["PLAZAS"],
    responder: ocupacionPorPlaza,
  },
  {
    id: "ocupacion-del-norte",
    pregunta:
      "¿Cómo ha cambiado la ocupación de las plazas del norte en los últimos 12 meses?",
    grupo: "Ocupación",
    claves: [
      "norte",
      "nuevo leon",
      "coahuila",
      "historic",
      "evolucion",
      "cambiado",
      "12 meses",
      "ultimos",
      "tendencia",
    ],
    perfiles: ["PLAZAS"],
    responder: ocupacionDelNorte,
  },
  {
    id: "locales-vacantes",
    pregunta: "¿Qué locales tengo vacantes y en qué plaza?",
    grupo: "Locales",
    claves: ["vacant", "local", "libre", "vacio", "desocupad"],
    perfiles: ["PLAZAS"],
    responder: localesVacantes,
  },
  {
    id: "rentas-contra-minimo",
    pregunta: "¿Qué rentas están por debajo o cerca del mínimo autorizado?",
    grupo: "Rentas",
    claves: ["minimo", "debajo", "cerca del", "piso", "precio", "margen"],
    perfiles: ["PLAZAS"],
    responder: rentasBajoMinimo,
  },
  {
    id: "cartera-de-rentas",
    pregunta: "¿Cuánto me deben de rentas y en qué plazas?",
    grupo: "Cobranza",
    claves: ["deben", "cuanto", "cartera", "cobr", "adeud", "vencid", "saldo"],
    perfiles: ["PLAZAS"],
    permiso: PERMISO_DE_RENTAS,
    responder: carteraDeRentas,
  },
  {
    id: "contratos-por-vencer",
    pregunta: `¿Qué contratos de renta vencen en los próximos ${DIAS_POR_VENCER} días?`,
    grupo: "Contratos",
    claves: ["contrato", "vencen", "renov", `${DIAS_POR_VENCER} dias`, "proximos"],
    perfiles: ["PLAZAS"],
    responder: contratosPorVencer,
  },
  {
    id: "reportes-de-plazas",
    pregunta: "¿Qué reportes de plazas tengo programados?",
    grupo: "Reportes",
    claves: ["reporte", "programad", "semanal", "correo", "envi"],
    perfiles: ["PLAZAS"],
    responder: reportesDePlazas,
  },
];
