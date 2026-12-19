import { formatCantidad, formatFecha, formatMoneda } from "@/nucleo/formato";

import type { ContextoFiscal, RevisionDelBuzon } from "../datos/fiscal";
import {
  REGLAS_DE_ANOMALIA,
  etiquetaDeIva,
  principalesProveedores,
  recibidasSinRegistrar,
  uuidsRepetidos,
  type AnomaliaDeCfdi,
} from "../dominio/fiscal";
import {
  faltaPrender,
  sinDato,
  type FilaDeRespuesta,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";
import { PANTALLAS } from "../dominio/respuestas";
import {
  ETIQUETA_SEVERIDAD_DEL_COPILOTO,
  SEVERIDADES,
  TONO_SEVERIDAD_DEL_COPILOTO,
} from "../dominio/severidad";

/*
 * Lo que sabe contestar la gestión fiscal (decisión 4 del sub-plan 18b), con
 * los CFDI del Buzón SAT. Sus listas salen completas, sin tope: el Buzón no
 * dice qué CFDI tiene una anomalía ni por qué. Diseño propio, por validar con
 * Allan.
 */

const REVISION = "Revisión";
const IMPUESTOS = "Impuestos";

/** CFDI no cambia en plural. */
const textoDeCfdi = (cantidad: number) => formatCantidad(cantidad, "CFDI", "CFDI");

const textoDeAnomalias = (cantidad: number) =>
  formatCantidad(cantidad, "anomalía", "anomalías");

/** Contesta con el buzón o, si está apagado, dice que falta prenderlo. */
function conBuzon(
  titulo: string,
  responder: (buzon: RevisionDelBuzon, contexto: ContextoFiscal) => RespuestaDelCopiloto,
): (contexto: ContextoFiscal) => RespuestaDelCopiloto {
  return (contexto) =>
    contexto.buzon
      ? responder(contexto.buzon, contexto)
      : faltaPrender("buzon-sat", titulo);
}

function filaDeAnomalia({
  folio,
  regla,
  severidad,
  detalle,
}: AnomaliaDeCfdi): FilaDeRespuesta {
  return {
    etiqueta: `${folio} · ${detalle}`,
    valor: `${ETIQUETA_SEVERIDAD_DEL_COPILOTO[severidad]} · ${REGLAS_DE_ANOMALIA[regla].etiqueta}`,
    tono: TONO_SEVERIDAD_DEL_COPILOTO[severidad],
  };
}

const TITULO_ANOMALIAS = "Anomalías en tus CFDI";

const anomalias = conBuzon(TITULO_ANOMALIAS, ({ anomalias: lista }) => {
  if (lista.length === 0) {
    return sinDato(TITULO_ANOMALIAS, "Revisé tus CFDI y no encontré anomalías.");
  }
  const cfdi = new Set(lista.map((anomalia) => anomalia.facturaId)).size;
  return {
    titulo: `${textoDeAnomalias(lista.length)} en ${textoDeCfdi(cfdi)}`,
    resumen:
      "Primero cuántas hay de cada severidad y luego cada una, de la más grave a la más leve.",
    filas: [
      ...SEVERIDADES.flatMap((severidad) => {
        const cuantas = lista.filter((a) => a.severidad === severidad).length;
        return cuantas === 0
          ? []
          : [
              {
                etiqueta: `Severidad ${ETIQUETA_SEVERIDAD_DEL_COPILOTO[severidad].toLowerCase()}`,
                valor: textoDeAnomalias(cuantas),
                tono: TONO_SEVERIDAD_DEL_COPILOTO[severidad],
              },
            ];
      }),
      ...lista.map(filaDeAnomalia),
    ],
    fuentes: [PANTALLAS.buzonSat],
    faltantes: [],
  };
});

const TITULO_DUPLICADOS = "CFDI duplicados";

const duplicados = conBuzon(TITULO_DUPLICADOS, ({ cfdi, anomalias: lista }) => {
  const repetidos = uuidsRepetidos(cfdi).length;
  if (repetidos === 0) {
    return sinDato(
      TITULO_DUPLICADOS,
      "No hay CFDI duplicados: ningún UUID se repite en el buzón.",
    );
  }
  const suyas = lista.filter((anomalia) => anomalia.regla === "UUID_REPETIDO");
  return {
    titulo: `${formatCantidad(repetidos, "UUID repetido", "UUID repetidos")} en ${textoDeCfdi(suyas.length)}`,
    resumen: "Registra solo uno de cada UUID y descarta los demás en el Buzón SAT.",
    filas: suyas.map(filaDeAnomalia),
    fuentes: [PANTALLAS.buzonSat],
    faltantes: [],
  };
});

const TITULO_IVA = "IVA estimado del mes";

const iva = conBuzon(TITULO_IVA, ({ resumen }) => {
  const aparte =
    resumen.enDolares === 0
      ? ""
      : ` ${formatCantidad(resumen.enDolares, "CFDI en dólares queda fuera", "CFDI en dólares quedan fuera")} de la cuenta.`;
  if (resumen.cfdi === resumen.enDolares) {
    return sinDato(TITULO_IVA, `No hay CFDI en pesos este mes.${aparte}`);
  }
  return {
    titulo: `${etiquetaDeIva(resumen.ivaPorPagar)}: ${formatMoneda(Math.abs(resumen.ivaPorPagar))}`,
    resumen: `Es el trasladado menos el acreditable del mes, un estimado de demostración y no una declaración.${aparte}`,
    filas: [
      {
        etiqueta: "IVA trasladado de lo emitido",
        valor: formatMoneda(resumen.ivaTrasladado),
      },
      {
        etiqueta: "IVA acreditable de lo recibido y registrado",
        valor: formatMoneda(resumen.ivaAcreditable),
      },
    ],
    fuentes: [PANTALLAS.buzonSat, PANTALLAS.polizasPorConfirmar],
    faltantes: [],
  };
});

const TITULO_SIN_REGISTRAR = "Facturas recibidas por registrar";

const sinRegistrar = conBuzon(TITULO_SIN_REGISTRAR, ({ cfdi, anomalias: lista }) => {
  const pendientes = recibidasSinRegistrar(cfdi);
  if (pendientes.length === 0) {
    return sinDato(TITULO_SIN_REGISTRAR, "Todas las facturas recibidas están al día.");
  }
  const atrasadas = new Map(
    lista
      .filter((anomalia) => anomalia.regla === "SIN_REGISTRAR")
      .map((anomalia) => [anomalia.facturaId, anomalia.severidad]),
  );
  return {
    titulo: formatCantidad(
      pendientes.length,
      "factura recibida por registrar",
      "facturas recibidas por registrar",
    ),
    resumen:
      "De la más antigua a la más reciente; con color, las que ya esperaron de más.",
    filas: pendientes.map((factura) => {
      const severidad = atrasadas.get(factura.id);
      return {
        etiqueta: `${factura.folio} · ${factura.nombreEmisor}`,
        valor: `${formatMoneda(factura.total, factura.moneda)} · ${formatFecha(factura.fecha)}`,
        ...(severidad ? { tono: TONO_SEVERIDAD_DEL_COPILOTO[severidad] } : {}),
      };
    }),
    fuentes: [PANTALLAS.buzonSat],
    faltantes: [],
  };
});

const TITULO_PROVEEDORES = "Principales proveedores del mes";

const proveedores = conBuzon(TITULO_PROVEEDORES, ({ cfdi }, { hoy }) => {
  const principales = principalesProveedores(cfdi, hoy);
  if (principales.length === 0) {
    return sinDato(TITULO_PROVEEDORES, "No hay CFDI recibidos en pesos este mes.");
  }
  const [primero] = principales;
  return {
    titulo: `${primero.nombre} es tu principal proveedor del mes`,
    resumen: "Por el total de sus CFDI recibidos este mes en pesos, de mayor a menor.",
    filas: principales.map((proveedor) => ({
      etiqueta: proveedor.nombre,
      valor: `${formatMoneda(proveedor.total)} · ${textoDeCfdi(proveedor.cfdi)}`,
    })),
    fuentes: [PANTALLAS.buzonSat],
    faltantes: [],
  };
});

export const INTENCIONES_FISCALES: readonly Intencion<ContextoFiscal>[] = [
  {
    id: "anomalias",
    pregunta: "¿Qué anomalías hay en mis CFDI?",
    grupo: REVISION,
    claves: ["anomal", "error", "problema", "raro", "inconsisten"],
    perfiles: ["FISCAL", "DIRECCION"],
    responder: anomalias,
  },
  {
    id: "duplicados",
    pregunta: "¿Hay CFDI duplicados?",
    grupo: REVISION,
    claves: ["duplicad", "repetid", "uuid", "doble"],
    perfiles: ["FISCAL", "DIRECCION"],
    responder: duplicados,
  },
  {
    id: "iva",
    pregunta: "¿Cuánto IVA voy a pagar este mes?",
    grupo: IMPUESTOS,
    claves: ["iva", "impuesto", "pag", "trasladad", "acreditable"],
    perfiles: ["FISCAL", "DIRECCION"],
    responder: iva,
  },
  {
    id: "sin-registrar",
    pregunta: "¿Qué facturas recibidas faltan por registrar?",
    grupo: REVISION,
    claves: ["registr", "falta", "pendiente", "recibid", "factura"],
    perfiles: ["FISCAL", "DIRECCION"],
    responder: sinRegistrar,
  },
  {
    id: "proveedores",
    pregunta: "¿Quiénes son mis principales proveedores este mes?",
    grupo: REVISION,
    claves: ["proveedor", "principal", "compr", "gast"],
    perfiles: ["FISCAL", "DIRECCION"],
    responder: proveedores,
  },
];
