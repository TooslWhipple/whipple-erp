import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos, USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  diferenciaDeEfectivo,
  esperadoPorMetodo,
  puedeCerrar,
  puedeIntegrar,
  puedeReabrir,
  type CierreDiario,
} from "../dominio/cierres";
import { repoCuentasBancarias, repoPagos } from "./repositorios";
import { repoCierresDiarios } from "./repositorios-cierres";
import { registrarMovimientoManual } from "./servicios";

/*
 * Cierre diario del asesor (sub-plan 07, decisión 16; diseño propio, por
 * validar con Allan). Cada asesor cierra su propio día; quien tiene
 * `finanzas.cierres.integrar` deposita el efectivo o reabre el cierre de otro.
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

export interface EntradaCierre {
  fecha: FechaISO;
  efectivoEntregado: number;
  notas?: string;
}

async function obtenerCierre(id: string): Promise<CierreDiario> {
  const cierre = await repoCierresDiarios.obtener(id);
  if (!cierre) {
    throw new ErrorDeNegocio(
      "No se encontró el cierre. Puede que ya lo hayan reabierto.",
    );
  }
  return cierre;
}

/** Cierra el día del usuario del contexto: calcula lo esperado de sus cobros de ese día. */
export async function cerrarDia(entrada: EntradaCierre): Promise<CierreDiario> {
  const { usuarioId, sucursalActivaId, hoy, ahora } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  if (usuarioId === USUARIO_SISTEMA) {
    throw new ErrorDeNegocio("El sistema no cierra días: cada asesor cierra el suyo.");
  }
  const entregado = redondearCentavos(entrada.efectivoEntregado);
  if (!Number.isFinite(entregado) || entregado < 0) {
    throw new ErrorDeNegocio("El efectivo entregado no puede ser negativo.");
  }
  const esperado = esperadoPorMetodo(await repoPagos.listar(), usuarioId, entrada.fecha);
  const permiso = puedeCerrar(
    await repoCierresDiarios.listarTodas(),
    usuarioId,
    entrada.fecha,
    hoy,
    esperado,
  );
  if (!permiso.puede) {
    throw new ErrorDeNegocio(permiso.motivo);
  }
  const notas = entrada.notas?.trim();
  return repoCierresDiarios.crear({
    sucursalId: sucursalActivaId,
    asesorId: usuarioId,
    fecha: entrada.fecha,
    esperado,
    efectivoEntregado: entregado,
    diferencia: diferenciaDeEfectivo(esperado, entregado),
    estado: "CERRADO",
    cerradoPor: usuarioId,
    cerradoEn: ahora,
    ...(notas ? { notas } : {}),
  });
}

/** Reabre un cierre `CERRADO` de otro asesor: el día vuelve a admitir cobros y anulaciones. */
export async function reabrirCierre(id: string): Promise<void> {
  const cierre = await obtenerCierre(id);
  const permiso = puedeReabrir(cierre, contextoDatos().usuarioId);
  if (!permiso.puede) {
    throw new ErrorDeNegocio(permiso.motivo);
  }
  await repoCierresDiarios.eliminar(cierre.id);
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoCierresDiarios.coleccion,
    etiqueta: "Cierres diarios",
    entidadId: cierre.id,
    descripcion: `Cierre del ${formatFecha(cierre.fecha)} de ${cierre.asesorId} reabierto`,
  });
}

/**
 * Integra el cierre al ERP: deposita el efectivo entregado en un banco de la
 * sucursal como movimiento manual de ingreso y deja el cierre `DEPOSITADO`.
 */
export async function integrarCierre(
  id: string,
  cuentaBancariaId: string,
): Promise<CierreDiario> {
  const cierre = await obtenerCierre(id);
  const permiso = puedeIntegrar(cierre);
  if (!permiso.puede) {
    throw new ErrorDeNegocio(permiso.motivo);
  }
  const banco = await repoCuentasBancarias.obtener(cuentaBancariaId);
  if (!banco || banco.sucursalId !== cierre.sucursalId || banco.moneda !== "MXN") {
    throw new ErrorDeNegocio(
      "Elige una cuenta bancaria en pesos de la sucursal del cierre.",
    );
  }
  const { hoy, ahora } = contextoDatos();
  const movimiento = await registrarMovimientoManual({
    cuentaBancariaId: banco.id,
    fecha: hoy,
    concepto: `Depósito del cierre del ${formatFecha(cierre.fecha)} (${formatMoneda(cierre.efectivoEntregado)})`,
    tipo: "INGRESO",
    monto: cierre.efectivoEntregado,
  });
  return repoCierresDiarios.actualizar(cierre.id, {
    estado: "DEPOSITADO",
    cuentaBancariaId: banco.id,
    movimientoId: movimiento.id,
    depositadoEn: ahora,
  });
}
