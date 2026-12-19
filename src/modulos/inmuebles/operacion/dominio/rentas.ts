import { calcularIva, type CuentaPorCobrar } from "@/modulos/finanzas";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { diasEntre, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoRenta, Local } from "../../dominio/tipos";

/*
 * Emisión de rentas por aniversario y recargos (decisiones 1 a 6 del sub-plan
 * 12). Funciones puras: `hoy` siempre llega por parámetro y nada lee
 * repositorios. La regla del aniversario con tope 28 y la de recargos vienen de
 * la lógica de finco; emitir en el aniversario con 5 días para pagar es diseño
 * propio, por validar con Allan.
 */

/** Valor de `CuentaPorCobrar.origen` de toda renta y de todo recargo. */
export const TIPO_ORIGEN_RENTA = "RENTA" as const;

/** Días entre la emisión de una renta y su vencimiento. */
export const DIAS_PARA_PAGAR = 5;

/** El aniversario de un contrato que empezó del 29 al 31 se factura el 28. */
export const DIA_MAXIMO_DE_FACTURACION = 28;

/** Días hacia atrás que cada corrida revisa para emitir aniversarios sin cuenta. */
export const DIAS_DE_PUESTA_AL_CORRIENTE = 12;

/** Horizonte de la tira de próximas facturas por aniversario. */
export const DIAS_DE_PROXIMAS = 7;

/** 2% de la renta tras 5 días de gracia desde el vencimiento, y otro cada 30 días. */
export const REGLA_DE_RECARGO = {
  porcentaje: 0.02,
  diasDeGracia: 5,
  diasEntreRecargos: 30,
} as const;

/** Lo que necesita un contrato para facturarse: lo cumplen el de un local y el de una oficina. */
export interface ContratoFacturable {
  id: string;
  sucursalId: string;
  clienteId: string;
  inicio: FechaISO;
  fin: FechaISO;
  rentaMensual: number;
  mesesGracia: number;
}

export interface RentaPorEmitir {
  contratoId: string;
  sucursalId: string;
  clienteId: string;
  /** "AAAA-MM". */
  mes: string;
  fechaEmision: FechaISO;
  fechaVencimiento: FechaISO;
  subtotal: number;
  /** "<contratoId>:<AAAA-MM>". */
  origenId: string;
}

export interface RecargoPorCargar {
  rentaId: string;
  clienteId: string;
  sucursalId: string;
  k: number;
  fechaEmision: FechaISO;
  subtotal: number;
  /** "<origenId de la renta>:recargo-<k>". */
  origenId: string;
}

export interface ProximaRenta {
  contratoId: string;
  clienteId: string;
  fecha: FechaISO;
  subtotal: number;
}

const SEPARADOR = ":";
const MARCA_RECARGO = `${SEPARADOR}recargo-`;

/** Llave de la renta de un contrato en un mes. */
export function idDeRenta(contratoId: string, mes: string): string {
  return `${contratoId}${SEPARADOR}${mes}`;
}

/** Llave del k-ésimo recargo (desde 1) de una renta. */
export function idDeRecargo(origenIdDeRenta: string, k: number): string {
  return `${origenIdDeRenta}${MARCA_RECARGO}${k}`;
}

export function esCuentaDeRenta(cuenta: Pick<CuentaPorCobrar, "origen">): boolean {
  return cuenta.origen === TIPO_ORIGEN_RENTA;
}

export function esRecargo(cuenta: Pick<CuentaPorCobrar, "origenId">): boolean {
  return cuenta.origenId?.includes(MARCA_RECARGO) ?? false;
}

/** El contrato de una cuenta de renta o de recargo: inverso de `idDeRenta` e `idDeRecargo`. */
export function contratoIdDeCuenta(origenId: string): string {
  return origenId.split(SEPARADOR)[0];
}

/** Número (desde 1) de un recargo: inverso de `idDeRecargo`. */
export function numeroDeRecargo(origenId: string): number {
  const marca = origenId.indexOf(MARCA_RECARGO);
  if (marca === -1) {
    throw new Error(`La llave ${origenId} no es de un recargo.`);
  }
  return Number(origenId.slice(marca + MARCA_RECARGO.length));
}

/** La llave de la renta a la que pertenece un recargo; la misma llave si es una renta. */
export function origenIdDeRenta(origenId: string): string {
  const marca = origenId.indexOf(MARCA_RECARGO);
  return marca === -1 ? origenId : origenId.slice(0, marca);
}

/**
 * Lo que se cobra junto con una cuenta de renta (decisión 9): la renta y sus
 * recargos con saldo; sobre un recargo, solo ese recargo.
 */
export function cuentasQueSeCobranCon(
  cuenta: CuentaPorCobrar,
  cuentas: readonly CuentaPorCobrar[],
): CuentaPorCobrar[] {
  const llave = cuenta.origenId;
  if (llave === undefined || esRecargo(cuenta)) return [cuenta];
  return [
    cuenta,
    ...cuentas.filter(
      (otra) =>
        otra.origenId !== undefined &&
        esCuentaDeRenta(otra) &&
        esRecargo(otra) &&
        origenIdDeRenta(otra.origenId) === llave &&
        !otra.cancelada &&
        otra.saldo > 0,
    ),
  ];
}

/**
 * Las rentas y recargos de locales de plaza: las cuentas `RENTA` cuyo contrato
 * está entre los contratos de renta recibidos. Deja fuera las mensualidades de
 * oficina del 12b, que son `RENTA` de un contrato de otra colección.
 */
export function cuentasDeRentaDeLocales(
  cuentas: readonly CuentaPorCobrar[],
  contratos: readonly Pick<ContratoRenta, "id">[],
): CuentaPorCobrar[] {
  const ids = new Set(contratos.map((contrato) => contrato.id));
  return cuentas.filter(
    (cuenta) =>
      esCuentaDeRenta(cuenta) &&
      cuenta.origenId !== undefined &&
      ids.has(contratoIdDeCuenta(cuenta.origenId)),
  );
}

/** Día del mes en que se factura: el del inicio, con tope 28. */
export function diaDeAniversario(inicio: FechaISO): number {
  return Math.min(Number(inicio.slice(8, 10)), DIA_MAXIMO_DE_FACTURACION);
}

/** Día de atraso (desde el vencimiento) en que cae el k-ésimo recargo. */
function diaDeRecargo(k: number): number {
  return REGLA_DE_RECARGO.diasDeGracia + 1 + REGLA_DE_RECARGO.diasEntreRecargos * (k - 1);
}

/**
 * Aniversarios facturables del contrato entre `desde` y `hasta` (ambos
 * incluidos): desde que acaba la gracia y nunca después del fin.
 */
function aniversariosEntre(
  contrato: ContratoFacturable,
  desde: FechaISO,
  hasta: FechaISO,
): { mes: string; fecha: FechaISO }[] {
  const dia = String(diaDeAniversario(contrato.inicio)).padStart(2, "0");
  const primeraFacturable = sumarMeses(contrato.inicio, contrato.mesesGracia);
  const resultado: { mes: string; fecha: FechaISO }[] = [];
  for (
    let mes = mesDe(desde);
    mes <= mesDe(hasta);
    mes = mesDe(sumarMeses(`${mes}-01`, 1))
  ) {
    const fecha = `${mes}-${dia}`;
    if (fecha < desde || fecha > hasta) continue;
    if (fecha < primeraFacturable || fecha > contrato.fin) continue;
    resultado.push({ mes, fecha });
  }
  return resultado;
}

/**
 * Rentas que faltan por emitir a `hoy`: el aniversario de cada contrato dentro
 * de los últimos `DIAS_DE_PUESTA_AL_CORRIENTE` días, sin repetir un `origenId`
 * que ya tenga cuenta. Quien llama pasa solo contratos vigentes.
 */
export function rentasPorEmitir(
  contratos: readonly ContratoFacturable[],
  existentes: readonly Pick<CuentaPorCobrar, "origenId">[],
  hoy: FechaISO,
): RentaPorEmitir[] {
  const yaEmitidas = new Set(existentes.map((cuenta) => cuenta.origenId));
  const desde = sumarDias(hoy, -DIAS_DE_PUESTA_AL_CORRIENTE);
  const rentas: RentaPorEmitir[] = [];
  for (const contrato of contratos) {
    for (const { mes, fecha } of aniversariosEntre(contrato, desde, hoy)) {
      const origenId = idDeRenta(contrato.id, mes);
      if (yaEmitidas.has(origenId)) continue;
      rentas.push({
        contratoId: contrato.id,
        sucursalId: contrato.sucursalId,
        clienteId: contrato.clienteId,
        mes,
        fechaEmision: fecha,
        fechaVencimiento: sumarDias(fecha, DIAS_PARA_PAGAR),
        subtotal: redondearCentavos(contrato.rentaMensual),
        origenId,
      });
    }
  }
  return rentas.sort(
    (a, b) =>
      a.fechaEmision.localeCompare(b.fechaEmision) ||
      a.origenId.localeCompare(b.origenId),
  );
}

/**
 * Recargos que ya debieron cargarse a `hoy` y no existen: solo sobre rentas (no
 * recargos) vigentes con saldo y vencidas más allá de la gracia; la base es
 * siempre el subtotal de la renta.
 */
export function recargosPorCargar(
  rentas: readonly CuentaPorCobrar[],
  existentes: readonly Pick<CuentaPorCobrar, "origenId">[],
  hoy: FechaISO,
): RecargoPorCargar[] {
  const yaCargados = new Set(existentes.map((cuenta) => cuenta.origenId));
  const recargos: RecargoPorCargar[] = [];
  for (const renta of rentas) {
    const { origenId, fechaVencimiento } = renta;
    if (origenId === undefined || fechaVencimiento === undefined) continue;
    if (
      !esCuentaDeRenta(renta) ||
      esRecargo(renta) ||
      renta.cancelada ||
      renta.saldo <= 0
    ) {
      continue;
    }
    const atraso = diasEntre(fechaVencimiento, hoy);
    for (let k = 1; diaDeRecargo(k) <= atraso; k++) {
      const id = idDeRecargo(origenId, k);
      if (yaCargados.has(id)) continue;
      recargos.push({
        rentaId: renta.id,
        clienteId: renta.clienteId,
        sucursalId: renta.sucursalId,
        k,
        fechaEmision: sumarDias(fechaVencimiento, diaDeRecargo(k)),
        subtotal: redondearCentavos(renta.subtotal * REGLA_DE_RECARGO.porcentaje),
        origenId: id,
      });
    }
  }
  return recargos;
}

/** Aniversarios de los próximos `dias` días (sin hoy) que aún no tienen cuenta. */
export function proximasPorAniversario(
  contratos: readonly ContratoFacturable[],
  existentes: readonly Pick<CuentaPorCobrar, "origenId">[],
  hoy: FechaISO,
  dias: number = DIAS_DE_PROXIMAS,
): ProximaRenta[] {
  const yaEmitidas = new Set(existentes.map((cuenta) => cuenta.origenId));
  const desde = sumarDias(hoy, 1);
  const hasta = sumarDias(hoy, dias);
  const proximas: ProximaRenta[] = [];
  for (const contrato of contratos) {
    for (const { mes, fecha } of aniversariosEntre(contrato, desde, hasta)) {
      if (yaEmitidas.has(idDeRenta(contrato.id, mes))) continue;
      proximas.push({
        contratoId: contrato.id,
        clienteId: contrato.clienteId,
        fecha,
        subtotal: redondearCentavos(contrato.rentaMensual),
      });
    }
  }
  return proximas.sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.contratoId.localeCompare(b.contratoId),
  );
}

/**
 * Las plazas de los locales de los contratos recibidos. Quien llama pasa los de
 * `contratosQueEmiten`, así la pantalla dice de cuántas plazas son los
 * contratos que facturan (decisión 5).
 */
export function plazasQueFacturan(
  contratos: readonly Pick<ContratoRenta, "localId">[],
  locales: readonly Pick<Local, "id" | "plazaId">[],
): ReadonlySet<string> {
  const plazaDeLocal = new Map(locales.map((local) => [local.id, local.plazaId]));
  const plazas = new Set<string>();
  for (const { localId } of contratos) {
    const plazaId = plazaDeLocal.get(localId);
    if (plazaId !== undefined) plazas.add(plazaId);
  }
  return plazas;
}

/** Una cuenta por cobrar de renta o de recargo, antes de tener folio y descripción. */
function cuentaProvisional(datos: {
  sucursalId: string;
  clienteId: string;
  fechaEmision: FechaISO;
  fechaVencimiento: FechaISO;
  subtotal: number;
  origenId: string;
}): CuentaPorCobrar {
  const { sucursalId, clienteId, fechaEmision, fechaVencimiento, subtotal, origenId } =
    datos;
  const iva = calcularIva(subtotal, "PORCENTAJE", TASA_IVA);
  const total = redondearCentavos(subtotal + iva);
  const momento = `${fechaEmision}T00:00:00`;
  return {
    id: origenId,
    sucursalId,
    creadoEn: momento,
    actualizadoEn: momento,
    clienteId,
    folio: origenId,
    descripcion: origenId,
    fechaEmision,
    fechaVencimiento,
    subtotal,
    iva,
    total,
    pagado: 0,
    saldo: total,
    moneda: "MXN",
    cancelada: false,
    origen: TIPO_ORIGEN_RENTA,
    origenId,
  };
}

/**
 * Lo que una corrida de la emisión crea a `hoy`, ya como cuentas por cobrar:
 * primero las rentas de `rentasPorEmitir` y luego los recargos de
 * `recargosPorCargar`, con IVA al 16%, saldo igual al total y origen `RENTA`.
 * Los recargos caen solo sobre rentas, existentes o nuevas, de los contratos
 * recibidos: la emisión de unos contratos nunca carga recargos a otros. `id`,
 * `folio` y `descripcion` son provisionales (el `origenId`); quien crea las
 * cuentas pone los reales. La usan el servicio de emisión y la prueba de
 * cartera sana, que así miden la misma regla.
 */
export function primeraCorrida(
  contratos: readonly ContratoFacturable[],
  existentes: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): CuentaPorCobrar[] {
  const rentas = rentasPorEmitir(contratos, existentes, hoy).map(cuentaProvisional);
  const recibidos = new Set(contratos.map((contrato) => contrato.id));
  const conocidas = [...existentes, ...rentas];
  const rentasDeLosRecibidos = conocidas.filter(
    (cuenta) =>
      esCuentaDeRenta(cuenta) &&
      cuenta.origenId !== undefined &&
      recibidos.has(contratoIdDeCuenta(cuenta.origenId)),
  );
  const recargos = recargosPorCargar(rentasDeLosRecibidos, conocidas, hoy).map(
    (recargo) =>
      cuentaProvisional({ ...recargo, fechaVencimiento: recargo.fechaEmision }),
  );
  return [...rentas, ...recargos];
}
