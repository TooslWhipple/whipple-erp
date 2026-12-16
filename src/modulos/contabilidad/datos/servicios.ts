import { repoCategorias } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar, repoPagos } from "@/modulos/finanzas";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { redondearCentavos } from "@/nucleo/dinero";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMesAnio } from "@/nucleo/formato";
import { ErrorDeNegocio, type DatosNuevos, type FechaISO } from "@/nucleo/tipos";

import { esMesGenerable, polizasPorGenerar } from "../dominio/automaticas";
import {
  erroresDeCuenta,
  puedeDesactivarse,
  type CuentaPropuesta,
} from "../dominio/cuentas";
import {
  PREFIJO_FOLIO_POLIZA,
  erroresDeMovimientos,
  erroresDePoliza,
} from "../dominio/polizas";
import type {
  CuentaContable,
  Cumplimiento,
  MovimientoPoliza,
  Obligacion,
  Periodicidad,
  Poliza,
  TipoPoliza,
} from "../dominio/tipos";
import {
  repoCuentasContables,
  repoCumplimientos,
  repoObligaciones,
  repoPolizas,
} from "./repositorios";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

/** Lanza el primer error de la lista, si hay. */
function exigir(errores: readonly string[]): void {
  if (errores.length > 0) {
    throw new ErrorDeNegocio(errores[0]);
  }
}

/** Siguiente folio "I-|E-|D-AAAA-NNNN" entre las pólizas de la sucursal (decisión 3). */
export function folioDePoliza(
  tipo: TipoPoliza,
  fecha: FechaISO,
  sucursalId: string,
  polizas: readonly Poliza[],
): string {
  return siguienteFolio(
    PREFIJO_FOLIO_POLIZA[tipo],
    polizas
      .filter((poliza) => poliza.sucursalId === sucursalId)
      .map((poliza) => poliza.folio),
    Number(fecha.slice(0, 4)),
  );
}

async function polizaDeLaSucursal(id: string): Promise<Poliza> {
  const poliza = await repoPolizas.obtener(id);
  if (!poliza) {
    throw new ErrorDeNegocio("No se encontró la póliza. Puede que sea de otra sucursal.");
  }
  return poliza;
}

function limpiarMovimientos(
  movimientos: readonly MovimientoPoliza[],
): MovimientoPoliza[] {
  return movimientos.map((movimiento) => ({
    cuentaId: movimiento.cuentaId,
    cargo: redondearCentavos(movimiento.cargo),
    abono: redondearCentavos(movimiento.abono),
  }));
}

/* ----------------------------------------------------------- pólizas */

export interface EntradaPoliza {
  /** Sin id es una póliza nueva. */
  id?: string;
  tipo: TipoPoliza;
  fecha: FechaISO;
  concepto: string;
  movimientos: MovimientoPoliza[];
}

/**
 * Guarda una póliza manual. Como borrador exige movimientos con cuentas
 * válidas aunque no cuadre; con `aplicar` exige además que cuadre. Solo se
 * edita un borrador; si cambia el tipo o el año, toma un folio nuevo.
 */
export async function guardarPoliza(
  entrada: EntradaPoliza,
  opciones: { aplicar?: boolean } = {},
): Promise<Poliza> {
  const sucursalId = sucursalActiva();
  const concepto = entrada.concepto.trim();
  if (concepto === "") {
    throw new ErrorDeNegocio("Escribe el concepto de la póliza.");
  }
  const movimientos = limpiarMovimientos(entrada.movimientos);
  const cuentas = await repoCuentasContables.listar();
  exigir(
    opciones.aplicar
      ? erroresDePoliza({ movimientos }, cuentas)
      : erroresDeMovimientos({ movimientos }, cuentas),
  );
  const estado = opciones.aplicar ? "APLICADA" : "BORRADOR";
  const todas = await repoPolizas.listarTodas();

  if (entrada.id === undefined) {
    return repoPolizas.crear({
      sucursalId,
      folio: folioDePoliza(entrada.tipo, entrada.fecha, sucursalId, todas),
      tipo: entrada.tipo,
      fecha: entrada.fecha,
      concepto,
      estado,
      origen: "MANUAL",
      movimientos,
    });
  }

  const actual = await polizaDeLaSucursal(entrada.id);
  if (actual.estado !== "BORRADOR") {
    throw new ErrorDeNegocio(
      "Solo se edita una póliza en borrador. Cancélala y captura otra.",
    );
  }
  const mismaSerie =
    actual.tipo === entrada.tipo &&
    actual.fecha.slice(0, 4) === entrada.fecha.slice(0, 4);
  return repoPolizas.actualizar(actual.id, {
    folio: mismaSerie
      ? actual.folio
      : folioDePoliza(entrada.tipo, entrada.fecha, actual.sucursalId, todas),
    tipo: entrada.tipo,
    fecha: entrada.fecha,
    concepto,
    estado,
    movimientos,
  });
}

/** Aplica un borrador: exige que cuadre y que sus cuentas sigan siendo válidas. */
export async function aplicarPoliza(id: string): Promise<Poliza> {
  const poliza = await polizaDeLaSucursal(id);
  if (poliza.estado !== "BORRADOR") {
    throw new ErrorDeNegocio("Solo se aplica una póliza en borrador.");
  }
  exigir(erroresDePoliza(poliza, await repoCuentasContables.listar()));
  const aplicada = await repoPolizas.actualizar(id, { estado: "APLICADA" });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoPolizas.coleccion,
    etiqueta: "Pólizas",
    entidadId: id,
    descripcion: `Póliza ${poliza.folio} aplicada`,
  });
  return aplicada;
}

/** Cancela un borrador o una aplicada; una cancelada deja de contar. */
export async function cancelarPoliza(id: string): Promise<Poliza> {
  const poliza = await polizaDeLaSucursal(id);
  if (poliza.estado === "CANCELADA") {
    throw new ErrorDeNegocio("La póliza ya está cancelada.");
  }
  const cancelada = await repoPolizas.actualizar(id, { estado: "CANCELADA" });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoPolizas.coleccion,
    etiqueta: "Pólizas",
    entidadId: id,
    descripcion: `Póliza ${poliza.folio} cancelada`,
  });
  return cancelada;
}

/**
 * Genera las pólizas automáticas del mes ("AAAA-MM") para las operaciones de
 * finanzas de la sucursal activa (decisión 4). Para saber qué ya tiene póliza
 * y si el mes está sembrado lee las pólizas de todas las sucursales.
 */
export async function generarPolizasDelMes(
  mes: string,
): Promise<{ creadas: number; fueraPorMoneda: number }> {
  const sucursalId = sucursalActiva();
  const existentes = await repoPolizas.listarTodas();
  if (!esMesGenerable(mes, existentes, contextoDatos().hoy)) {
    throw new ErrorDeNegocio(
      `No se pueden generar pólizas de ${formatMesAnio(mes)}: el mes ya está sembrado o todavía no llega.`,
    );
  }
  const [cuentasPorCobrar, cuentasPorPagar, pagos, categorias, cuentas] =
    await Promise.all([
      repoCuentasPorCobrar.listar(),
      repoCuentasPorPagar.listar(),
      repoPagos.listar(),
      repoCategorias.listar(),
      repoCuentasContables.listar(),
    ]);
  const deSucursal = <T extends { sucursalId: string }>(filas: readonly T[]) =>
    filas.filter((fila) => fila.sucursalId === sucursalId);
  const { polizas, fueraPorMoneda } = polizasPorGenerar(
    deSucursal(cuentasPorCobrar),
    deSucursal(cuentasPorPagar),
    deSucursal(pagos),
    categorias,
    cuentas,
    existentes,
    mes,
  );

  const folios = [...existentes];
  for (const nueva of polizas) {
    const creada = await repoPolizas.crear({
      ...nueva,
      folio: folioDePoliza(nueva.tipo, nueva.fecha, nueva.sucursalId, folios),
      estado: "APLICADA",
      origen: "AUTOMATICA",
    });
    folios.push(creada);
  }
  if (polizas.length > 0) {
    await registrarEvento({
      accion: "CREAR",
      coleccion: repoPolizas.coleccion,
      etiqueta: "Pólizas",
      descripcion: `${polizas.length} pólizas automáticas de ${formatMesAnio(mes)}`,
    });
  }
  return { creadas: polizas.length, fueraPorMoneda };
}

/* ---------------------------------------------------- catálogo de cuentas */

/**
 * Crea o edita una cuenta del catálogo con las reglas del dominio. Lo que
 * tiene movimientos se revisa con las pólizas de todas las sucursales.
 */
export async function guardarCuentaContable(
  entrada: CuentaPropuesta,
): Promise<CuentaContable> {
  const [cuentas, polizas] = await Promise.all([
    repoCuentasContables.listarTodas(),
    repoPolizas.listarTodas(),
  ]);
  const propuesta: CuentaPropuesta = {
    ...entrada,
    codigo: entrada.codigo.trim(),
    nombre: entrada.nombre.trim(),
  };
  exigir(erroresDeCuenta(propuesta, cuentas, polizas));

  const datos = {
    codigo: propuesta.codigo,
    nombre: propuesta.nombre,
    tipo: propuesta.tipo,
    naturaleza: propuesta.naturaleza,
    rubro: propuesta.rubro,
    marca: propuesta.marca,
    padreId: propuesta.padreId,
    activa: propuesta.activa,
  };
  if (propuesta.id === undefined) {
    return repoCuentasContables.crear(datos);
  }
  const actual = cuentas.find((cuenta) => cuenta.id === propuesta.id);
  if (!actual) {
    throw new ErrorDeNegocio("No se encontró la cuenta.");
  }
  if (actual.activa && !propuesta.activa) {
    const permiso = puedeDesactivarse(actual, polizas);
    if (!permiso.puede) {
      throw new ErrorDeNegocio(permiso.motivo);
    }
  }
  return repoCuentasContables.actualizar(actual.id, datos);
}

/* ---------------------------------------------------------- cumplimiento */

export interface EntradaObligacion {
  id?: string;
  nombre: string;
  periodicidad: Periodicidad;
  diaLimite: number;
  diasGracia: number;
  responsableId: string;
  mesLimite?: number;
}

function esEnteroEntre(valor: number, minimo: number, maximo: number): boolean {
  return Number.isInteger(valor) && valor >= minimo && valor <= maximo;
}

/**
 * La periodicidad tal como se guarda: una anual exige su mes límite y una
 * mensual lo borra (al editar, una anual que pasa a mensual lo pierde).
 */
function periodicidadDeObligacion(
  entrada: Pick<EntradaObligacion, "periodicidad" | "mesLimite">,
):
  | { periodicidad: "MENSUAL"; mesLimite: undefined }
  | { periodicidad: "ANUAL"; mesLimite: number } {
  if (entrada.periodicidad === "MENSUAL") {
    return { periodicidad: "MENSUAL", mesLimite: undefined };
  }
  if (entrada.mesLimite === undefined || !esEnteroEntre(entrada.mesLimite, 1, 12)) {
    throw new ErrorDeNegocio("Elige el mes límite de la obligación anual.");
  }
  return { periodicidad: "ANUAL", mesLimite: entrada.mesLimite };
}

/** Crea o edita una obligación fiscal. */
export async function guardarObligacion(entrada: EntradaObligacion): Promise<Obligacion> {
  const nombre = entrada.nombre.trim();
  if (nombre === "") {
    throw new ErrorDeNegocio("Escribe el nombre de la obligación.");
  }
  if (!esEnteroEntre(entrada.diaLimite, 1, 31)) {
    throw new ErrorDeNegocio("El día límite va del 1 al 31.");
  }
  if (!esEnteroEntre(entrada.diasGracia, 0, 30)) {
    throw new ErrorDeNegocio("Los días de gracia van de 0 a 30.");
  }
  const periodicidad = periodicidadDeObligacion(entrada);
  if (entrada.responsableId.trim() === "") {
    throw new ErrorDeNegocio("Elige al responsable.");
  }
  const datos: DatosNuevos<Obligacion> = {
    nombre,
    diaLimite: entrada.diaLimite,
    diasGracia: entrada.diasGracia,
    responsableId: entrada.responsableId,
    ...periodicidad,
  };
  return entrada.id === undefined
    ? repoObligaciones.crear(datos)
    : repoObligaciones.actualizar(entrada.id, datos);
}

/**
 * Marca un periodo como presentado: crea el cumplimiento o actualiza el que
 * ya existe. Es lo único que escribe cumplimientos.
 */
export async function marcarPresentada(
  obligacionId: string,
  periodo: string,
  fecha: FechaISO,
  folioAcuse?: string,
): Promise<Cumplimiento> {
  const obligacion = await repoObligaciones.obtener(obligacionId);
  if (!obligacion) {
    throw new ErrorDeNegocio("No se encontró la obligación.");
  }
  if (fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha de presentación no puede ser futura.");
  }
  const acuse = folioAcuse?.trim() || undefined;
  const existente = (await repoCumplimientos.listarTodas()).find(
    (cumplimiento) =>
      cumplimiento.obligacionId === obligacionId && cumplimiento.periodo === periodo,
  );
  return existente
    ? repoCumplimientos.actualizar(existente.id, {
        fechaPresentacion: fecha,
        folioAcuse: acuse,
      })
    : repoCumplimientos.crear({
        obligacionId,
        periodo,
        fechaPresentacion: fecha,
        ...(acuse ? { folioAcuse: acuse } : {}),
      });
}
