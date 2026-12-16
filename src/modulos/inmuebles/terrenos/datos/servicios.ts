import { repoClientes } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  ETIQUETA_ETAPA,
  errorDeAvance,
  errorDeDesarrollo,
  etapaVecina,
} from "../dominio/desarrollos";
import {
  ETIQUETA_ESTADO_LOTE,
  cambiosDeAccion,
  errorDeAccion,
  errorDeLotificacion,
  lotesDeLotificacion,
  lotesReemplazados,
  type AccionConDatos,
  type ParametrosLotificacion,
} from "../dominio/lotes";
import type { Desarrollo, Hito, Lote, TipoDocumentoLote } from "../dominio/tipos";
import { repoDesarrollos, repoLotes } from "./repositorios";

const NO_ENCONTRADO = "No se encontró el registro. Puede que alguien lo haya eliminado.";

async function desarrolloDe(id: string): Promise<Desarrollo> {
  const desarrollo = await repoDesarrollos.obtener(id);
  if (!desarrollo) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (desarrollo)`);
  return desarrollo;
}

async function loteDe(id: string): Promise<Lote> {
  const lote = await repoLotes.obtener(id);
  if (!lote) throw new ErrorDeNegocio(`${NO_ENCONTRADO} (lote)`);
  return lote;
}

/* ------------------------------------------------------------ Desarrollos */

/** Lo que se captura en el diálogo de un desarrollo; etapa, avance e hitos se operan aparte. */
export type EntradaDesarrollo = Pick<
  Desarrollo,
  | "nombre"
  | "ciudad"
  | "inicio"
  | "fechaObjetivo"
  | "responsableId"
  | "areaM2"
  | "costoAdquisicion"
  | "proyectoId"
>;

async function entradaValida(entrada: EntradaDesarrollo): Promise<EntradaDesarrollo> {
  const error = errorDeDesarrollo(entrada);
  if (error) throw new ErrorDeNegocio(error);
  if (!entrada.ciudad.trim()) throw new ErrorDeNegocio("Escribe la ciudad.");
  if (!(await repoUsuarios.obtener(entrada.responsableId))) {
    throw new ErrorDeNegocio("Elige el responsable.");
  }
  if (entrada.proyectoId && !(await repoProyectos.obtener(entrada.proyectoId))) {
    throw new ErrorDeNegocio("El proyecto elegido no está en la sucursal.");
  }
  return {
    ...entrada,
    nombre: entrada.nombre.trim(),
    ciudad: entrada.ciudad.trim(),
    proyectoId: entrada.proyectoId || undefined,
  };
}

/** Da de alta un desarrollo en prospección, sin avance ni hitos. */
export async function crearDesarrollo(entrada: EntradaDesarrollo): Promise<Desarrollo> {
  return repoDesarrollos.crear({
    ...(await entradaValida(entrada)),
    etapa: "PROSPECCION",
    avancePct: 0,
    hitos: [],
  });
}

export async function editarDesarrollo(
  id: string,
  entrada: EntradaDesarrollo,
): Promise<Desarrollo> {
  await desarrolloDe(id);
  return repoDesarrollos.actualizar(id, await entradaValida(entrada));
}

/** Mueve el desarrollo a la etapa siguiente o a la anterior; el avance no se reinicia. */
export async function moverEtapa(id: string, direccion: 1 | -1): Promise<Desarrollo> {
  const desarrollo = await desarrolloDe(id);
  const etapa = etapaVecina(desarrollo.etapa, direccion);
  if (!etapa) {
    throw new ErrorDeNegocio(
      `El desarrollo ya está en ${ETIQUETA_ETAPA[desarrollo.etapa].toLowerCase()}: no hay otra etapa hacia allá.`,
    );
  }
  const movido = await repoDesarrollos.actualizar(id, { etapa });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoDesarrollos.coleccion,
    etiqueta: "Desarrollos",
    entidadId: id,
    descripcion: `${desarrollo.nombre} pasa de ${ETIQUETA_ETAPA[desarrollo.etapa].toLowerCase()} a ${ETIQUETA_ETAPA[etapa].toLowerCase()}`,
  });
  return movido;
}

export async function actualizarAvance(
  id: string,
  avancePct: number,
): Promise<Desarrollo> {
  await desarrolloDe(id);
  const error = errorDeAvance(avancePct);
  if (error) throw new ErrorDeNegocio(error);
  return repoDesarrollos.actualizar(id, { avancePct });
}

export async function agregarHito(
  id: string,
  hito: Pick<Hito, "titulo" | "fecha">,
): Promise<Desarrollo> {
  const desarrollo = await desarrolloDe(id);
  const titulo = hito.titulo.trim();
  if (!titulo) throw new ErrorDeNegocio("Escribe el hito.");
  if (!hito.fecha) throw new ErrorDeNegocio("Elige la fecha del hito.");
  const numeros = desarrollo.hitos.map((h) => Number(h.id.split("-h").at(-1)) || 0);
  const nuevo: Hito = {
    id: `${id}-h${Math.max(0, ...numeros) + 1}`,
    titulo,
    fecha: hito.fecha,
    cumplido: false,
  };
  return repoDesarrollos.actualizar(id, {
    hitos: [...desarrollo.hitos, nuevo].toSorted((a, b) =>
      a.fecha.localeCompare(b.fecha),
    ),
  });
}

export async function alternarHito(id: string, hitoId: string): Promise<Desarrollo> {
  const desarrollo = await desarrolloDe(id);
  if (!desarrollo.hitos.some((h) => h.id === hitoId)) {
    throw new ErrorDeNegocio(`${NO_ENCONTRADO} (hito)`);
  }
  return repoDesarrollos.actualizar(id, {
    hitos: desarrollo.hitos.map((h) =>
      h.id === hitoId ? { ...h, cumplido: !h.cumplido } : h,
    ),
  });
}

export async function quitarHito(id: string, hitoId: string): Promise<Desarrollo> {
  const desarrollo = await desarrolloDe(id);
  return repoDesarrollos.actualizar(id, {
    hitos: desarrollo.hitos.filter((h) => h.id !== hitoId),
  });
}

/**
 * Lotifica el desarrollo (decisión 16): reemplaza las manzanas indicadas,
 * solo si no tienen lotes apartados, vendidos ni escriturados, y sin pasar de
 * 300 lotes en la colección.
 */
export async function lotificar(
  desarrolloId: string,
  parametros: ParametrosLotificacion,
): Promise<Lote[]> {
  const desarrollo = await desarrolloDe(desarrolloId);
  const todos = await repoLotes.listarTodas();
  const delDesarrollo = todos.filter((l) => l.desarrolloId === desarrolloId);
  const error = errorDeLotificacion(parametros, delDesarrollo, todos.length);
  if (error) throw new ErrorDeNegocio(error);
  for (const lote of lotesReemplazados(parametros, delDesarrollo)) {
    await repoLotes.eliminar(lote.id);
  }
  const { usuarioId, ahora } = contextoDatos();
  const creados: Lote[] = [];
  for (const nuevo of lotesDeLotificacion(desarrollo, parametros, {
    usuarioId,
    momento: ahora,
  })) {
    creados.push(await repoLotes.crear(nuevo));
  }
  return creados;
}

/* ------------------------------------------------------------------- Lotes */

/**
 * Aparta, vende, escritura o libera un lote (decisión 16). Apartar exige un
 * cliente, un vendedor y una vigencia que no haya pasado.
 */
export async function operarLote(loteId: string, accion: AccionConDatos): Promise<Lote> {
  const lote = await loteDe(loteId);
  const desarrollo = await desarrolloDe(lote.desarrolloId);
  const { hoy, ahora, usuarioId } = contextoDatos();
  const error = errorDeAccion(lote, accion.tipo, desarrollo, hoy);
  if (error) throw new ErrorDeNegocio(error);
  if (accion.tipo === "APARTAR") {
    if (!(await repoClientes.obtener(accion.apartado.clienteId))) {
      throw new ErrorDeNegocio("Elige el cliente del apartado.");
    }
    if (!(await repoUsuarios.obtener(accion.apartado.vendedorId))) {
      throw new ErrorDeNegocio("Elige el vendedor del apartado.");
    }
    if (!accion.apartado.apartadoHasta || accion.apartado.apartadoHasta < hoy) {
      throw new ErrorDeNegocio("El apartado debe vencer hoy o después.");
    }
  }
  const actualizado = await repoLotes.actualizar(
    loteId,
    cambiosDeAccion(lote, accion, { usuarioId, momento: ahora }),
  );
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoLotes.coleccion,
    etiqueta: "Lotes",
    entidadId: loteId,
    descripcion: `Lote ${lote.clave} de ${desarrollo.nombre} pasa a ${ETIQUETA_ESTADO_LOTE[actualizado.estado].toLowerCase()}`,
  });
  return actualizado;
}

/** Marca un documento del expediente del lote como entregado hoy, con su archivo si lo hay. */
export async function entregarDocumentoLote(
  loteId: string,
  tipo: TipoDocumentoLote,
  adjunto?: ArchivoAdjunto,
): Promise<Lote> {
  const lote = await loteDe(loteId);
  return repoLotes.actualizar(loteId, {
    expediente: [
      ...lote.expediente.filter((d) => d.tipo !== tipo),
      { tipo, entregadoEl: contextoDatos().hoy, ...(adjunto ? { adjunto } : {}) },
    ],
  });
}

export async function quitarDocumentoLote(
  loteId: string,
  tipo: TipoDocumentoLote,
): Promise<Lote> {
  const lote = await loteDe(loteId);
  return repoLotes.actualizar(loteId, {
    expediente: lote.expediente.filter((d) => d.tipo !== tipo),
  });
}
