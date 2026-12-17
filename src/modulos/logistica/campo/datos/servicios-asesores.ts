import {
  cerrarDia,
  registrarCobroConTicket,
  repoCuentasPorCobrar,
  validarCobro,
  type CierreDiario,
  type EntradaCierre,
  type EntradaCobroMultiforma,
  type Pago,
  type TicketDeCobro,
} from "@/modulos/finanzas";
import { crearPedido, type EntradaPedido, type Pedido } from "@/modulos/ventas";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { formatFecha } from "@/nucleo/formato";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { RutaDeReparto } from "../../dominio/tipos";
import { repoRutas } from "../../datos/repositorios";
import { resolverParada } from "../../datos/servicios";
import type { AccionDeCampo, AccionEnCola } from "../dominio/asesores";
import { repoColaDeCampo } from "./repositorios";

/*
 * App de asesores con captura sin señal (decisiones 10 y 11 del sub-plan 11b;
 * la cola es diseño propio, por validar con Allan). Con la ruta «sin señal»,
 * pedido, cobro, cierre y visita se guardan en la cola con la entrada literal
 * del servicio; al sincronizar se corren con esos mismos servicios. Sin
 * señal no se ejecuta nada. Los servicios no revisan permisos: quién opera lo
 * decide la pantalla.
 */

export type ResultadoDeCampo<T> =
  { encolada: false; resultado: T } | { encolada: true; accion: AccionEnCola };

async function rutaDeVisitas(rutaId: string): Promise<RutaDeReparto> {
  const ruta = await repoRutas.obtener(rutaId);
  if (!ruta) {
    throw new ErrorDeNegocio(
      "No se encontró la ruta. Puede que alguien la haya eliminado.",
    );
  }
  if (ruta.tipo !== "VISITAS") {
    throw new ErrorDeNegocio("La app de asesores trabaja sobre una ruta de visitas.");
  }
  return ruta;
}

/** Enciende o apaga «sin señal» en la ruta de visitas. */
export async function fijarSinSenal(
  rutaId: string,
  sinSenal: boolean,
): Promise<RutaDeReparto> {
  const ruta = await rutaDeVisitas(rutaId);
  return repoRutas.actualizar(ruta.id, { sinSenal });
}

async function encolar(
  ruta: RutaDeReparto,
  accion: AccionDeCampo,
): Promise<AccionEnCola> {
  return repoColaDeCampo.crear({
    sucursalId: ruta.sucursalId,
    usuarioId: contextoDatos().usuarioId,
    accion,
    estado: "PENDIENTE",
  });
}

/** Sin señal la encola; con señal la corre al momento. */
async function enRuta<T>(
  rutaId: string,
  accion: AccionDeCampo,
  ejecutar: () => Promise<T>,
): Promise<ResultadoDeCampo<T>> {
  const ruta = await rutaDeVisitas(rutaId);
  if (ruta.sinSenal) {
    return { encolada: true, accion: await encolar(ruta, accion) };
  }
  return { encolada: false, resultado: await ejecutar() };
}

export function levantarPedido(
  rutaId: string,
  entrada: EntradaPedido,
): Promise<ResultadoDeCampo<Pedido>> {
  return enRuta(rutaId, { tipo: "PEDIDO", entrada }, () => crearPedido(entrada));
}

/**
 * El cobro se valida con la regla de finanzas también antes de encolarlo: sin
 * señal no se guarda un cobro que de todos modos fallaría.
 */
export async function cobrarEnRuta(
  rutaId: string,
  entrada: EntradaCobroMultiforma,
): Promise<ResultadoDeCampo<{ pago: Pago; ticket: TicketDeCobro }>> {
  const cuenta = await repoCuentasPorCobrar.obtener(entrada.cuentaId);
  if (!cuenta || cuenta.cancelada) {
    throw new ErrorDeNegocio("No se encontró la cuenta por cobrar o está cancelada.");
  }
  const validacion = validarCobro(
    entrada.forma,
    entrada.monto,
    cuenta.saldo,
    entrada.datos,
  );
  if (!validacion.valido) {
    throw new ErrorDeNegocio(validacion.motivo);
  }
  return enRuta(rutaId, { tipo: "COBRO", entrada }, () =>
    registrarCobroConTicket(entrada),
  );
}

export function enviarCierre(
  rutaId: string,
  entrada: EntradaCierre,
): Promise<ResultadoDeCampo<CierreDiario>> {
  return enRuta(rutaId, { tipo: "CIERRE", entrada }, () => cerrarDia(entrada));
}

export function visitarEnRuta(
  rutaId: string,
  paradaId: string,
): Promise<ResultadoDeCampo<RutaDeReparto>> {
  return enRuta(rutaId, { tipo: "VISITA", rutaId, paradaId }, () =>
    resolverParada(rutaId, paradaId, "VISITADA"),
  );
}

/** Las acciones del usuario del contexto, en el orden en que se guardaron. */
export async function colaDelUsuario(): Promise<AccionEnCola[]> {
  const { usuarioId } = contextoDatos();
  return (await repoColaDeCampo.listarTodas()).filter((a) => a.usuarioId === usuarioId);
}

/** Corre una acción con su servicio y devuelve el texto de su resultado. */
async function ejecutarAccion(accion: AccionDeCampo): Promise<string> {
  switch (accion.tipo) {
    case "PEDIDO":
      return `Pedido ${(await crearPedido(accion.entrada)).folio}`;
    case "COBRO":
      return `Ticket ${(await registrarCobroConTicket(accion.entrada)).ticket.folio}`;
    case "CIERRE":
      return `Cierre del ${formatFecha((await cerrarDia(accion.entrada)).fecha)}`;
    case "VISITA":
      return `Visita registrada en ${(await resolverParada(accion.rutaId, accion.paradaId, "VISITADA")).folio}`;
  }
}

function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : "No se pudo sincronizar.";
}

async function correrPendientes(): Promise<{ sincronizadas: number; fallidas: number }> {
  const pendientes = (await colaDelUsuario()).filter((a) => a.estado === "PENDIENTE");
  let sincronizadas = 0;
  let fallidas = 0;
  for (const fila of pendientes) {
    try {
      const resultado = await conContextoDatos(
        { sucursalActivaId: fila.sucursalId },
        () => ejecutarAccion(fila.accion),
      );
      await conContextoDatos({ sucursalActivaId: fila.sucursalId }, () =>
        repoColaDeCampo.actualizar(fila.id, {
          estado: "SINCRONIZADA",
          resultado,
          error: undefined,
          sincronizadoEn: contextoDatos().ahora,
        }),
      );
      sincronizadas += 1;
    } catch (error) {
      await conContextoDatos({ sucursalActivaId: fila.sucursalId }, () =>
        repoColaDeCampo.actualizar(fila.id, {
          estado: "FALLIDA",
          error: mensajeDeError(error),
          sincronizadoEn: contextoDatos().ahora,
        }),
      );
      fallidas += 1;
    }
  }
  return { sincronizadas, fallidas };
}

/** Las sincronizaciones van en fila: dos llamadas a la vez no corren dos veces una acción. */
let sincronizacionEnCurso: Promise<unknown> = Promise.resolve();

/**
 * Corre las acciones pendientes del usuario en el orden en que se guardaron.
 * Cada una queda sincronizada con su resultado o fallida con su error; una
 * falla no detiene las demás.
 */
export function sincronizarCola(): Promise<{ sincronizadas: number; fallidas: number }> {
  const corrida = sincronizacionEnCurso.then(correrPendientes, correrPendientes);
  sincronizacionEnCurso = corrida;
  return corrida;
}

/** Vuelve a la cola una acción fallida del usuario. */
export async function reintentarAccion(id: string): Promise<AccionEnCola> {
  const fila = (await colaDelUsuario()).find((a) => a.id === id);
  if (!fila) {
    throw new ErrorDeNegocio("No se encontró la acción en tu cola.");
  }
  if (fila.estado !== "FALLIDA") {
    throw new ErrorDeNegocio("Solo se reintenta una acción que falló.");
  }
  return conContextoDatos({ sucursalActivaId: fila.sucursalId }, () =>
    repoColaDeCampo.actualizar(fila.id, { estado: "PENDIENTE", error: undefined }),
  );
}
