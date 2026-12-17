import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatMoneda, normalizarBusqueda } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { corteFinal, puedeAbrirCaja, puedeRetirar } from "../dominio/caja";
import type {
  Caja,
  ConteoDeEfectivo,
  MovimientoDeCaja,
  SesionDeCaja,
  TipoDeMovimientoDeCaja,
} from "../dominio/tipos";
import { repoCajas, repoMovimientosDeCaja, repoSesiones } from "./repositorios";

/*
 * Servicios de la caja (decisión 7 del sub-plan 14): apertura con fondo y
 * paridad, retiros y cortes parciales que no exceden el efectivo, corte final
 * por denominación y alta de cajas. Sin permisos propios: la pantalla decide.
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

function exigirSucursal(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  return sucursalActivaId;
}

async function obtenerCaja(id: string): Promise<Caja> {
  const caja = await repoCajas.obtener(id);
  if (!caja) {
    throw new ErrorDeNegocio("No se encontró la caja. Puede que sea de otra sucursal.");
  }
  return caja;
}

/** La sesión abierta de la sucursal activa; una cerrada no admite movimientos. */
export async function obtenerSesionAbierta(id: string): Promise<SesionDeCaja> {
  exigirSucursal();
  const sesion = await repoSesiones.obtener(id);
  if (!sesion) {
    throw new ErrorDeNegocio(
      "No se encontró el turno de caja. Puede que sea de otra sucursal.",
    );
  }
  if (sesion.estado !== "ABIERTA") {
    throw new ErrorDeNegocio("El turno ya está cerrado: no admite movimientos.");
  }
  return sesion;
}

/** Los movimientos de una sesión. */
export async function movimientosDeSesion(sesionId: string): Promise<MovimientoDeCaja[]> {
  return (await repoMovimientosDeCaja.listarTodas()).filter(
    (movimiento) => movimiento.sesionId === sesionId,
  );
}

/** Movimiento de caja con el momento y el usuario del contexto, en la sucursal de la sesión. */
export function crearMovimientoDeCaja(
  sesion: SesionDeCaja,
  datos: {
    tipo: TipoDeMovimientoDeCaja;
    monto: number;
    referencia: string;
  } & Pick<MovimientoDeCaja, "forma" | "ventaId" | "pagoId">,
): Promise<MovimientoDeCaja> {
  const { ahora, usuarioId } = contextoDatos();
  return repoMovimientosDeCaja.crear({
    tipo: datos.tipo,
    monto: redondearCentavos(datos.monto),
    referencia: datos.referencia,
    ...(datos.forma === undefined ? {} : { forma: datos.forma }),
    ...(datos.ventaId === undefined ? {} : { ventaId: datos.ventaId }),
    ...(datos.pagoId === undefined ? {} : { pagoId: datos.pagoId }),
    sesionId: sesion.id,
    sucursalId: sesion.sucursalId,
    registradoEn: ahora,
    registradoPor: usuarioId,
  });
}

/** Abre un turno del usuario actual en la caja, con fondo inicial y la paridad del día. */
export async function abrirCaja(entrada: {
  cajaId: string;
  fondoInicial: number;
  tipoCambio: number;
}): Promise<SesionDeCaja> {
  exigirSucursal();
  const caja = await obtenerCaja(entrada.cajaId);
  if (!Number.isFinite(entrada.tipoCambio) || entrada.tipoCambio <= 0) {
    throw new ErrorDeNegocio("La paridad cambiaria debe ser mayor que cero.");
  }
  if (!Number.isFinite(entrada.fondoInicial) || entrada.fondoInicial < 0) {
    throw new ErrorDeNegocio("El fondo inicial no puede ser negativo.");
  }
  const { usuarioId, hoy, ahora } = contextoDatos();
  const validacion = puedeAbrirCaja(caja, await repoSesiones.listarTodas(), usuarioId);
  if (!validacion.valido) {
    throw new ErrorDeNegocio(validacion.motivo);
  }
  const sesion = await repoSesiones.crear({
    sucursalId: caja.sucursalId,
    cajaId: caja.id,
    cajeroId: usuarioId,
    fecha: hoy,
    fondoInicial: redondearCentavos(entrada.fondoInicial),
    tipoCambio: entrada.tipoCambio,
    estado: "ABIERTA",
    abiertaEn: ahora,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSesiones.coleccion,
    etiqueta: "Turnos de caja",
    entidadId: sesion.id,
    descripcion: `${caja.nombre} abierta con ${formatMoneda(sesion.fondoInicial)} de fondo`,
  });
  return sesion;
}

async function retirarEfectivo(
  sesionId: string,
  monto: number,
  tipo: Extract<TipoDeMovimientoDeCaja, "RETIRO" | "CORTE_PARCIAL">,
  referencia: string,
): Promise<MovimientoDeCaja> {
  const sesion = await obtenerSesionAbierta(sesionId);
  const validacion = puedeRetirar(sesion, await movimientosDeSesion(sesion.id), monto);
  if (!validacion.valido) {
    throw new ErrorDeNegocio(validacion.motivo);
  }
  return crearMovimientoDeCaja(sesion, { tipo, monto, referencia });
}

/** Retiro de efectivo con motivo; no pasa del efectivo disponible. */
export async function registrarRetiro(entrada: {
  sesionId: string;
  monto: number;
  motivo: string;
}): Promise<MovimientoDeCaja> {
  const motivo = entrada.motivo.trim();
  if (!motivo) {
    throw new ErrorDeNegocio("Escribe el motivo del retiro.");
  }
  return retirarEfectivo(entrada.sesionId, entrada.monto, "RETIRO", motivo);
}

/** Corte parcial: se lleva efectivo sin cerrar el turno; no pasa del efectivo disponible. */
export function registrarCorteParcial(entrada: {
  sesionId: string;
  monto: number;
}): Promise<MovimientoDeCaja> {
  return retirarEfectivo(
    entrada.sesionId,
    entrada.monto,
    "CORTE_PARCIAL",
    "Corte parcial",
  );
}

function validarConteo(conteo: ConteoDeEfectivo): void {
  const piezas = Object.values(conteo.piezas);
  if (piezas.some((cantidad) => !Number.isInteger(cantidad) || cantidad < 0)) {
    throw new ErrorDeNegocio("Las piezas contadas son enteras y no negativas.");
  }
  if (!Number.isFinite(conteo.dolares) || conteo.dolares < 0) {
    throw new ErrorDeNegocio("Los dólares contados no pueden ser negativos.");
  }
}

/** Corte final: compara lo contado contra lo esperado y cierra el turno. */
export async function cerrarCaja(entrada: {
  sesionId: string;
  conteo: ConteoDeEfectivo;
  notas?: string;
}): Promise<SesionDeCaja> {
  const sesion = await obtenerSesionAbierta(entrada.sesionId);
  validarConteo(entrada.conteo);
  const corte = corteFinal(
    sesion,
    await movimientosDeSesion(sesion.id),
    entrada.conteo,
    entrada.notas?.trim() || undefined,
  );
  const cerrada = await repoSesiones.actualizar(sesion.id, {
    estado: "CERRADA",
    cerradaEn: contextoDatos().ahora,
    corte,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoSesiones.coleccion,
    etiqueta: "Turnos de caja",
    entidadId: sesion.id,
    descripcion: `Corte final con diferencia de ${formatMoneda(corte.diferencia)}`,
  });
  return cerrada;
}

/** Alta o edición de una caja: nombre único en la sucursal, límite positivo y un usuario con una sola caja. */
export async function guardarCaja(
  datos: { nombre: string; usuarioId?: string; limiteDeEfectivo: number },
  id?: string,
): Promise<Caja> {
  const sucursalId = exigirSucursal();
  const nombre = datos.nombre.trim();
  if (!nombre) {
    throw new ErrorDeNegocio("Escribe el nombre de la caja.");
  }
  if (!Number.isFinite(datos.limiteDeEfectivo) || datos.limiteDeEfectivo <= 0) {
    throw new ErrorDeNegocio("El límite de efectivo debe ser mayor que cero.");
  }
  const actual = id === undefined ? undefined : await obtenerCaja(id);
  const sucursalDeLaCaja = actual?.sucursalId ?? sucursalId;
  const cajas = await repoCajas.listarTodas();
  const repetido = cajas.some(
    (caja) =>
      caja.id !== id &&
      caja.sucursalId === sucursalDeLaCaja &&
      normalizarBusqueda(caja.nombre) === normalizarBusqueda(nombre),
  );
  if (repetido) {
    throw new ErrorDeNegocio(`Ya hay una caja «${nombre}» en la sucursal.`);
  }
  if (datos.usuarioId !== undefined) {
    const usuario = (await repoUsuarios.listarTodas()).find(
      (u) => u.id === datos.usuarioId,
    );
    if (!usuario || !usuario.activo) {
      throw new ErrorDeNegocio("No se encontró a la persona asignada o está inactiva.");
    }
    if (usuario.sucursalId !== sucursalDeLaCaja) {
      throw new ErrorDeNegocio(`${usuario.nombre} es de otra sucursal.`);
    }
    const otra = cajas.find(
      (caja) => caja.id !== id && caja.usuarioId === datos.usuarioId,
    );
    if (otra) {
      throw new ErrorDeNegocio(`${usuario.nombre} ya tiene asignada la ${otra.nombre}.`);
    }
  }
  const limpios = {
    nombre,
    usuarioId: datos.usuarioId,
    limiteDeEfectivo: redondearCentavos(datos.limiteDeEfectivo),
  };
  if (actual) {
    return repoCajas.actualizar(actual.id, limpios);
  }
  return repoCajas.crear({ ...limpios, sucursalId });
}
