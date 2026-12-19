import { diasEntre } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMesAnio,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import type { ContextoDeInteligencia } from "../datos/inteligencia";
import {
  DIAS_SIN_SEGUIMIENTO,
  ETIQUETA_TEMA_DE_ENCUESTA,
  ETIQUETA_TIPO_DE_RESPUESTA,
  MESES_DE_ENCUESTA,
  TONO_TIPO_DE_RESPUESTA,
  detractoresSinSeguimiento,
  fraccionDeTipo,
  nps,
  npsPorMes,
  npsPorSucursal,
  temaQueMasCae,
  textoDeRespuestas,
  tipoDeRespuesta,
} from "../dominio/encuestas";
import { sinDato, type Intencion, type RespuestaDelCopiloto } from "../dominio/motor";
import { PANTALLAS, conTope } from "../dominio/respuestas";

/*
 * Lo que sabe contestar el centro de inteligencia (decisión 9 del sub-plan
 * 18b), con las encuestas del periodo. Diseño propio, por validar con Allan.
 */

/** Comentarios que enseña la respuesta de los más recientes. */
const MAXIMO_DE_COMENTARIOS = 5;

const FUENTES = [PANTALLAS.centroDeInteligencia];

const textoDeNps = (valor: number, respuestas: number) =>
  `NPS ${formatNumero(valor)} · ${textoDeRespuestas(respuestas)}`;

/** Sin respuestas en el periodo, toda pregunta contesta lo mismo. */
function conRespuestas(
  titulo: string,
  responder: (contexto: ContextoDeInteligencia) => RespuestaDelCopiloto,
): (contexto: ContextoDeInteligencia) => RespuestaDelCopiloto {
  return (contexto) =>
    contexto.encuestas.length === 0
      ? sinDato(titulo, "No hay respuestas en el periodo.")
      : responder(contexto);
}

const satisfaccion = conRespuestas("Satisfacción de los clientes", (contexto) => {
  const { encuestas, hoy } = contexto;
  const fraccion = (tipo: "PROMOTOR" | "DETRACTOR") =>
    formatPorcentaje(fraccionDeTipo(encuestas, tipo), 0);
  return {
    titulo: `NPS de ${formatNumero(nps(encuestas) ?? 0)} con ${textoDeRespuestas(encuestas.length)}`,
    resumen: `En ${formatCantidad(MESES_DE_ENCUESTA, "mes", "meses")}, ${fraccion("PROMOTOR")} son promotores y ${fraccion("DETRACTOR")} detractores. Así va mes a mes.`,
    filas: npsPorMes(encuestas, hoy).map(({ mes, nps: valor, respuestas }) => ({
      etiqueta: formatMesAnio(mes),
      valor: valor === null ? "Sin respuestas" : textoDeNps(valor, respuestas),
    })),
    fuentes: FUENTES,
    faltantes: [],
  };
});

const TITULO_TEMA = "El tema que más preocupa";

const tema = conRespuestas(TITULO_TEMA, ({ encuestas, hoy }) => {
  const caida = temaQueMasCae(encuestas, hoy);
  if (!caida) return sinDato(TITULO_TEMA, "Ningún tema bajó el último mes completo.");
  const puntos = formatCantidad(caida.caida, "punto", "puntos");
  return {
    titulo: `${ETIQUETA_TEMA_DE_ENCUESTA[caida.tema]} es el tema que más cae: ${puntos} menos`,
    resumen: "Comparo el NPS del último mes completo con el del mes previo.",
    filas: [
      {
        etiqueta: `NPS en ${formatMesAnio(caida.mesPrevio)}`,
        valor: formatNumero(caida.npsPrevio),
      },
      {
        etiqueta: `NPS en ${formatMesAnio(caida.mesUltimo)}`,
        valor: formatNumero(caida.npsUltimo),
      },
      { etiqueta: "Caída", valor: puntos, tono: "rojo" },
    ],
    fuentes: FUENTES,
    faltantes: [],
  };
});

const TITULO_DETRACTORES = "Detractores sin seguimiento";

const detractores = conRespuestas(TITULO_DETRACTORES, (contexto) => {
  const { encuestas, hoy, nombreDeCliente } = contexto;
  const desatendidos = detractoresSinSeguimiento(encuestas, hoy);
  const plazo = formatCantidad(DIAS_SIN_SEGUIMIENTO, "día", "días");
  if (desatendidos.length === 0) {
    return sinDato(
      TITULO_DETRACTORES,
      `Ningún detractor lleva más de ${plazo} sin seguimiento.`,
    );
  }
  return {
    titulo: formatCantidad(
      desatendidos.length,
      "detractor sin seguimiento",
      "detractores sin seguimiento",
    ),
    resumen: `Con más de ${plazo} de espera, primero el más antiguo.`,
    filas: conTope(
      desatendidos.map((encuesta) => ({
        etiqueta: `${nombreDeCliente(encuesta.clienteId)} · ${ETIQUETA_TEMA_DE_ENCUESTA[encuesta.tema]}`,
        valor: formatCantidad(diasEntre(encuesta.fecha, hoy), "día", "días"),
        tono: "rojo",
      })),
    ),
    fuentes: FUENTES,
    faltantes: [],
  };
});

const TITULO_SUCURSAL = "La sucursal con menor NPS";

const sucursal = conRespuestas(TITULO_SUCURSAL, ({ encuestas, nombreDeSucursal }) => {
  const sucursales = npsPorSucursal(encuestas);
  if (sucursales.length < 2) return sinDato(TITULO_SUCURSAL, "Solo ves una sucursal.");
  const [peor] = sucursales;
  return {
    titulo: `${nombreDeSucursal(peor.sucursalId)} tiene el NPS más bajo`,
    resumen: "El NPS de cada sucursal en el periodo, de la peor a la mejor.",
    filas: sucursales.map(({ sucursalId, nps: valor, respuestas }) => ({
      etiqueta: nombreDeSucursal(sucursalId),
      valor: textoDeNps(valor, respuestas),
    })),
    fuentes: FUENTES,
    faltantes: [],
  };
});

const TITULO_COMENTARIOS = "Comentarios recientes";

const comentarios = conRespuestas(
  TITULO_COMENTARIOS,
  ({ encuestas, nombreDeCliente }) => {
    const recientes = encuestas
      .flatMap((encuesta) =>
        encuesta.comentario === undefined
          ? []
          : [{ encuesta, comentario: encuesta.comentario }],
      )
      .sort((a, b) => b.encuesta.fecha.localeCompare(a.encuesta.fecha))
      .slice(0, MAXIMO_DE_COMENTARIOS);
    if (recientes.length === 0) {
      return sinDato(TITULO_COMENTARIOS, "Nadie dejó un comentario en el periodo.");
    }
    return {
      titulo: formatCantidad(
        recientes.length,
        "comentario reciente",
        "comentarios recientes",
      ),
      resumen: "Del más reciente al más antiguo, con la calificación que dieron.",
      filas: recientes.map(({ encuesta, comentario }) => {
        const tipo = tipoDeRespuesta(encuesta.calificacion);
        return {
          etiqueta: `${nombreDeCliente(encuesta.clienteId)}, ${formatFecha(encuesta.fecha)}: «${comentario}»`,
          valor: `${formatNumero(encuesta.calificacion)} · ${ETIQUETA_TIPO_DE_RESPUESTA[tipo]}`,
          tono: TONO_TIPO_DE_RESPUESTA[tipo],
        };
      }),
      fuentes: FUENTES,
      faltantes: [],
    };
  },
);

export const INTENCIONES_DE_INTELIGENCIA: readonly Intencion<ContextoDeInteligencia>[] = [
  {
    id: "satisfaccion",
    pregunta: "¿Cómo va la satisfacción de los clientes?",
    grupo: "Satisfacción",
    claves: ["satisf", "nps", "content", "como va", "encuesta"],
    perfiles: ["COMERCIAL", "DIRECCION"],
    responder: satisfaccion,
  },
  {
    id: "tema",
    pregunta: "¿Qué tema preocupa más?",
    grupo: "Satisfacción",
    claves: ["tema", "preocup", "cae", "caida", "bajo"],
    perfiles: ["COMERCIAL", "DIRECCION"],
    responder: tema,
  },
  {
    id: "detractores",
    pregunta: "¿Qué detractores no tienen seguimiento?",
    grupo: "Seguimiento",
    claves: ["detractor", "seguimiento", "molest", "inconform", "atender"],
    perfiles: ["COMERCIAL", "DIRECCION"],
    responder: detractores,
  },
  {
    id: "sucursal",
    pregunta: "¿Qué sucursal está peor?",
    grupo: "Satisfacción",
    claves: ["sucursal", "peor", "compar"],
    perfiles: ["COMERCIAL", "DIRECCION"],
    responder: sucursal,
  },
  {
    id: "comentarios",
    pregunta: "¿Qué dicen los comentarios recientes?",
    grupo: "Seguimiento",
    claves: ["comentario", "dicen", "opin", "recient", "queja"],
    perfiles: ["COMERCIAL", "DIRECCION"],
    responder: comentarios,
  },
];
