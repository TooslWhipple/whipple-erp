import { repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { crearOrden, repoCentros } from "@/modulos/mantenimiento";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoLocales, repoPlazas } from "../../datos/repositorios";
import {
  ETIQUETA_CANAL_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  categoriaDeCaso,
  errorDeTransicion,
  esCentroDePlaza,
  puedeEscalar,
} from "../dominio/casos";
import type {
  CanalDeCaso,
  CasoDeServicio,
  EstatusDeCaso,
  PrioridadDeCaso,
  TipoDeCaso,
} from "../dominio/tipos";
import { repoCasosDeServicio } from "./repositorios";

/*
 * Servicio a clientes (decisiones 10 a 12 del sub-plan 12). Todo caso vive en
 * la sucursal de su plaza: abrirlo, atenderlo y escalarlo corre con el contexto
 * de datos fijado a ella, porque quien reporta (el portal del 12b) o quien
 * atiende puede tener otra sucursal activa, o «Todas».
 */

const PREFIJO_FOLIO_CASO = "CAS";
const ETIQUETA_COLECCION = "Casos de servicio";

export interface EntradaDeCaso {
  clienteId: string;
  plazaId: string;
  localId?: string;
  tipo: TipoDeCaso;
  descripcion: string;
  canal: CanalDeCaso;
  prioridad?: PrioridadDeCaso;
  cuentaId?: string;
}

async function casoDe(casoId: string): Promise<CasoDeServicio> {
  const caso = (await repoCasosDeServicio.listarTodas()).find((c) => c.id === casoId);
  if (!caso) throw new ErrorDeNegocio("No se encontró el caso.");
  return caso;
}

function enSucursalDe<T>(sucursalId: string, fn: () => Promise<T>): Promise<T> {
  return conContextoDatos({ sucursalActivaId: sucursalId }, fn);
}

function evento(texto: string) {
  const { ahora, usuarioId } = contextoDatos();
  return { momento: ahora, usuarioId, texto };
}

async function eventoDeEstado(caso: CasoDeServicio, descripcion: string): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoCasosDeServicio.coleccion,
    etiqueta: ETIQUETA_COLECCION,
    entidadId: caso.id,
    descripcion: `${caso.folio}: ${descripcion}`,
  });
}

/** Pasa el caso a `destino` si el ciclo lo permite; si no, lo rechaza con el motivo. */
function exigirTransicion(
  caso: CasoDeServicio,
  destino: EstatusDeCaso,
  calificacion?: number,
): void {
  const error = errorDeTransicion(caso, destino, calificacion);
  if (error) throw new ErrorDeNegocio(error);
}

/** Valida la cuenta de una aclaración de factura: existe, es del locatario y solo en ese tipo. */
async function validarCuenta(entrada: EntradaDeCaso): Promise<void> {
  if (entrada.cuentaId === undefined) return;
  if (entrada.tipo !== "ACLARACION_FACTURA") {
    throw new ErrorDeNegocio("Solo una aclaración de factura se liga a una cuenta.");
  }
  const cuenta = (await repoCuentasPorCobrar.listarTodas()).find(
    (c) => c.id === entrada.cuentaId,
  );
  if (!cuenta) throw new ErrorDeNegocio("No se encontró la cuenta por cobrar.");
  if (cuenta.clienteId !== entrada.clienteId) {
    throw new ErrorDeNegocio(`La cuenta ${cuenta.folio} no es de este locatario.`);
  }
}

/**
 * Abre un caso `RECIBIDO` en la sucursal de la plaza, con folio CAS-AAAA-NNNN
 * y prioridad media si no se da. No exige permiso: lo usa también el portal
 * del cliente (12b).
 */
export async function abrirCaso(entrada: EntradaDeCaso): Promise<CasoDeServicio> {
  const descripcion = entrada.descripcion.trim();
  if (!descripcion) throw new ErrorDeNegocio("Describe el caso.");
  const plaza = (await repoPlazas.listarTodas()).find((p) => p.id === entrada.plazaId);
  if (!plaza) throw new ErrorDeNegocio("No se encontró la plaza.");
  if (entrada.localId !== undefined) {
    const local = (await repoLocales.listarTodas()).find((l) => l.id === entrada.localId);
    if (!local || local.plazaId !== plaza.id) {
      throw new ErrorDeNegocio("El local no es de la plaza elegida.");
    }
  }
  if (!(await repoClientes.listarTodas()).some((c) => c.id === entrada.clienteId)) {
    throw new ErrorDeNegocio("No se encontró el locatario.");
  }
  await validarCuenta(entrada);

  return enSucursalDe(plaza.sucursalId, async () => {
    const { ahora, hoy } = contextoDatos();
    const folios = (await repoCasosDeServicio.listar()).map((c) => c.folio);
    return repoCasosDeServicio.crear({
      folio: siguienteFolio(PREFIJO_FOLIO_CASO, folios, anioDe(hoy)),
      plazaId: plaza.id,
      ...(entrada.localId === undefined ? {} : { localId: entrada.localId }),
      clienteId: entrada.clienteId,
      tipo: entrada.tipo,
      prioridad: entrada.prioridad ?? "MEDIA",
      canal: entrada.canal,
      estatus: "RECIBIDO",
      descripcion,
      abiertoEl: ahora,
      ...(entrada.cuentaId === undefined ? {} : { cuentaId: entrada.cuentaId }),
      bitacora: [
        evento(
          `Caso registrado (${ETIQUETA_CANAL_DE_CASO[entrada.canal].toLowerCase()}).`,
        ),
      ],
    });
  });
}

/**
 * Responde al locatario. La primera respuesta fija la meta y pasa el caso de
 * recibido a en atención; las siguientes solo quedan en la bitácora.
 */
export async function responderCaso(
  casoId: string,
  texto: string,
): Promise<CasoDeServicio> {
  const respuesta = texto.trim();
  if (!respuesta) throw new ErrorDeNegocio("Escribe la respuesta al locatario.");
  const caso = await casoDe(casoId);
  if (caso.estatus !== "RECIBIDO" && caso.estatus !== "EN_ATENCION") {
    throw new ErrorDeNegocio(`El caso ${caso.folio} ya no está abierto.`);
  }
  return enSucursalDe(caso.sucursalId, async () => {
    const primera = caso.primeraRespuestaEl === undefined;
    const actualizado = await repoCasosDeServicio.actualizar(caso.id, {
      estatus: "EN_ATENCION",
      ...(primera ? { primeraRespuestaEl: contextoDatos().ahora } : {}),
      bitacora: [...caso.bitacora, evento(`Respuesta al locatario: ${respuesta}`)],
    });
    if (primera) await eventoDeEstado(actualizado, "en atención");
    return actualizado;
  });
}

/** Marca el caso resuelto; solo desde en atención. */
export async function resolverCaso(
  casoId: string,
  texto?: string,
): Promise<CasoDeServicio> {
  const caso = await casoDe(casoId);
  exigirTransicion(caso, "RESUELTO");
  const nota = texto?.trim();
  return enSucursalDe(caso.sucursalId, async () => {
    const actualizado = await repoCasosDeServicio.actualizar(caso.id, {
      estatus: "RESUELTO",
      resueltoEl: contextoDatos().ahora,
      bitacora: [
        ...caso.bitacora,
        evento(nota ? `Caso resuelto: ${nota}` : "Caso resuelto."),
      ],
    });
    await eventoDeEstado(actualizado, "resuelto");
    return actualizado;
  });
}

/** Cierra un caso resuelto con la calificación del locatario (entero de 1 a 5). */
export async function cerrarCaso(
  casoId: string,
  calificacion: number,
): Promise<CasoDeServicio> {
  const caso = await casoDe(casoId);
  exigirTransicion(caso, "CERRADO", calificacion);
  return enSucursalDe(caso.sucursalId, async () => {
    const actualizado = await repoCasosDeServicio.actualizar(caso.id, {
      estatus: "CERRADO",
      cerradoEl: contextoDatos().ahora,
      calificacion,
      bitacora: [
        ...caso.bitacora,
        evento(`Caso cerrado con calificación ${calificacion} de 5.`),
      ],
    });
    await eventoDeEstado(actualizado, `cerrado con calificación ${calificacion}`);
    return actualizado;
  });
}

function motivoParaNoEscalar(caso: CasoDeServicio): string {
  if (caso.ordenId) return `El caso ${caso.folio} ya se escaló a mantenimiento.`;
  if (caso.estatus === "CERRADO") {
    return `El caso ${caso.folio} está cerrado: ya no se escala.`;
  }
  return `Un caso de ${ETIQUETA_TIPO_DE_CASO[caso.tipo].toLowerCase()} no se escala a mantenimiento: solo fallas, fugas y daños.`;
}

/**
 * Escala una falla, fuga o daño a una orden correctiva de mantenimiento, de
 * hoy y con costo estimado 0, en el centro `INMUEBLE` de la plaza (lo crea si
 * no existe). Un centro sin presupuesto nunca pide sobregiro.
 */
export async function escalarAMantenimiento(casoId: string): Promise<CasoDeServicio> {
  const caso = await casoDe(casoId);
  const categoria = puedeEscalar(caso) ? categoriaDeCaso(caso.tipo) : undefined;
  if (categoria === undefined) throw new ErrorDeNegocio(motivoParaNoEscalar(caso));
  const plaza = (await repoPlazas.listarTodas()).find((p) => p.id === caso.plazaId);
  if (!plaza) throw new ErrorDeNegocio("No se encontró la plaza del caso.");
  const local =
    caso.localId === undefined
      ? undefined
      : (await repoLocales.listarTodas()).find((l) => l.id === caso.localId);

  return enSucursalDe(caso.sucursalId, async () => {
    const centro =
      (await repoCentros.listar()).find((c) => esCentroDePlaza(c, plaza.id)) ??
      (await repoCentros.crear({
        nombre: plaza.nombre,
        tipo: "INMUEBLE",
        referencia: { modulo: "inmuebles", id: plaza.id },
      }));
    const orden = await crearOrden({
      centroId: centro.id,
      equipo: local ? `Local ${local.codigo} · ${plaza.nombre}` : plaza.nombre,
      titulo: `${ETIQUETA_TIPO_DE_CASO[caso.tipo]} · caso ${caso.folio}`,
      descripcion: caso.descripcion,
      tipo: "CORRECTIVO",
      categoria,
      fechaProgramada: contextoDatos().hoy,
      costoEstimado: 0,
    });
    const actualizado = await repoCasosDeServicio.actualizar(caso.id, {
      ordenId: orden.id,
      bitacora: [...caso.bitacora, evento(`Escalado a mantenimiento ${orden.folio}.`)],
    });
    await eventoDeEstado(actualizado, `escalado a la orden ${orden.folio}`);
    return actualizado;
  });
}
