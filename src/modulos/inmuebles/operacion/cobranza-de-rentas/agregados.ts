import type { LoteDeSincronizacion } from "@/modulos/administracion";
import {
  estatusDeOperaciones,
  resumenDeEstatus,
  type OperacionContable,
  type Poliza,
} from "@/modulos/contabilidad";
import {
  deudores,
  textoDeResumenCobranza,
  type CuentaPorCobrar,
  type EnvioDeCobranza,
  type EstadoEnvio,
  type MovimientoBancario,
  type Pago,
  type ResultadoCobranza,
  type Seguimiento,
  type TarjetaDeCartera,
} from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import { mesDe } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoRenta, Local, Plaza } from "../../dominio/tipos";
import { contratosQueEmiten } from "../datos/contratos-que-facturan";
import {
  contratoIdDeCuenta,
  diaDeAniversario,
  esRecargo,
  plazasQueFacturan,
  proximasPorAniversario,
} from "../dominio/rentas";

/*
 * Lo que muestra la pantalla de cobranza de rentas (paso 12 del sub-plan 12):
 * funciones puras sobre las listas ya cargadas. La cartera, la antigüedad y la
 * etapa de gestión las calcula Finanzas; aquí solo se filtra y se cruza con los
 * contratos, los locales y las plazas.
 */

export type PestanaRentas = "TODAS" | "POR_VENCER" | "CON_ATRASO" | "PAGADAS";

export const PESTANAS_RENTAS: readonly { valor: PestanaRentas; etiqueta: string }[] = [
  { valor: "TODAS", etiqueta: "Todas" },
  { valor: "POR_VENCER", etiqueta: "Por vencer" },
  { valor: "CON_ATRASO", etiqueta: "Con atraso" },
  { valor: "PAGADAS", etiqueta: "Pagadas" },
];

/** Meta de cobrado al día de las rentas del mes. */
export const META_COBRADO_AL_DIA = 0.95;

/** Días de atraso desde los que un locatario se marca aparte. */
export const DIAS_DE_ATRASO_GRAVE = 60;

export interface FilaDeRenta {
  tarjeta: TarjetaDeCartera;
  contrato: ContratoRenta;
  /** «Plaza · Local A-04». */
  inmueble: string;
  /** Día del mes en que se factura. */
  aniversario: number;
  ultimoSeguimiento?: Seguimiento;
}

/** «Plaza · Local A-04» de un local, o su id si su plaza no está en la lista. */
function inmuebleDe(
  localId: string,
  locales: ReadonlyMap<string, Local>,
  plazas: ReadonlyMap<string, Plaza>,
): string {
  const local = locales.get(localId);
  if (!local) return localId;
  return `${plazas.get(local.plazaId)?.nombre ?? local.plazaId} · Local ${local.codigo}`;
}

/**
 * Las filas de la tabla: cada tarjeta de cartera de una renta de local con su
 * contrato, el inmueble, el aniversario y el último seguimiento. Una tarjeta
 * cuyo contrato no está en la lista no sale (es una mensualidad de oficina).
 */
export function filasDeRentas(
  tarjetas: readonly TarjetaDeCartera[],
  contratos: readonly ContratoRenta[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  seguimientos: readonly Seguimiento[],
): FilaDeRenta[] {
  const contratoPorId = new Map(contratos.map((contrato) => [contrato.id, contrato]));
  const localPorId = new Map(locales.map((local) => [local.id, local]));
  const plazaPorId = new Map(plazas.map((plaza) => [plaza.id, plaza]));
  const ultimoPorCuenta = new Map<string, Seguimiento>();
  for (const seguimiento of seguimientos) {
    const previo = ultimoPorCuenta.get(seguimiento.cuentaId);
    if (!previo || seguimiento.creadoEn > previo.creadoEn) {
      ultimoPorCuenta.set(seguimiento.cuentaId, seguimiento);
    }
  }
  return tarjetas.flatMap((tarjeta) => {
    const { origenId } = tarjeta.cuenta;
    const contrato =
      origenId === undefined
        ? undefined
        : contratoPorId.get(contratoIdDeCuenta(origenId));
    if (contrato === undefined) return [];
    const ultimoSeguimiento = ultimoPorCuenta.get(tarjeta.cuenta.id);
    return [
      {
        tarjeta,
        contrato,
        inmueble: inmuebleDe(contrato.localId, localPorId, plazaPorId),
        aniversario: diaDeAniversario(contrato.inicio),
        ...(ultimoSeguimiento ? { ultimoSeguimiento } : {}),
      },
    ];
  });
}

function enPestana(fila: FilaDeRenta, pestana: PestanaRentas): boolean {
  const { cuenta, diasVencida, etapa } = fila.tarjeta;
  switch (pestana) {
    case "TODAS":
      return true;
    case "POR_VENCER":
      return cuenta.saldo > 0 && diasVencida === 0;
    case "CON_ATRASO":
      return cuenta.saldo > 0 && diasVencida > 0;
    case "PAGADAS":
      return etapa === "PAGADA";
  }
}

export function filtrarPorPestana(
  filas: readonly FilaDeRenta[],
  pestana: PestanaRentas,
): FilaDeRenta[] {
  return filas.filter((fila) => enPestana(fila, pestana));
}

export function conteoPorPestana(
  filas: readonly FilaDeRenta[],
): Record<PestanaRentas, number> {
  return {
    TODAS: filas.length,
    POR_VENCER: filtrarPorPestana(filas, "POR_VENCER").length,
    CON_ATRASO: filtrarPorPestana(filas, "CON_ATRASO").length,
    PAGADAS: filtrarPorPestana(filas, "PAGADAS").length,
  };
}

const vigentesEnPesos = (cuentas: readonly CuentaPorCobrar[]) =>
  cuentas.filter((cuenta) => !cuenta.cancelada && cuenta.moneda === "MXN");

/** Total de las rentas y recargos emitidos en el mes de `hoy`. */
export function facturadoDelMes(
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): number {
  return sumar(
    vigentesEnPesos(cuentas)
      .filter((cuenta) => mesDe(cuenta.fechaEmision) === mesDe(hoy))
      .map((cuenta) => cuenta.total),
  );
}

/**
 * Cobrado al día: lo pagado sobre el total de las rentas (sin recargos)
 * emitidas en el mes de `hoy` que ya vencieron o vencen hoy. `null` sin
 * ninguna: la pantalla dice «Sin dato».
 */
export function cobradoAlDia(
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): number | null {
  const exigibles = vigentesEnPesos(cuentas).filter(
    (cuenta) =>
      !esRecargo(cuenta) &&
      mesDe(cuenta.fechaEmision) === mesDe(hoy) &&
      cuenta.fechaVencimiento !== undefined &&
      cuenta.fechaVencimiento <= hoy,
  );
  const total = sumar(exigibles.map((cuenta) => cuenta.total));
  return total === 0 ? null : sumar(exigibles.map((cuenta) => cuenta.pagado)) / total;
}

/** Locatarios con alguna renta vencida, y cuántos con más de 60 días de atraso. */
export function locatariosConAtraso(
  cuentas: readonly CuentaPorCobrar[],
  hoy: FechaISO,
): { total: number; graves: number } {
  const conAtraso = deudores(cuentas, hoy);
  return {
    total: conAtraso.length,
    graves: conAtraso.filter((deudor) => deudor.diasDeAtraso > DIAS_DE_ATRASO_GRAVE)
      .length,
  };
}

/** Recordatorios de la cobranza automática de hoy sobre estas cuentas, por estado. */
export function enviosDeHoy(
  envios: readonly EnvioDeCobranza[],
  cuentas: readonly Pick<CuentaPorCobrar, "id">[],
  hoy: FechaISO,
): Record<EstadoEnvio, number> {
  const ids = new Set(cuentas.map((cuenta) => cuenta.id));
  const conteo: Record<EstadoEnvio, number> = { ENVIADO: 0, FALLIDO: 0 };
  for (const envio of envios) {
    if (envio.fecha === hoy && ids.has(envio.cuentaId)) conteo[envio.estado] += 1;
  }
  return conteo;
}

/** Recordatorios de la cobranza automática que salieron hoy sobre estas cuentas. */
export function avisosDeHoy(
  envios: readonly EnvioDeCobranza[],
  cuentas: readonly Pick<CuentaPorCobrar, "id">[],
  hoy: FechaISO,
): number {
  return enviosDeHoy(envios, cuentas, hoy).ENVIADO;
}

/**
 * Cuántos avisos de rentas mandaría ahora «Enviar avisos»: de los envíos que
 * la cobranza automática tiene por hacer (`evaluarReglas` de Finanzas), los
 * que caen sobre estas rentas.
 */
export function avisosDeRentasPorEnviar(
  porHacer: readonly { cuenta: Pick<CuentaPorCobrar, "id"> }[],
  rentas: readonly Pick<CuentaPorCobrar, "id">[],
): number {
  const ids = new Set(rentas.map((cuenta) => cuenta.id));
  return porHacer.filter((envio) => ids.has(envio.cuenta.id)).length;
}

/** Lo que dejó «Enviar avisos»: los avisos de rentas y la corrida de toda la sucursal. */
export interface ResultadoDeAvisos {
  /** Avisos de rentas de locales que esta corrida envió. */
  deRentas: number;
  /** Avisos de rentas de locales que esta corrida intentó y no salieron. */
  fallidosDeRentas: number;
  /** Avisos de rentas que ya habían salido hoy antes de esta corrida. */
  yaEnviadosHoy: number;
  /** Avisos de rentas que ya habían fallado hoy antes de esta corrida. */
  yaFallidosHoy: number;
  /** La corrida de la cobranza automática en toda la sucursal. */
  cobranza: ResultadoCobranza;
}

/** «2 avisos de rentas enviados» o «2 avisos de rentas enviados, 1 fallido». */
function conteoDeAvisos(enviados: number, fallidos: number): string {
  const deEnviados = formatCantidad(
    enviados,
    "aviso de renta enviado",
    "avisos de rentas enviados",
  );
  return fallidos > 0
    ? `${deEnviados}, ${formatCantidad(fallidos, "fallido", "fallidos")}`
    : deEnviados;
}

/** La parte de rentas del aviso: lo que salió, lo que ya había salido hoy, o por qué nada. */
function textoDeRentas({
  deRentas,
  fallidosDeRentas,
  yaEnviadosHoy,
  yaFallidosHoy,
}: ResultadoDeAvisos): string {
  if (deRentas > 0 || fallidosDeRentas > 0) {
    const motivo =
      fallidosDeRentas > 0
        ? " (el motivo de cada fallido queda en el historial de la cobranza automática)"
        : "";
    return `${conteoDeAvisos(deRentas, fallidosDeRentas)}${motivo}.`;
  }
  if (yaEnviadosHoy > 0 || yaFallidosHoy > 0) {
    return `Ningún aviso de renta nuevo: los de hoy ya se mandaron (${conteoDeAvisos(yaEnviadosHoy, yaFallidosHoy)}) y la cobranza automática no repite un aviso el mismo día.`;
  }
  return "Ningún aviso de renta: ninguna renta está hoy en etapa de aviso, o su locatario ya recibió el de una cuenta más atrasada.";
}

/**
 * El aviso que deja «Enviar avisos». La cobranza automática manda a lo más un
 * recordatorio por locatario al día, el de la cuenta más atrasada, solo a las
 * cuentas que están en la etapa de alguna regla activa, y no lo repite el
 * mismo día aunque haya fallado: con cero avisos de rentas, el texto dice por
 * qué. Cierra con el resumen de la corrida en toda la sucursal.
 */
export function textoDeAvisos(resultado: ResultadoDeAvisos): string {
  return `${textoDeRentas(resultado)} En toda la sucursal: ${textoDeResumenCobranza(resultado.cobranza)}.`;
}

/**
 * Cuántos contratos facturan y de cuántas plazas: el mismo filtro que la
 * emisión (`contratosQueEmiten`), así un contrato listado que ya terminó no
 * cuenta.
 */
export function contratosYPlazasQueFacturan(
  contratos: readonly ContratoRenta[],
  locales: readonly Pick<Local, "id" | "plazaId">[],
  hoy: FechaISO,
): { contratos: number; plazas: number } {
  const emiten = contratosQueEmiten(contratos, hoy);
  return { contratos: emiten.length, plazas: plazasQueFacturan(emiten, locales).size };
}

export interface ProximaFila {
  contratoId: string;
  clienteId: string;
  fecha: FechaISO;
  subtotal: number;
  inmueble: string;
}

/** Los aniversarios de los próximos 7 días de los contratos que facturan, con su inmueble. */
export function proximasFacturas(
  contratos: readonly ContratoRenta[],
  cuentas: readonly CuentaPorCobrar[],
  locales: readonly Local[],
  plazas: readonly Plaza[],
  hoy: FechaISO,
): ProximaFila[] {
  const localPorId = new Map(locales.map((local) => [local.id, local]));
  const plazaPorId = new Map(plazas.map((plaza) => [plaza.id, plaza]));
  return contratosQueEmiten(contratos, hoy)
    .flatMap((contrato) =>
      proximasPorAniversario([contrato], cuentas, hoy).map((proxima) => ({
        ...proxima,
        inmueble: inmuebleDe(contrato.localId, localPorId, plazaPorId),
      })),
    )
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) || a.contratoId.localeCompare(b.contratoId),
    );
}

/* ------------------------------------------------- Sincronización contable */

/** Un conteo con su importe: «3 · $8,420». */
export interface ConteoConImporte {
  cuantas: number;
  importe: number;
}

/** Lo que muestra el panel de sincronización con el ERP contable (simulado). */
export interface ResumenDeSincronizacion {
  /** Rentas y recargos emitidos en el mes. */
  rentasFacturadas: ConteoConImporte;
  /** Cobros del mes aplicados a esas rentas. */
  pagosAplicados: ConteoConImporte;
  /** Operaciones de rentas del mes con su póliza aplicada. */
  polizasGeneradas: number;
  /** Operaciones sin póliza aplicada, o cobros sin conciliar con el banco. */
  diferenciasPorConciliar: ConteoConImporte;
  /** El último envío de pólizas al ERP contable. */
  ultimaSincronizacion?: LoteDeSincronizacion;
}

function conteoConImporte(operaciones: readonly OperacionContable[]): ConteoConImporte {
  return {
    cuantas: operaciones.length,
    importe: sumar(operaciones.map((operacion) => operacion.importe)),
  };
}

/** Una operación cuadra con la contabilidad: tiene su póliza aplicada y, si es cobro, está conciliada. */
function cuadra(operacion: OperacionContable): boolean {
  return (
    operacion.estatus === "GENERADA" &&
    (operacion.tipo !== "COBRO" || operacion.conciliado)
  );
}

/**
 * El resumen del panel de sincronización sobre las rentas de locales del mes
 * de `hoy`: las facturadas, los cobros aplicados, las pólizas generadas, las
 * diferencias por conciliar (con el estatus por operación de Contabilidad) y
 * el último envío de pólizas. Con listas vacías todo sale en cero.
 */
export function resumenDeSincronizacion(entrada: {
  rentas: readonly CuentaPorCobrar[];
  pagos: readonly Pago[];
  movimientos: readonly MovimientoBancario[];
  polizas: readonly Poliza[];
  lotes: readonly LoteDeSincronizacion[];
  hoy: FechaISO;
}): ResumenDeSincronizacion {
  const operaciones = estatusDeOperaciones(
    entrada.rentas,
    [],
    entrada.pagos,
    entrada.movimientos,
    entrada.polizas,
    mesDe(entrada.hoy),
  );
  const ultimaSincronizacion = entrada.lotes
    .filter((lote) => lote.entidad === "POLIZAS")
    .toSorted((a, b) => a.creadoEn.localeCompare(b.creadoEn))
    .at(-1);
  return {
    rentasFacturadas: conteoConImporte(
      operaciones.filter((operacion) => operacion.tipo === "VENTA"),
    ),
    pagosAplicados: conteoConImporte(
      operaciones.filter((operacion) => operacion.tipo === "COBRO"),
    ),
    polizasGeneradas: resumenDeEstatus(operaciones).generadas,
    diferenciasPorConciliar: conteoConImporte(
      operaciones.filter((operacion) => !cuadra(operacion)),
    ),
    ...(ultimaSincronizacion ? { ultimaSincronizacion } : {}),
  };
}
