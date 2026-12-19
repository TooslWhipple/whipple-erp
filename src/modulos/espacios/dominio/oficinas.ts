import type { TonoChip } from "@/components/shared";
import { HORAS_APARTADO, type ContratoFacturable } from "@/modulos/inmuebles";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  EstadoDeOficina,
  LugarDeSede,
  PisoDeSede,
  TarifaDeEspacio,
  TipoDeEspacio,
} from "./tipos";

/*
 * Reglas de las oficinas (decisiones 2 a 7 del sub-plan 12b): estado derivado,
 * resumen del piso, requisitos para publicar y el puente con la emisión de
 * rentas del sub-plan 12. Funciones puras: `hoy` y `ahora` llegan por
 * parámetro. Diseño propio, por validar con Allan.
 */

/** Horas que dura el apartado de una oficina: las mismas que el de un local. */
export const HORAS_DE_APARTADO = HORAS_APARTADO;

/** Servicios incluidos que el alta ofrece como chips; se pueden agregar otros a mano. */
export const SERVICIOS_COMUNES: readonly string[] = [
  "Internet",
  "Mobiliario",
  "Limpieza",
  "Recepción",
  "Domicilio fiscal",
];

/** Plazo de un contrato de oficina, en meses (decisión 7). */
export const PLAZO_MINIMO_MESES = 6;
export const PLAZO_MAXIMO_MESES = 36;

/** Depósito en garantía de un contrato de oficina, en meses de renta. */
export const DEPOSITO_MAXIMO_MESES = 6;

export const MENSAJE_PLAZO = `El plazo va de ${PLAZO_MINIMO_MESES} a ${PLAZO_MAXIMO_MESES} meses.`;
export const MENSAJE_DEPOSITO = `El depósito va de 0 a ${DEPOSITO_MAXIMO_MESES} meses.`;

/** Prefijo del folio de los contratos de oficina: COF-AAAA-NNNN. */
const PREFIJO_FOLIO_CONTRATO_DE_OFICINA = "COF";

export const TIPOS_DE_ESPACIO: readonly TipoDeEspacio[] = [
  "OFICINA_PRIVADA",
  "OFICINA_COMPARTIDA",
  "SALA_DE_JUNTAS",
];

export const ETIQUETA_TIPO_DE_ESPACIO: Record<TipoDeEspacio, string> = {
  OFICINA_PRIVADA: "Oficina privada",
  OFICINA_COMPARTIDA: "Oficina compartida",
  SALA_DE_JUNTAS: "Sala de juntas",
};

export const ESTADOS_DE_OFICINA: readonly EstadoDeOficina[] = [
  "LIBRE",
  "APARTADA",
  "RENTADA",
];

export const ETIQUETA_ESTADO_DE_OFICINA: Record<EstadoDeOficina, string> = {
  LIBRE: "Libre",
  APARTADA: "Apartada",
  RENTADA: "Rentada",
};

export const TONO_ESTADO_DE_OFICINA: Record<EstadoDeOficina, TonoChip> = {
  LIBRE: "verde",
  APARTADA: "ambar",
  RENTADA: "neutro",
};

/** Una sala se reserva por horas; las oficinas se rentan por mes. */
export function esSala(tipo: TipoDeEspacio): boolean {
  return tipo === "SALA_DE_JUNTAS";
}

/** La unidad de la tarifa de un tipo de espacio. */
export function unidadDeTarifa(tipo: TipoDeEspacio): TarifaDeEspacio["unidad"] {
  return esSala(tipo) ? "HORA" : "MES";
}

/** "$18,500.00 al mes" o "$450.00 por hora": el monto de la tarifa con su unidad. */
export function textoDeTarifa(tarifa: Pick<TarifaDeEspacio, "monto" | "unidad">): string {
  return `${formatMoneda(tarifa.monto)} ${tarifa.unidad === "HORA" ? "por hora" : "al mes"}`;
}

/** La tarifa del tarifario para una sede y un tipo, si la hay. */
export function tarifaDe(
  tarifas: readonly TarifaDeEspacio[],
  sedeId: string,
  tipo: TipoDeEspacio,
): TarifaDeEspacio | undefined {
  return tarifas.find((tarifa) => tarifa.sedeId === sedeId && tarifa.tipo === tipo);
}

/**
 * Los contratos que ocupan su oficina: `VIGENTE` y sin pasar su fin, hayan
 * empezado o estén por empezar. Uno terminado no cuenta. Son también los que
 * emiten mensualidad.
 */
export function contratosVigentesDeOficina(
  contratos: readonly ContratoDeOficina[],
  hoy: FechaISO,
): ContratoDeOficina[] {
  return contratos.filter(
    (contrato) => contrato.estado === "VIGENTE" && contrato.fin >= hoy,
  );
}

/** El contrato vigente de una oficina, si lo tiene. */
export function contratoVigenteDeOficina(
  espacioId: string,
  contratos: readonly ContratoDeOficina[],
  hoy: FechaISO,
): ContratoDeOficina | undefined {
  return contratosVigentesDeOficina(contratos, hoy).find(
    (contrato) => contrato.espacioId === espacioId,
  );
}

/**
 * Los clientes con un contrato vigente en una oficina de la sede: los únicos
 * que reservan sus salas (decisión 14).
 */
export function clientesConOficinaEnSede(
  contratos: readonly ContratoDeOficina[],
  espacios: readonly Pick<Espacio, "id" | "sedeId">[],
  sedeId: string,
  hoy: FechaISO,
): Set<string> {
  const deLaSede = new Set(
    espacios.filter((espacio) => espacio.sedeId === sedeId).map((espacio) => espacio.id),
  );
  return new Set(
    contratosVigentesDeOficina(contratos, hoy)
      .filter((contrato) => deLaSede.has(contrato.espacioId))
      .map((contrato) => contrato.clienteId),
  );
}

/** Un apartado cuenta mientras no se libere ni venza. */
export function apartadoVigente(
  apartado: Pick<ApartadoDeOficina, "venceEl" | "liberadoEl">,
  ahora: MomentoISO,
): boolean {
  return (
    apartado.liberadoEl === undefined && Date.parse(apartado.venceEl) > Date.parse(ahora)
  );
}

/** El apartado que tiene la oficina en este momento, si lo hay. */
export function apartadoVigenteDe(
  espacioId: string,
  apartados: readonly ApartadoDeOficina[],
  ahora: MomentoISO,
): ApartadoDeOficina | undefined {
  return apartados.find(
    (apartado) => apartado.espacioId === espacioId && apartadoVigente(apartado, ahora),
  );
}

/**
 * Rentada con un contrato vigente (gana al apartado), apartada con un
 * apartado sin liberar ni vencer, y libre en otro caso (decisión 3).
 */
export function estadoDeOficina(
  espacioId: string,
  contratos: readonly ContratoDeOficina[],
  apartados: readonly ApartadoDeOficina[],
  hoy: FechaISO,
  ahora: MomentoISO,
): EstadoDeOficina {
  if (contratoVigenteDeOficina(espacioId, contratos, hoy)) return "RENTADA";
  if (apartadoVigenteDe(espacioId, apartados, ahora)) return "APARTADA";
  return "LIBRE";
}

export interface ResumenDelPiso {
  libres: number;
  apartadas: number;
  rentadas: number;
  salas: number;
}

/**
 * Cuenta lo que dibuja el plano: las oficinas recibidas por su estado y las
 * salas aparte. Quien llama pasa los mismos espacios que pinta.
 */
export function resumenDelPiso(
  espacios: readonly Espacio[],
  estados: ReadonlyMap<string, EstadoDeOficina>,
): ResumenDelPiso {
  const resumen: ResumenDelPiso = { libres: 0, apartadas: 0, rentadas: 0, salas: 0 };
  for (const espacio of espacios) {
    if (esSala(espacio.tipo)) {
      resumen.salas++;
      continue;
    }
    const estado = estados.get(espacio.id) ?? "LIBRE";
    if (estado === "RENTADA") resumen.rentadas++;
    else if (estado === "APARTADA") resumen.apartadas++;
    else resumen.libres++;
  }
  return resumen;
}

/** El aviso de que el tarifario de la sede no trae el tipo de espacio. */
export function motivoSinTarifa(tipo: TipoDeEspacio): string {
  return `La sede no tiene tarifa para ${ETIQUETA_TIPO_DE_ESPACIO[tipo].toLowerCase()}.`;
}

/**
 * Lo que falta para publicar un espacio, con motivos legibles: nombre,
 * capacidad y superficie positivas, la tarifa de su sede y su tipo, y al menos
 * una foto. Vacío si se puede publicar (decisión 6).
 */
export function problemasDePublicacion(
  espacio: Omit<Espacio, keyof EntidadDeSucursal>,
  tarifa: TarifaDeEspacio | undefined,
): string[] {
  const problemas: string[] = [];
  if (!espacio.nombre.trim()) problemas.push("Falta el nombre o número del espacio.");
  if (!(espacio.capacidad > 0)) problemas.push("La capacidad debe ser mayor que cero.");
  if (!(espacio.superficieM2 > 0)) {
    problemas.push("La superficie debe ser mayor que cero.");
  }
  if (!tarifa || tarifa.sedeId !== espacio.sedeId || tarifa.tipo !== espacio.tipo) {
    problemas.push(motivoSinTarifa(espacio.tipo));
  }
  if (espacio.fotos.length === 0) problemas.push("Sube al menos una foto.");
  return problemas;
}

/**
 * El contrato de oficina como contrato que factura (sub-plan 12): sin meses
 * de gracia, así la emisión de rentas aplica el mismo aniversario, vencimiento
 * y recargos que a los locales.
 */
export function comoFacturable(contrato: ContratoDeOficina): ContratoFacturable {
  return {
    id: contrato.id,
    sucursalId: contrato.sucursalId,
    clienteId: contrato.clienteId,
    inicio: contrato.inicio,
    fin: contrato.fin,
    rentaMensual: contrato.rentaMensual,
    mesesGracia: 0,
  };
}

/** El siguiente folio COF-AAAA-NNNN del año de `fecha`. */
export function siguienteFolioDeContrato(
  existentes: readonly string[],
  fecha: FechaISO,
): string {
  return siguienteFolio(PREFIJO_FOLIO_CONTRATO_DE_OFICINA, existentes, anioDe(fecha));
}

/**
 * Los lugares del piso sin espacio, en el orden del plano. `exceptoId` deja
 * libre el lugar del espacio que se está editando.
 */
export function lugaresLibres(
  piso: PisoDeSede,
  espacios: readonly Pick<Espacio, "id" | "pisoId" | "lugarId">[],
  exceptoId?: string,
): LugarDeSede[] {
  const ocupados = new Set(
    espacios
      .filter((espacio) => espacio.pisoId === piso.id && espacio.id !== exceptoId)
      .map((espacio) => espacio.lugarId),
  );
  return piso.lugares.filter((lugar) => !ocupados.has(lugar.id));
}

/** El primer lugar libre del piso, si queda alguno. */
export function siguienteLugarLibre(
  piso: PisoDeSede,
  espacios: readonly Pick<Espacio, "id" | "pisoId" | "lugarId">[],
): LugarDeSede | undefined {
  return lugaresLibres(piso, espacios)[0];
}
