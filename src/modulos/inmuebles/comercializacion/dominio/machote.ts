import type { ContratoRenta, Local, Plaza } from "@/modulos/inmuebles";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import { renderPlantilla } from "@/nucleo/mensajeria";

import { ETIQUETA_CUANDO, describirIncremento } from "../../dominio/precios";
import { mesesDeContrato } from "./contratos";

/*
 * Machote del contrato de arrendamiento (decisión 13): nueve cláusulas en
 * lenguaje neutro con variables `{{nombre}}` que pinta `renderPlantilla` del
 * núcleo. Es texto de demostración: no lo revisó un abogado.
 */

export interface ClausulaMachote {
  titulo: string;
  texto: string;
}

export interface Machote {
  titulo: string;
  proemio: string;
  clausulas: readonly ClausulaMachote[];
  firmas: readonly { rol: string; nombre: string }[];
}

export const MACHOTE_ARRENDAMIENTO: Machote = {
  titulo: "Contrato de arrendamiento de local comercial",
  proemio:
    "Contrato {{folio}} de arrendamiento que celebran, por una parte, {{arrendador}}, con RFC {{rfcArrendador}} (en adelante, «el Arrendador») y, por la otra, {{arrendatario}}, con RFC {{rfc}} (en adelante, «el Arrendatario»), al tenor de las siguientes cláusulas.",
  clausulas: [
    {
      titulo: "Objeto",
      texto:
        "El Arrendador concede al Arrendatario el uso temporal del local {{local}}, de {{m2}} m², ubicado en {{plaza}}, para operarlo conforme al giro autorizado.",
    },
    {
      titulo: "Renta",
      texto:
        "El Arrendatario pagará una renta mensual de {{rentaMensual}} ({{rentaLetra}}), más el impuesto aplicable, por mes adelantado y dentro de los primeros cinco días de cada mes.",
    },
    {
      titulo: "Plazo",
      texto:
        "El contrato tendrá una vigencia forzosa de {{plazoMeses}} meses, del {{inicio}} al {{fin}}.",
    },
    {
      titulo: "Depósito en garantía",
      texto:
        "A la firma, el Arrendatario entregará un depósito en garantía de {{deposito}}, que se le devolverá al término del contrato, descontados los adeudos y daños que hubiera.",
    },
    {
      titulo: "Meses de gracia",
      texto:
        "El Arrendatario tendrá {{mesesGracia}} mes(es) de gracia sin renta al inicio de la vigencia para acondicionar el local.",
    },
    {
      titulo: "Actualización anual",
      texto: "La renta se actualizará cada año conforme a la regla pactada: {{regla}}.",
    },
    {
      titulo: "Mantenimiento",
      texto:
        "El Arrendatario conservará el local en buen estado y cubrirá la cuota de mantenimiento de áreas comunes que fije el Arrendador. El Arrendador atenderá el mantenimiento de las áreas comunes.",
    },
    {
      titulo: "Causas de rescisión",
      texto:
        "Son causa de rescisión sin responsabilidad para el Arrendador la falta de pago de dos rentas consecutivas, el cambio de giro sin autorización por escrito, el subarrendamiento total o parcial y el incumplimiento grave de cualquier obligación de este contrato.",
    },
    {
      titulo: "Jurisdicción",
      texto:
        "Para interpretar y cumplir este contrato, las partes se someten a los tribunales competentes de la ciudad donde se ubica {{plaza}} y renuncian a cualquier otro fuero.",
    },
  ],
  firmas: [
    { rol: "El Arrendador", nombre: "{{arrendador}}" },
    { rol: "El Arrendatario", nombre: "{{arrendatario}}" },
  ],
};

/** Una por cláusula: el machote tiene nueve. */
const ORDINALES = [
  "Primera",
  "Segunda",
  "Tercera",
  "Cuarta",
  "Quinta",
  "Sexta",
  "Séptima",
  "Octava",
  "Novena",
] as const;

/* --------------------------------------------------------- Monto en letra */

const UNIDADES = [
  "",
  "un",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
  "veintiún",
  "veintidós",
  "veintitrés",
  "veinticuatro",
  "veinticinco",
  "veintiséis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
] as const;
const DECENAS = [
  "",
  "",
  "",
  "treinta",
  "cuarenta",
  "cincuenta",
  "sesenta",
  "setenta",
  "ochenta",
  "noventa",
] as const;
const CENTENAS = [
  "",
  "ciento",
  "doscientos",
  "trescientos",
  "cuatrocientos",
  "quinientos",
  "seiscientos",
  "setecientos",
  "ochocientos",
  "novecientos",
] as const;

/** Entero de 1 a 999 en letra, con apócope («un») porque siempre precede a un sustantivo. */
function centenasEnLetra(n: number): string {
  if (n === 100) return "cien";
  const centena = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (centena > 0) partes.push(CENTENAS[centena]);
  if (resto > 0) {
    const unidad = resto % 10;
    partes.push(
      resto < 30
        ? UNIDADES[resto]
        : unidad === 0
          ? DECENAS[resto / 10]
          : `${DECENAS[Math.floor(resto / 10)]} y ${UNIDADES[unidad]}`,
    );
  }
  return partes.join(" ");
}

function enteroEnLetra(n: number): string {
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones > 0) {
    partes.push(millones === 1 ? "un millón" : `${centenasEnLetra(millones)} millones`);
  }
  if (miles > 0) partes.push(miles === 1 ? "mil" : `${centenasEnLetra(miles)} mil`);
  if (resto > 0) partes.push(centenasEnLetra(resto));
  return partes.join(" ");
}

/**
 * Monto en letra al estilo de los contratos mexicanos, hasta 999,999,999:
 * 18740.5 → «dieciocho mil setecientos cuarenta pesos 50/100 M.N.».
 */
export function montoEnLetra(monto: number): string {
  const centavosTotales = Math.round(monto * 100);
  const pesos = Math.floor(centavosTotales / 100);
  const centavos = String(centavosTotales % 100).padStart(2, "0");
  const sustantivo =
    pesos === 1 ? "peso" : pesos % 1_000_000 === 0 && pesos > 0 ? "de pesos" : "pesos";
  return `${enteroEnLetra(pesos)} ${sustantivo} ${centavos}/100 M.N.`;
}

/* ---------------------------------------------------------------- Valores */

export interface DatosMachote {
  contrato: ContratoRenta;
  local: Pick<Local, "codigo" | "areaM2">;
  plaza: Pick<Plaza, "nombre">;
  /** `undefined` si el cliente ya no está en el catálogo: sus variables quedan marcadas. */
  arrendatario?: { nombre: string; rfc: string };
  /** La empresa sembrada; `undefined` si no se encontró. */
  arrendador?: { razonSocial: string; rfc: string };
}

/** Los valores de las variables del machote; las que no se conocen no se incluyen. */
export function valoresDelMachote(datos: DatosMachote): Record<string, string> {
  const { contrato, local, plaza, arrendatario, arrendador } = datos;
  return {
    folio: contrato.folio,
    local: local.codigo,
    plaza: plaza.nombre,
    m2: formatNumero(local.areaM2),
    rentaMensual: formatMoneda(contrato.rentaMensual),
    rentaLetra: montoEnLetra(contrato.rentaMensual),
    plazoMeses: formatNumero(mesesDeContrato(contrato)),
    inicio: formatFecha(contrato.inicio),
    fin: formatFecha(contrato.fin),
    deposito: formatMoneda(contrato.rentaMensual * contrato.depositoMeses),
    mesesGracia: formatNumero(contrato.mesesGracia),
    regla: `${describirIncremento(contrato.reglaPactada)}, ${ETIQUETA_CUANDO[contrato.reglaPactada.cuando].toLowerCase()}`,
    ...(arrendatario ? { arrendatario: arrendatario.nombre, rfc: arrendatario.rfc } : {}),
    ...(arrendador
      ? { arrendador: arrendador.razonSocial, rfcArrendador: arrendador.rfc }
      : {}),
  };
}

/* ---------------------------------------------------------------- Pintado */

/** Un trozo de texto pintado; `faltante` si es una variable que quedó sin valor. */
export interface Segmento {
  texto: string;
  faltante: boolean;
}

/** Parte un texto pintado en trozos, aislando las variables sin valor para marcarlas. */
export function segmentosConFaltantes(
  texto: string,
  faltantes: readonly string[],
): Segmento[] {
  const marcas = faltantes.map((nombre) => `{{${nombre}}}`);
  const segmentos: Segmento[] = [];
  let resto = texto;
  while (resto.length > 0) {
    const siguiente = marcas
      .map((marca) => ({ marca, indice: resto.indexOf(marca) }))
      .filter((m) => m.indice >= 0)
      .sort((a, b) => a.indice - b.indice)[0];
    if (!siguiente) {
      segmentos.push({ texto: resto, faltante: false });
      break;
    }
    if (siguiente.indice > 0) {
      segmentos.push({ texto: resto.slice(0, siguiente.indice), faltante: false });
    }
    segmentos.push({ texto: siguiente.marca, faltante: true });
    resto = resto.slice(siguiente.indice + siguiente.marca.length);
  }
  return segmentos;
}

export interface ClausulaPintada {
  ordinal: string;
  titulo: string;
  segmentos: Segmento[];
}

export interface ContratoPintado {
  titulo: string;
  proemio: Segmento[];
  clausulas: ClausulaPintada[];
  firmas: { rol: string; nombre: Segmento[] }[];
  /** Variables sin valor en todo el contrato, una vez cada una. */
  faltantes: string[];
}

/** Pinta el machote con `renderPlantilla`; las variables sin valor quedan marcadas. */
export function pintarMachote(
  machote: Machote,
  valores: Record<string, string>,
): ContratoPintado {
  const faltantes = new Set<string>();
  const pintar = (texto: string): Segmento[] => {
    const resultado = renderPlantilla(texto, valores);
    resultado.faltantes.forEach((f) => faltantes.add(f));
    return segmentosConFaltantes(resultado.texto, resultado.faltantes);
  };
  const contrato = {
    titulo: machote.titulo,
    proemio: pintar(machote.proemio),
    clausulas: machote.clausulas.map((clausula, i) => ({
      ordinal: ORDINALES[i],
      titulo: clausula.titulo,
      segmentos: pintar(clausula.texto),
    })),
    firmas: machote.firmas.map((firma) => ({
      rol: firma.rol,
      nombre: pintar(firma.nombre),
    })),
  };
  return { ...contrato, faltantes: [...faltantes] };
}
