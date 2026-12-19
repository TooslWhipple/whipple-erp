import { normalizarBusqueda } from "@/nucleo/formato";
import { normalizarRfc } from "@/nucleo/rfc";
import type { Entidad, MomentoISO } from "@/nucleo/tipos";

import type { Cliente } from "../../dominio/tipos";

/*
 * Identidad única de cliente (decisión 8 del sub-plan 08 del catálogo 88;
 * diseño propio, por validar con Allan). Las fuentes son simuladas: CRM,
 * facturación y WhatsApp. Un RFC idéntico y no genérico vincula solo; si
 * registro y cliente traen RFC distintos, no son candidatos; sin RFC, el
 * puntaje suma teléfono igual y nombre parecido, y desde 50 puntos el
 * registro entra a la cola de revisión. Unir solo vincula: no fusiona ni
 * borra clientes.
 */

export type FuenteDeCliente = "CRM" | "FACTURACION" | "WHATSAPP";

export const FUENTES_DE_CLIENTE: readonly FuenteDeCliente[] = [
  "CRM",
  "FACTURACION",
  "WHATSAPP",
];

export const ETIQUETA_FUENTE: Record<FuenteDeCliente, string> = {
  CRM: "CRM",
  FACTURACION: "Facturación",
  WHATSAPP: "WhatsApp",
};

/** Lo que decidió una persona sobre un registro de la cola. */
export interface DecisionDeCruce {
  tipo: "UNIDO" | "DISTINTO";
  /** Solo en `UNIDO`: el cliente con que se vinculó. */
  clienteId?: string;
  decididoPor: string;
  decididoEn: MomentoISO;
}

/** Un registro de una fuente externa (simulada). De la empresa, sin sucursal. */
export interface RegistroDeFuente extends Entidad {
  fuente: FuenteDeCliente;
  nombre: string;
  rfc?: string;
  telefono?: string;
  correo?: string;
  decision?: DecisionDeCruce;
}

/** El identificador propio de un cliente: `UNI-` y seis dígitos. */
export interface IdentidadDeCliente extends Entidad {
  clienteId: string;
  uni: string;
}

/** Un cliente que podría ser el mismo que el registro, con su puntaje y por qué. */
export interface CandidatoDeCruce {
  clienteId: string;
  puntaje: number;
  motivos: string[];
}

/** Un registro por revisar y sus candidatos, de mayor a menor puntaje. */
export interface CruceDeIdentidad {
  registro: RegistroDeFuente;
  candidatos: CandidatoDeCruce[];
  /** El del mejor candidato. */
  puntaje: number;
  /** 80 puntos o más. */
  fuerte: boolean;
}

export type SituacionDeRegistro =
  | { tipo: "VINCULADO"; clienteId: string; por: "RFC" | "DECISION" }
  | { tipo: "POR_REVISAR"; candidatos: CandidatoDeCruce[] }
  | { tipo: "SIN_COINCIDENCIA" }
  | { tipo: "DISTINTO" };

export type TipoSituacion = SituacionDeRegistro["tipo"];

export const ETIQUETA_SITUACION: Record<TipoSituacion, string> = {
  VINCULADO: "Vinculado",
  POR_REVISAR: "Por revisar",
  SIN_COINCIDENCIA: "Sin coincidencia",
  DISTINTO: "No es el mismo",
};

/** Desde este puntaje un registro entra a la cola de revisión. */
export const UMBRAL_DE_REVISION = 50;
/** Desde este puntaje el cruce es fuerte. */
export const UMBRAL_DE_CRUCE_FUERTE = 80;

/** Puntos por teléfono igual, nombre muy parecido y nombre parecido; el total no pasa de 99. */
export const PUNTOS_TELEFONO = 60;
export const PUNTOS_NOMBRE_MUY_PARECIDO = 50;
export const PUNTOS_NOMBRE_PARECIDO = 30;
const PUNTAJE_MAXIMO_SIN_RFC = 99;
const PUNTAJE_RFC = 100;

const SIMILITUD_MUY_PARECIDO = 0.8;
const SIMILITUD_PARECIDO = 0.5;

/** RFC genérico del SAT para las ventas a público en general. */
export const RFC_PUBLICO_EN_GENERAL = "XAXX010101000";

/** RFC genéricos del SAT (público en general y extranjeros): no identifican a nadie. */
export const RFC_GENERICOS: readonly string[] = [RFC_PUBLICO_EN_GENERAL, "XEXX010101000"];

/** Sufijos de sociedad que no distinguen un nombre, ya sin puntuación. */
const SUFIJOS_DE_SOCIEDAD = /\b(?:s de r l|de c v|de cv|sapi|srl|sa)\b/g;

/** El RFC que sirve para identificar: normalizado y no genérico; si no, `undefined`. */
export function rfcIdentificador(rfc: string | undefined): string | undefined {
  if (!rfc?.trim()) {
    return undefined;
  }
  const normalizado = normalizarRfc(rfc);
  return RFC_GENERICOS.includes(normalizado) ? undefined : normalizado;
}

/** Los últimos 10 dígitos de un teléfono, o `undefined` si no hay suficientes. */
export function telefonoComparable(telefono: string | undefined): string | undefined {
  const digitos = (telefono ?? "").replace(/\D/g, "");
  return digitos.length >= 10 ? digitos.slice(-10) : undefined;
}

/**
 * Nombre para comparar: sin acentos ni mayúsculas, sin puntuación, sin los
 * sufijos de sociedad (S.A., de C.V., SAPI, SRL, S. de R.L.) y sin letras sueltas.
 */
export function normalizarNombre(nombre: string): string {
  return normalizarBusqueda(nombre)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(SUFIJOS_DE_SOCIEDAD, " ")
    .split(" ")
    .filter((palabra) => palabra.length > 1)
    .join(" ");
}

/** Similitud de palabras (coeficiente de Dice sobre las palabras del nombre normalizado), de 0 a 1. */
export function similitudDeNombres(a: string, b: string): number {
  const palabrasA = new Set(normalizarNombre(a).split(" ").filter(Boolean));
  const palabrasB = new Set(normalizarNombre(b).split(" ").filter(Boolean));
  if (palabrasA.size === 0 || palabrasB.size === 0) {
    return 0;
  }
  const comunes = [...palabrasA].filter((palabra) => palabrasB.has(palabra)).length;
  return (2 * comunes) / (palabrasA.size + palabrasB.size);
}

/** Puntaje de un registro contra un cliente, con sus motivos. */
export interface PuntajeDeCoincidencia {
  puntaje: number;
  motivos: string[];
  /** Mismo RFC no genérico: vincula sin pasar por revisión. */
  mismoRfc: boolean;
}

const SIN_COINCIDENCIA: PuntajeDeCoincidencia = {
  puntaje: 0,
  motivos: [],
  mismoRfc: false,
};

export function puntajeDeCoincidencia(
  registro: Pick<RegistroDeFuente, "nombre" | "rfc" | "telefono">,
  cliente: Pick<Cliente, "nombre" | "rfc" | "telefono">,
): PuntajeDeCoincidencia {
  const rfcRegistro = rfcIdentificador(registro.rfc);
  const rfcCliente = rfcIdentificador(cliente.rfc);
  if (rfcRegistro !== undefined && rfcCliente !== undefined) {
    return rfcRegistro === rfcCliente
      ? { puntaje: PUNTAJE_RFC, motivos: ["RFC igual"], mismoRfc: true }
      : SIN_COINCIDENCIA;
  }
  const motivos: string[] = [];
  let puntaje = 0;
  const telefono = telefonoComparable(registro.telefono);
  if (telefono !== undefined && telefono === telefonoComparable(cliente.telefono)) {
    puntaje += PUNTOS_TELEFONO;
    motivos.push("Teléfono igual");
  }
  const similitud = similitudDeNombres(registro.nombre, cliente.nombre);
  if (similitud >= SIMILITUD_MUY_PARECIDO) {
    puntaje += PUNTOS_NOMBRE_MUY_PARECIDO;
    motivos.push("Nombre muy parecido");
  } else if (similitud >= SIMILITUD_PARECIDO) {
    puntaje += PUNTOS_NOMBRE_PARECIDO;
    motivos.push("Nombre parecido");
  }
  return { puntaje: Math.min(PUNTAJE_MAXIMO_SIN_RFC, puntaje), motivos, mismoRfc: false };
}

/** Clientes candidatos de un registro (50 puntos o más), de mayor a menor puntaje. */
export function coincidenciasDe(
  registro: Pick<RegistroDeFuente, "nombre" | "rfc" | "telefono">,
  clientes: readonly Cliente[],
): CandidatoDeCruce[] {
  return clientes
    .flatMap((cliente) => {
      const { puntaje, motivos } = puntajeDeCoincidencia(registro, cliente);
      return puntaje >= UMBRAL_DE_REVISION
        ? [{ clienteId: cliente.id, puntaje, motivos }]
        : [];
    })
    .sort((a, b) => b.puntaje - a.puntaje || a.clienteId.localeCompare(b.clienteId));
}

/** Dónde está un registro: vinculado, por revisar, sin coincidencia o descartado. */
export function situacionDeRegistro(
  registro: RegistroDeFuente,
  clientes: readonly Cliente[],
): SituacionDeRegistro {
  if (registro.decision?.tipo === "DISTINTO") {
    return { tipo: "DISTINTO" };
  }
  if (registro.decision?.tipo === "UNIDO" && registro.decision.clienteId) {
    return { tipo: "VINCULADO", clienteId: registro.decision.clienteId, por: "DECISION" };
  }
  const porRfc = clientes.find(
    (cliente) => puntajeDeCoincidencia(registro, cliente).mismoRfc,
  );
  if (porRfc) {
    return { tipo: "VINCULADO", clienteId: porRfc.id, por: "RFC" };
  }
  const candidatos = coincidenciasDe(registro, clientes);
  return candidatos.length > 0
    ? { tipo: "POR_REVISAR", candidatos }
    : { tipo: "SIN_COINCIDENCIA" };
}

/** La cola de revisión: los registros por revisar, con los cruces fuertes primero. */
export function coincidenciasPendientes(
  registros: readonly RegistroDeFuente[],
  clientes: readonly Cliente[],
): CruceDeIdentidad[] {
  return registros
    .flatMap((registro): CruceDeIdentidad[] => {
      const situacion = situacionDeRegistro(registro, clientes);
      if (situacion.tipo !== "POR_REVISAR") {
        return [];
      }
      const puntaje = situacion.candidatos[0].puntaje;
      return [
        {
          registro,
          candidatos: situacion.candidatos,
          puntaje,
          fuerte: puntaje >= UMBRAL_DE_CRUCE_FUERTE,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.puntaje - a.puntaje || a.registro.nombre.localeCompare(b.registro.nombre),
    );
}

/** Ids de los clientes que aparecen como candidatos en algún cruce por revisar. */
export function clientesConCruces(cruces: readonly CruceDeIdentidad[]): Set<string> {
  return new Set(cruces.flatMap((cruce) => cruce.candidatos.map((c) => c.clienteId)));
}
