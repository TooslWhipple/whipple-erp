import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad } from "@/nucleo/formato";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  LARGO_MINIMO_DE_NOTA,
  tipoDeRespuesta,
  type EncuestaDeSatisfaccion,
} from "../dominio/encuestas";
import { repoEncuestas } from "./repositorios";

/**
 * Anota el seguimiento de un detractor (decisión 8 del sub-plan 18b). Escribe
 * con la sucursal de la encuesta, así funciona también con «Todas». El permiso
 * lo aplica la pantalla.
 */
export async function darSeguimiento(
  encuestaId: string,
  nota: string,
): Promise<EncuestaDeSatisfaccion> {
  const encuesta = await repoEncuestas.obtener(encuestaId);
  if (!encuesta) {
    throw new ErrorDeNegocio("No se encontró la encuesta.");
  }
  if (tipoDeRespuesta(encuesta.calificacion) !== "DETRACTOR") {
    throw new ErrorDeNegocio("Solo se da seguimiento a un detractor.");
  }
  if (encuesta.seguimiento) {
    throw new ErrorDeNegocio("Esta encuesta ya tiene seguimiento.");
  }
  const limpia = nota.trim();
  if (limpia.length < LARGO_MINIMO_DE_NOTA) {
    throw new ErrorDeNegocio(
      `Escribe una nota de al menos ${formatCantidad(LARGO_MINIMO_DE_NOTA, "letra", "letras")}.`,
    );
  }
  const { usuarioId, ahora } = contextoDatos();
  return conContextoDatos({ sucursalActivaId: encuesta.sucursalId }, () =>
    repoEncuestas.actualizar(encuesta.id, {
      seguimiento: { nota: limpia, usuarioId, momento: ahora },
    }),
  );
}
