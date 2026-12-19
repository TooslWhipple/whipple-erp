import {
  repoClientes,
  repoProveedores,
  type ClasificacionGasto,
} from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import type { Repositorio } from "@/nucleo/datos/repositorio";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO, type Moneda } from "@/nucleo/tipos";

import { diaCerrado, esCobroDeAsesor } from "../dominio/cierres";
import {
  ETIQUETA_ORIGEN_CUENTA,
  aplicarPago,
  editaImportes,
  folioDisponible,
  normalizarFolio,
  revertirPago,
  validarEdicion,
  vencimientoSugerido,
} from "../dominio/cuentas";
import type {
  CuentaBancaria,
  CuentaBase,
  CuentaPorCobrar,
  CuentaPorPagar,
  EntradaCuenta,
  MetodoPago,
  MovimientoBancario,
  Pago,
  ResultadoSeguimiento,
  Seguimiento,
  TipoMovimiento,
  TipoSeguimiento,
} from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoFacturasSat,
  repoMovimientosBancarios,
  repoPagos,
  repoSeguimientos,
} from "./repositorios";
import { repoCierresDiarios } from "./repositorios-cierres";

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const MENSAJE_CUENTA_NO_ENCONTRADA =
  "No se encontró la cuenta. Puede que sea de otra sucursal o que la hayan cancelado.";
export const MENSAJE_MOVIMIENTO_CONCILIADO =
  "Desmarca la conciliación del movimiento antes de anular el pago.";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

/** Quita las llaves con `undefined`, para no guardar campos vacíos. */
function sinIndefinidos<T extends object>(objeto: T): T {
  return Object.fromEntries(
    Object.entries(objeto).filter(([, valor]) => valor !== undefined),
  ) as T;
}

function validarImportes(subtotal: number, iva: number): number {
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new ErrorDeNegocio("El subtotal no puede ser negativo.");
  }
  if (!Number.isFinite(iva) || iva < 0) {
    throw new ErrorDeNegocio("El IVA no puede ser negativo.");
  }
  const total = redondearCentavos(subtotal + iva);
  if (total <= 0) {
    throw new ErrorDeNegocio("El total de la cuenta debe ser mayor que cero.");
  }
  return total;
}

/** Cuentas de la sucursal para validar folios (la regla es por sucursal, decisión 7). */
async function cuentasDeSucursal<T extends CuentaBase>(
  repo: Repositorio<T>,
  sucursalId: string,
): Promise<T[]> {
  return (await repo.listarTodas()).filter((cuenta) => cuenta.sucursalId === sucursalId);
}

/* ------------------------------------------------------------------ alta */

export async function crearCuentaPorCobrar(
  entrada: EntradaCuenta & { clienteId: string },
): Promise<CuentaPorCobrar> {
  const sucursalId = sucursalActiva();
  const cliente = await repoClientes.obtener(entrada.clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  const folio = entrada.folio.trim();
  if (
    !folioDisponible(folio, await cuentasDeSucursal(repoCuentasPorCobrar, sucursalId))
  ) {
    throw new ErrorDeNegocio(
      `Ya hay una cuenta por cobrar con el folio ${folio} en esta sucursal.`,
    );
  }
  const total = validarImportes(entrada.subtotal, entrada.iva);
  return repoCuentasPorCobrar.crear(
    sinIndefinidos({
      ...entrada,
      folio,
      subtotal: redondearCentavos(entrada.subtotal),
      iva: redondearCentavos(entrada.iva),
      total,
      pagado: 0,
      saldo: total,
      moneda: entrada.moneda ?? "MXN",
      cancelada: false,
      fechaVencimiento:
        entrada.fechaVencimiento ??
        vencimientoSugerido(entrada.fechaEmision, cliente.diasCredito),
      sucursalId,
    }),
  );
}

export async function crearCuentaPorPagar(
  entrada: EntradaCuenta & { proveedorId: string; clasificacion?: ClasificacionGasto },
): Promise<CuentaPorPagar> {
  const sucursalId = sucursalActiva();
  const proveedor = await repoProveedores.obtener(entrada.proveedorId);
  if (!proveedor) {
    throw new ErrorDeNegocio("No se encontró el proveedor.");
  }
  const folio = entrada.folio.trim();
  if (
    !folioDisponible(folio, await cuentasDeSucursal(repoCuentasPorPagar, sucursalId), {
      terceroId: entrada.proveedorId,
    })
  ) {
    throw new ErrorDeNegocio(
      `Ya hay una cuenta por pagar de ${proveedor.nombre} con el folio ${folio}.`,
    );
  }
  const total = validarImportes(entrada.subtotal, entrada.iva);
  return repoCuentasPorPagar.crear(
    sinIndefinidos({
      ...entrada,
      folio,
      subtotal: redondearCentavos(entrada.subtotal),
      iva: redondearCentavos(entrada.iva),
      total,
      pagado: 0,
      saldo: total,
      moneda: entrada.moneda ?? "MXN",
      cancelada: false,
      fechaVencimiento:
        entrada.fechaVencimiento ??
        vencimientoSugerido(entrada.fechaEmision, proveedor.diasCredito),
      sucursalId,
    }),
  );
}

/* ------------------------------------------------------------------ edición */

/** Lo que se puede editar de cualquier cuenta; `iva` es un monto. */
export type CambiosCuenta = Partial<
  Pick<
    CuentaBase,
    | "folio"
    | "descripcion"
    | "fechaEmision"
    | "fechaVencimiento"
    | "subtotal"
    | "iva"
    | "proyectoId"
    | "categoriaId"
    | "notas"
  >
> & { moneda?: Moneda };

export type CambiosCuentaPorCobrar = CambiosCuenta & { clienteId?: string };

export type CambiosCuentaPorPagar = CambiosCuenta & {
  proveedorId?: string;
  clasificacion?: ClasificacionGasto;
};

/**
 * Reglas comunes de edición (decisiones 13, 17 y 18): nada en una cancelada;
 * fuera de las manuales no cambian importes, tercero, folio ni moneda; la
 * moneda no cambia si hay pagos; el total no baja de lo pagado.
 */
function prepararEdicion(
  cuenta: CuentaBase,
  cambios: CambiosCuenta,
  terceroActual: string,
  terceroNuevo: string | undefined,
): { total: number; saldo: number; folio?: string } {
  if (cuenta.cancelada) {
    throw new ErrorDeNegocio("La cuenta está cancelada: ya no se edita.");
  }
  const subtotal = cambios.subtotal ?? cuenta.subtotal;
  const iva = cambios.iva ?? cuenta.iva;
  const cambiaImportes =
    redondearCentavos(subtotal) !== cuenta.subtotal ||
    redondearCentavos(iva) !== cuenta.iva;
  const cambiaTercero = terceroNuevo !== undefined && terceroNuevo !== terceroActual;
  const cambiaFolio =
    cambios.folio !== undefined &&
    normalizarFolio(cambios.folio) !== normalizarFolio(cuenta.folio);
  const cambiaMoneda = cambios.moneda !== undefined && cambios.moneda !== cuenta.moneda;

  if (cuenta.origen === "BUZON_SAT" && (cambiaImportes || cambiaTercero)) {
    throw new ErrorDeNegocio(
      "Los importes y el tercero de una cuenta del Buzón SAT vienen de la factura: no se editan.",
    );
  }
  if (
    !editaImportes(cuenta.origen) &&
    (cambiaImportes || cambiaTercero || cambiaFolio || cambiaMoneda)
  ) {
    throw new ErrorDeNegocio(
      `Esta cuenta viene de ${ETIQUETA_ORIGEN_CUENTA[cuenta.origen].toLowerCase()}: sus importes, tercero, folio y moneda no se editan aquí.`,
    );
  }
  if (cambiaMoneda && cuenta.pagado > 0) {
    throw new ErrorDeNegocio("La moneda no se cambia porque la cuenta ya tiene pagos.");
  }
  const totalNuevo = validarImportes(subtotal, iva);
  return {
    ...validarEdicion(cuenta, totalNuevo),
    ...(cambios.folio === undefined ? {} : { folio: cambios.folio.trim() }),
  };
}

async function obtenerCuenta<T extends CuentaBase>(
  repo: Repositorio<T>,
  id: string,
): Promise<T> {
  const cuenta = await repo.obtener(id);
  if (!cuenta) {
    throw new ErrorDeNegocio(MENSAJE_CUENTA_NO_ENCONTRADA);
  }
  return cuenta;
}

export async function editarCuentaPorCobrar(
  id: string,
  cambios: CambiosCuentaPorCobrar,
): Promise<CuentaPorCobrar> {
  const cuenta = await obtenerCuenta(repoCuentasPorCobrar, id);
  const calculado = prepararEdicion(cuenta, cambios, cuenta.clienteId, cambios.clienteId);
  if (
    cambios.clienteId !== undefined &&
    !(await repoClientes.obtener(cambios.clienteId))
  ) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  if (
    calculado.folio !== undefined &&
    !folioDisponible(
      calculado.folio,
      await cuentasDeSucursal(repoCuentasPorCobrar, cuenta.sucursalId),
      { excluirId: id },
    )
  ) {
    throw new ErrorDeNegocio(
      `Ya hay una cuenta por cobrar con el folio ${calculado.folio} en esta sucursal.`,
    );
  }
  return repoCuentasPorCobrar.actualizar(id, {
    ...cambios,
    ...calculado,
    ...(cambios.subtotal === undefined
      ? {}
      : { subtotal: redondearCentavos(cambios.subtotal) }),
    ...(cambios.iva === undefined ? {} : { iva: redondearCentavos(cambios.iva) }),
  });
}

export async function editarCuentaPorPagar(
  id: string,
  cambios: CambiosCuentaPorPagar,
): Promise<CuentaPorPagar> {
  const cuenta = await obtenerCuenta(repoCuentasPorPagar, id);
  const calculado = prepararEdicion(
    cuenta,
    cambios,
    cuenta.proveedorId,
    cambios.proveedorId,
  );
  if (
    cambios.proveedorId !== undefined &&
    !(await repoProveedores.obtener(cambios.proveedorId))
  ) {
    throw new ErrorDeNegocio("No se encontró el proveedor.");
  }
  const proveedorId = cambios.proveedorId ?? cuenta.proveedorId;
  if (
    (calculado.folio !== undefined || proveedorId !== cuenta.proveedorId) &&
    !folioDisponible(
      calculado.folio ?? cuenta.folio,
      await cuentasDeSucursal(repoCuentasPorPagar, cuenta.sucursalId),
      { terceroId: proveedorId, excluirId: id },
    )
  ) {
    throw new ErrorDeNegocio(
      `Ya hay una cuenta por pagar de ese proveedor con el folio ${calculado.folio ?? cuenta.folio}.`,
    );
  }
  return repoCuentasPorPagar.actualizar(id, {
    ...cambios,
    ...calculado,
    ...(cambios.subtotal === undefined
      ? {}
      : { subtotal: redondearCentavos(cambios.subtotal) }),
    ...(cambios.iva === undefined ? {} : { iva: redondearCentavos(cambios.iva) }),
  });
}

/* ------------------------------------------------------------------ cancelación */

function repoDeTipo(
  tipo: "COBRAR" | "PAGAR",
): Repositorio<CuentaPorCobrar> | Repositorio<CuentaPorPagar> {
  return tipo === "COBRAR" ? repoCuentasPorCobrar : repoCuentasPorPagar;
}

/**
 * Cancela una cuenta sin pagos (decisión 4); acepta cualquier origen porque la
 * usan ventas, compras y obra. Una del buzón devuelve su factura a NUEVA.
 */
export async function cancelarCuenta(
  tipo: "COBRAR" | "PAGAR",
  cuentaId: string,
): Promise<void> {
  const repo = repoDeTipo(tipo);
  const cuenta = await obtenerCuenta<CuentaBase>(repo, cuentaId);
  if (cuenta.cancelada) {
    throw new ErrorDeNegocio("La cuenta ya está cancelada.");
  }
  const tipoPago: Pago["tipo"] = tipo === "COBRAR" ? "COBRO" : "PAGO";
  const conPagos = (await repoPagos.listarTodas()).some(
    (pago) => pago.cuentaId === cuentaId && pago.tipo === tipoPago,
  );
  if (conPagos || cuenta.pagado > 0) {
    throw new ErrorDeNegocio(
      "La cuenta tiene pagos registrados: anúlalos antes de cancelarla.",
    );
  }
  await repo.actualizar(cuentaId, { cancelada: true });
  if (cuenta.origen === "BUZON_SAT") {
    const factura = (await repoFacturasSat.listarTodas()).find(
      (f) => f.cuentaId === cuentaId || f.id === cuenta.origenId,
    );
    if (factura) {
      await repoFacturasSat.actualizar(factura.id, {
        estado: "NUEVA",
        cuentaId: undefined,
      });
    }
  }
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repo.coleccion,
    etiqueta: tipo === "COBRAR" ? "Cuentas por cobrar" : "Cuentas por pagar",
    entidadId: cuentaId,
    descripcion: `Cuenta ${cuenta.folio} cancelada`,
  });
}

/* ------------------------------------------------------------------ pagos */

export interface EntradaPago {
  tipo: Pago["tipo"];
  cuentaId: string;
  monto: number;
  fecha: FechaISO;
  metodo: MetodoPago;
  referencia?: string;
  cuentaBancariaId?: string;
  notas?: string;
}

/**
 * Candado del cierre diario (sub-plan 07, decisión 16): un cobro de un asesor
 * cuyo día ya cerró no se registra ni se anula. Nunca aplica al sistema.
 */
async function validarDiaAbierto(
  tipo: Pago["tipo"],
  asesorId: string,
  fecha: FechaISO,
): Promise<void> {
  if (!esCobroDeAsesor({ tipo, registradoPor: asesorId })) return;
  if (diaCerrado(await repoCierresDiarios.listarTodas(), asesorId, fecha)) {
    throw new ErrorDeNegocio(
      `El día ${formatFecha(fecha)} de este asesor ya está cerrado; reabre el cierre.`,
    );
  }
}

function repoDePago(
  tipo: Pago["tipo"],
): Repositorio<CuentaPorCobrar> | Repositorio<CuentaPorPagar> {
  return tipo === "COBRO" ? repoCuentasPorCobrar : repoCuentasPorPagar;
}

function etiquetaPago(tipo: Pago["tipo"]): string {
  return tipo === "COBRO" ? "Cobro" : "Pago";
}

/**
 * Registra un cobro o pago: valida contra el saldo y la cuenta bancaria (activa,
 * de la misma sucursal y moneda), actualiza la cuenta, crea el movimiento
 * bancario si se eligió banco y deja el evento `PAGO` en la bitácora.
 */
export async function registrarPago(entrada: EntradaPago): Promise<Pago> {
  const repo = repoDePago(entrada.tipo);
  const cuenta = await obtenerCuenta<CuentaBase>(repo, entrada.cuentaId);
  const importes = aplicarPago(cuenta, entrada.monto);
  const monto = redondearCentavos(entrada.monto);
  if (entrada.fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha del pago no puede ser futura.");
  }
  await validarDiaAbierto(entrada.tipo, contextoDatos().usuarioId, entrada.fecha);

  if (entrada.cuentaBancariaId !== undefined) {
    const banco = (await repoCuentasBancarias.listarTodas()).find(
      (c) => c.id === entrada.cuentaBancariaId,
    );
    if (!banco) {
      throw new ErrorDeNegocio("No se encontró la cuenta bancaria.");
    }
    if (!banco.activa) {
      throw new ErrorDeNegocio("La cuenta bancaria está inactiva; elige otra.");
    }
    if (banco.sucursalId !== cuenta.sucursalId) {
      throw new ErrorDeNegocio(
        "La cuenta bancaria es de otra sucursal; elige una de esta.",
      );
    }
    if (banco.moneda !== cuenta.moneda) {
      throw new ErrorDeNegocio(
        `La cuenta bancaria maneja ${banco.moneda} y la cuenta está en ${cuenta.moneda}.`,
      );
    }
    if (entrada.fecha <= banco.fechaSaldoInicial) {
      throw new ErrorDeNegocio(
        `La fecha debe ser posterior al saldo inicial de la cuenta bancaria (${formatFecha(banco.fechaSaldoInicial)}).`,
      );
    }
  }

  const pago = await repoPagos.crear(
    sinIndefinidos({
      tipo: entrada.tipo,
      cuentaId: cuenta.id,
      monto,
      fecha: entrada.fecha,
      metodo: entrada.metodo,
      referencia: entrada.referencia?.trim() || undefined,
      cuentaBancariaId: entrada.cuentaBancariaId,
      notas: entrada.notas?.trim() || undefined,
      registradoPor: contextoDatos().usuarioId,
      sucursalId: cuenta.sucursalId,
    }),
  );
  await repo.actualizar(cuenta.id, importes);
  if (entrada.cuentaBancariaId !== undefined) {
    await repoMovimientosBancarios.crear({
      sucursalId: cuenta.sucursalId,
      cuentaBancariaId: entrada.cuentaBancariaId,
      fecha: entrada.fecha,
      concepto: `${etiquetaPago(entrada.tipo)} ${cuenta.folio}`,
      tipo: entrada.tipo === "COBRO" ? "INGRESO" : "EGRESO",
      monto,
      conciliado: false,
      pagoId: pago.id,
    });
  }
  await registrarEvento({
    accion: "PAGO",
    coleccion: repoPagos.coleccion,
    etiqueta: "Pagos y cobros",
    entidadId: pago.id,
    descripcion: `${etiquetaPago(entrada.tipo)} de ${formatMoneda(monto, cuenta.moneda)} a ${cuenta.folio}`,
  });
  return pago;
}

/** Anula un pago: lo elimina, revierte el saldo y borra su movimiento (decisiones 3 y 5). */
export async function anularPago(pagoId: string): Promise<void> {
  const pago = await repoPagos.obtener(pagoId);
  if (!pago) {
    throw new ErrorDeNegocio("No se encontró el pago. Puede que ya lo hayan anulado.");
  }
  const movimiento = (await repoMovimientosBancarios.listarTodas()).find(
    (m) => m.pagoId === pagoId,
  );
  if (movimiento?.conciliado) {
    throw new ErrorDeNegocio(MENSAJE_MOVIMIENTO_CONCILIADO);
  }
  await validarDiaAbierto(pago.tipo, pago.registradoPor, pago.fecha);
  const repo = repoDePago(pago.tipo);
  const cuenta = await obtenerCuenta<CuentaBase>(repo, pago.cuentaId);
  const importes = revertirPago(cuenta, pago.monto);

  if (movimiento) {
    await repoMovimientosBancarios.eliminar(movimiento.id);
  }
  await repoPagos.eliminar(pago.id);
  await repo.actualizar(cuenta.id, importes);
  await registrarEvento({
    accion: "PAGO",
    coleccion: repoPagos.coleccion,
    etiqueta: "Pagos y cobros",
    entidadId: pago.id,
    descripcion: `${etiquetaPago(pago.tipo)} de ${formatMoneda(pago.monto, cuenta.moneda)} a ${cuenta.folio} anulado`,
  });
}

/* ------------------------------------------------------------------ seguimientos */

export interface EntradaSeguimiento {
  cuentaId: string;
  tipo: TipoSeguimiento;
  resultado: ResultadoSeguimiento;
  descripcion: string;
  proximaFecha?: FechaISO;
}

export async function registrarSeguimiento(
  entrada: EntradaSeguimiento,
): Promise<Seguimiento> {
  const cuenta = await obtenerCuenta(repoCuentasPorCobrar, entrada.cuentaId);
  if (cuenta.cancelada) {
    throw new ErrorDeNegocio("La cuenta está cancelada: no admite seguimientos.");
  }
  return repoSeguimientos.crear(
    sinIndefinidos({
      ...entrada,
      descripcion: entrada.descripcion.trim(),
      sucursalId: cuenta.sucursalId,
      registradoPor: contextoDatos().usuarioId,
    }),
  );
}

/* ------------------------------------------------------------------ bancos */

export interface EntradaMovimiento {
  cuentaBancariaId: string;
  fecha: FechaISO;
  concepto: string;
  tipo: TipoMovimiento;
  monto: number;
}

/** Movimiento manual (comisión, intereses, traspaso). No se borra: se corrige con el inverso. */
export async function registrarMovimientoManual(
  entrada: EntradaMovimiento,
): Promise<MovimientoBancario> {
  const banco = await repoCuentasBancarias.obtener(entrada.cuentaBancariaId);
  if (!banco) {
    throw new ErrorDeNegocio("No se encontró la cuenta bancaria.");
  }
  if (!banco.activa) {
    throw new ErrorDeNegocio("La cuenta bancaria está inactiva.");
  }
  const monto = redondearCentavos(entrada.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new ErrorDeNegocio("El monto debe ser mayor que cero.");
  }
  if (entrada.fecha > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha del movimiento no puede ser futura.");
  }
  if (entrada.fecha <= banco.fechaSaldoInicial) {
    throw new ErrorDeNegocio(
      `La fecha debe ser posterior al saldo inicial de la cuenta (${formatFecha(banco.fechaSaldoInicial)}).`,
    );
  }
  return repoMovimientosBancarios.crear({
    sucursalId: banco.sucursalId,
    cuentaBancariaId: banco.id,
    fecha: entrada.fecha,
    concepto: entrada.concepto.trim(),
    tipo: entrada.tipo,
    monto,
    conciliado: false,
  });
}

export type DatosCuentaBancaria = Pick<
  CuentaBancaria,
  | "banco"
  | "alias"
  | "terminacion"
  | "moneda"
  | "saldoInicial"
  | "fechaSaldoInicial"
  | "activa"
>;

/**
 * Alta o edición de una cuenta bancaria. Con movimientos, la moneda ya no
 * cambia y el saldo inicial tiene que quedar antes del primer movimiento.
 */
export async function guardarCuentaBancaria(
  datos: DatosCuentaBancaria,
  id?: string,
): Promise<CuentaBancaria> {
  if (!/^\d{4}$/.test(datos.terminacion)) {
    throw new ErrorDeNegocio("La terminación son los últimos 4 dígitos de la cuenta.");
  }
  if (id === undefined) {
    return repoCuentasBancarias.crear(datos);
  }
  const actual = await repoCuentasBancarias.obtener(id);
  if (!actual) {
    throw new ErrorDeNegocio("No se encontró la cuenta bancaria.");
  }
  const fechas = (await repoMovimientosBancarios.listarTodas())
    .filter((movimiento) => movimiento.cuentaBancariaId === id)
    .map((movimiento) => movimiento.fecha)
    .sort();
  if (fechas.length > 0 && datos.moneda !== actual.moneda) {
    throw new ErrorDeNegocio(
      "La moneda no se cambia porque la cuenta ya tiene movimientos.",
    );
  }
  if (fechas.length > 0 && datos.fechaSaldoInicial >= fechas[0]) {
    throw new ErrorDeNegocio(
      `La fecha del saldo inicial debe ser anterior al primer movimiento (${formatFecha(fechas[0])}).`,
    );
  }
  return repoCuentasBancarias.actualizar(id, datos);
}

/** Marca o desmarca un movimiento como conciliado. */
export async function cambiarConciliacion(
  movimientoId: string,
  conciliado: boolean,
): Promise<MovimientoBancario> {
  return repoMovimientosBancarios.actualizar(movimientoId, { conciliado });
}
