import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio, type DatosNuevos } from "@/nucleo/tipos";

import {
  esquemaDeCierre,
  esquemaDeNota,
  type CierreFormulario,
} from "../cierre/esquemas";
import { checklistDeCierre, pideComentario, puedeCerrarse } from "../dominio/cierre";
import { entradaDeMargen, margenProyectado } from "../dominio/proyeccion";
import type { CicloDeEngorda } from "../dominio/tipos";
import {
  repoCiclos,
  repoConsumos,
  repoListasDePrecio,
  repoPesajes,
} from "./repositorios";
import { cicloAbierto } from "./servicios";

/*
 * Escrituras del cierre de ciclo (decisiones 6 y 8 del sub-plan 19b):
 * resolver un ID duplicado, marcar la remisión y cerrar. Escriben con la
 * sucursal del ciclo, así funcionan también con «Todas». El cierre vuelve a
 * calcular el checklist: no confía en lo que vio la pantalla. No consultan
 * permisos: los aplica la pantalla con `usePermiso`.
 */

function actualizarEnSuSucursal(
  ciclo: CicloDeEngorda,
  cambios: Partial<DatosNuevos<CicloDeEngorda>>,
): Promise<CicloDeEngorda> {
  return conContextoDatos({ sucursalActivaId: ciclo.sucursalId }, () =>
    repoCiclos.actualizar(ciclo.id, cambios),
  );
}

/** Deja en cero los IDs duplicados de un ciclo abierto y guarda la nota que lo explica. */
export async function resolverIdDuplicado(
  cicloId: string,
  nota: string,
): Promise<CicloDeEngorda> {
  const ciclo = await cicloAbierto(cicloId);
  const validada = esquemaDeNota.safeParse(nota);
  if (!validada.success) {
    throw new ErrorDeNegocio(validada.error.issues[0].message);
  }
  return actualizarEnSuSucursal(ciclo, {
    idsDuplicados: 0,
    notaIdsDuplicados: validada.data,
  });
}

/** Marca recibida la remisión de un ciclo abierto. */
export async function marcarRemision(cicloId: string): Promise<CicloDeEngorda> {
  const ciclo = await cicloAbierto(cicloId);
  return actualizarEnSuSucursal(ciclo, { remisionRecibida: true });
}

export interface EntradaDeCierre extends CierreFormulario {
  cicloId: string;
}

/**
 * Cierra un ciclo abierto (decisión 8): sin puntos rojos, con comentario si
 * hay un ámbar, y con su margen real (el ingreso con las cabezas en rastro;
 * la compra y el alimento con las del ciclo). El ciclo queda `CERRADO`.
 */
export async function cerrarCiclo(entrada: EntradaDeCierre): Promise<CicloDeEngorda> {
  const { hoy, usuarioId } = contextoDatos();
  const ciclo = await cicloAbierto(entrada.cicloId);
  const validada = esquemaDeCierre(ciclo.cabezas).safeParse(entrada);
  if (!validada.success) {
    throw new ErrorDeNegocio(validada.error.issues[0].message);
  }
  const { cabezasEnRastro, pesoFinal, precioVenta, comentario } = validada.data;

  const [pesajes, consumos, listas] = await Promise.all([
    repoPesajes.listarTodas(),
    repoConsumos.listarTodas(),
    repoListasDePrecio.listarTodas(),
  ]);
  const checklist = checklistDeCierre(ciclo, pesajes, consumos, hoy, cabezasEnRastro);
  const permiso = puedeCerrarse(checklist);
  if (!permiso.puede) {
    throw new ErrorDeNegocio(permiso.motivo);
  }
  if (pideComentario(checklist) && !comentario) {
    throw new ErrorDeNegocio(
      "Un punto en ámbar pide explicar el cierre en el comentario.",
    );
  }
  const base = entradaDeMargen(ciclo, pesajes, consumos, listas, hoy);
  if (!base) {
    throw new ErrorDeNegocio("Faltan listas de precio vigentes para calcular el margen.");
  }
  const { margen } = margenProyectado({
    ...base,
    pesoFinal,
    precioVenta,
    cabezasVendidas: cabezasEnRastro,
  });
  return actualizarEnSuSucursal(ciclo, {
    estado: "CERRADO",
    cierre: {
      fecha: hoy,
      cabezasEnRastro,
      pesoFinal,
      precioVentaPorKilo: precioVenta,
      margenReal: margen,
      ...(comentario ? { comentario } : {}),
      usuarioId,
    },
  });
}
