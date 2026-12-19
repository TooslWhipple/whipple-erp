import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  cuentasRecuperables,
  faltantesDeRecuperacion,
  transicionHojaValida,
  type CondicionRecibida,
  type HojaDeRecuperacion,
  type OrigenHoja,
  type TipoHoja,
} from "../dominio/hojas-recuperacion";
import type { MetodoPago } from "../dominio/tipos";
import { repoCuentasPorCobrar } from "./repositorios";
import { repoHojasRecuperacion } from "./repositorios-hojas";
import { registrarPago } from "./servicios";

/*
 * Hojas de recuperación (decisión 20 del sub-plan 09 del catálogo 88).
 * Recuperar un saldo registra el cobro con `registrarPago`; si el cobro
 * falla, la hoja no cambia. Recuperar mercancía guarda la condición y no
 * mueve inventario.
 */

export interface EntradaHoja {
  tipo: TipoHoja;
  origen: OrigenHoja;
  cuentaId: string;
  /** El artículo (mercancía); en una de saldo, opcional. */
  concepto: string;
  /** Valor del artículo; en una de saldo se toma el saldo de la cuenta. */
  monto?: number;
}

export interface EntradaRecuperacion {
  condicion?: CondicionRecibida;
  monto?: number;
  /** Del cobro de un saldo; sin ella, hoy. */
  fecha?: FechaISO;
  metodo?: MetodoPago;
  cuentaBancariaId?: string;
  referencia?: string;
  notas?: string;
}

async function hojaDe(id: string): Promise<HojaDeRecuperacion> {
  const hoja = await repoHojasRecuperacion.obtener(id);
  if (!hoja) {
    throw new ErrorDeNegocio(
      "No se encontró la hoja de recuperación. Puede que sea de otra sucursal.",
    );
  }
  return hoja;
}

function exigirTransicion(hoja: HojaDeRecuperacion, a: HojaDeRecuperacion["estado"]) {
  if (!transicionHojaValida(hoja.estado, a)) {
    throw new ErrorDeNegocio(
      `La hoja ${hoja.folio} ya está ${hoja.estado === "RECUPERADA" ? "recuperada" : "cancelada"}.`,
    );
  }
}

async function registrarCambio(hoja: HojaDeRecuperacion, descripcion: string) {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoHojasRecuperacion.coleccion,
    etiqueta: "Hojas de recuperación",
    entidadId: hoja.id,
    descripcion: `Hoja ${hoja.folio} ${descripcion}`,
  });
}

/** Crea una hoja sobre una cuenta recuperable: vencida, en pesos, con saldo y sin hoja abierta. */
export async function crearHoja(entrada: EntradaHoja): Promise<HojaDeRecuperacion> {
  const { hoy } = contextoDatos();
  const [cuenta, hojas] = await Promise.all([
    repoCuentasPorCobrar.obtener(entrada.cuentaId),
    repoHojasRecuperacion.listarTodas(),
  ]);
  if (!cuenta || cuentasRecuperables([cuenta], hojas, hoy).length === 0) {
    throw new ErrorDeNegocio(
      "La cuenta no es recuperable: debe estar vencida, en pesos, con saldo y sin otra hoja abierta.",
    );
  }
  const concepto = entrada.concepto.trim();
  if (entrada.tipo === "MERCANCIA" && !concepto) {
    throw new ErrorDeNegocio("Escribe el artículo que se va a recoger.");
  }
  const monto = entrada.tipo === "SALDO" ? cuenta.saldo : (entrada.monto ?? 0);
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new ErrorDeNegocio("Escribe el valor del artículo; debe ser mayor que cero.");
  }
  const hoja = await repoHojasRecuperacion.crear({
    sucursalId: cuenta.sucursalId,
    folio: siguienteFolio(
      "HR",
      hojas.map((h) => h.folio),
      anioDe(hoy),
    ),
    tipo: entrada.tipo,
    origen: entrada.origen,
    cuentaId: cuenta.id,
    clienteId: cuenta.clienteId,
    concepto: concepto || `Saldo vencido de ${cuenta.folio}`,
    monto,
    estado: "PENDIENTE",
  });
  return hoja;
}

/** Programa (o reprograma) la recuperación con fecha y responsable. */
export async function programarHoja(
  id: string,
  fecha: FechaISO,
  responsable: string,
): Promise<HojaDeRecuperacion> {
  const hoja = await hojaDe(id);
  exigirTransicion(hoja, "PROGRAMADA");
  if (!fecha || fecha < contextoDatos().hoy) {
    throw new ErrorDeNegocio("Elige una fecha de hoy en adelante.");
  }
  const quien = responsable.trim();
  if (!quien) {
    throw new ErrorDeNegocio("Escribe quién hará la recuperación.");
  }
  const programada = await repoHojasRecuperacion.actualizar(id, {
    estado: "PROGRAMADA",
    fechaProgramada: fecha,
    responsable: quien,
  });
  await registrarCambio(programada, `programada para ${fecha}`);
  return programada;
}

/**
 * Recupera la hoja. Mercancía: guarda la condición de lo recibido. Saldo:
 * registra el cobro por el monto (a lo más el saldo) y guarda lo recuperado;
 * si el cobro falla, la hoja no cambia.
 */
export async function recuperarHoja(
  id: string,
  entrada: EntradaRecuperacion,
): Promise<HojaDeRecuperacion> {
  const hoja = await hojaDe(id);
  exigirTransicion(hoja, "RECUPERADA");
  const cuenta = await repoCuentasPorCobrar.obtener(hoja.cuentaId);
  const faltantes = faltantesDeRecuperacion(hoja, entrada, cuenta?.saldo ?? 0);
  if (faltantes.length > 0) {
    throw new ErrorDeNegocio(faltantes[0]);
  }
  const { hoy } = contextoDatos();
  if (hoja.tipo === "MERCANCIA") {
    const recuperada = await repoHojasRecuperacion.actualizar(id, {
      estado: "RECUPERADA",
      condicion: entrada.condicion,
      recuperadaEn: hoy,
    });
    await registrarCambio(recuperada, "recuperada");
    return recuperada;
  }
  const monto = entrada.monto ?? 0;
  const pago = await registrarPago({
    tipo: "COBRO",
    cuentaId: hoja.cuentaId,
    monto,
    fecha: entrada.fecha ?? hoy,
    metodo: entrada.metodo ?? "EFECTIVO",
    cuentaBancariaId: entrada.cuentaBancariaId,
    referencia: entrada.referencia,
    notas: [`Hoja de recuperación ${hoja.folio}`, entrada.notas?.trim()]
      .filter(Boolean)
      .join(". "),
  });
  const recuperada = await repoHojasRecuperacion.actualizar(id, {
    estado: "RECUPERADA",
    montoRecuperado: pago.monto,
    pagoId: pago.id,
    recuperadaEn: hoy,
  });
  await registrarCambio(recuperada, `recuperada por ${formatMoneda(pago.monto)}`);
  return recuperada;
}

/** Cancela una hoja abierta; el motivo es obligatorio. */
export async function cancelarHoja(
  id: string,
  motivo: string,
): Promise<HojaDeRecuperacion> {
  const hoja = await hojaDe(id);
  exigirTransicion(hoja, "CANCELADA");
  const limpio = motivo.trim();
  if (!limpio) {
    throw new ErrorDeNegocio("Escribe el motivo de la cancelación.");
  }
  const cancelada = await repoHojasRecuperacion.actualizar(id, {
    estado: "CANCELADA",
    motivoCancelacion: limpio,
  });
  await registrarCambio(cancelada, "cancelada");
  return cancelada;
}
