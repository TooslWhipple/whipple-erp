import { repoProductos } from "@/modulos/catalogos";
import { precioDeReferencia } from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import {
  licitacionDeOportunidad,
  nuevasDelEscaneo,
  resumenPorPortal,
} from "../dominio/escaneo";
import {
  errorDeDecision,
  prePropuestaAjustada,
  type AccionDeLicitacion,
  type CambiosDePrePropuesta,
  type EscaneoDeLicitaciones,
  type LicitacionDeVenta,
  type PartidaDePrepropuesta,
} from "../dominio/licitaciones-de-venta";
import {
  repoDecisionesDeLicitacion,
  repoEscaneosDeLicitaciones,
  repoLicitacionesDeVenta,
} from "./repositorios-venta";

/*
 * Servicios de las licitaciones de venta (sub-plan 13b del catálogo 88). La
 * IA solo sugiere: cada decisión la toma una persona y queda en la bitácora
 * con su usuario (decisión 5). La bitácora de cambios la escribe cada
 * repositorio con su `describir`.
 */

/** Lo que acompaña a una decisión: la nota (el motivo, al descartar) y los cambios de un ajuste. */
export interface DatosDeDecision {
  nota?: string;
  cambios?: CambiosDePrePropuesta;
}

/** Los cambios que la acción deja en la licitación. */
function cambiosDeLaAccion(
  licitacion: LicitacionDeVenta,
  accion: AccionDeLicitacion,
  datos: DatosDeDecision,
): Partial<LicitacionDeVenta> {
  switch (accion) {
    case "VALIDAR":
      return { estado: "VALIDADA" };
    case "DESCARTAR":
      return { estado: "DESCARTADA", motivoDeDescarte: datos.nota?.trim() };
    case "AJUSTAR": {
      if (!datos.cambios) throw new ErrorDeNegocio("Indica los cambios del ajuste.");
      const ajuste = prePropuestaAjustada(licitacion.prePropuesta, datos.cambios);
      if (!ajuste.ok) throw new ErrorDeNegocio(ajuste.error);
      return { prePropuesta: ajuste.prePropuesta };
    }
  }
}

/**
 * Valida, ajusta o descarta una licitación por validar y deja la decisión en
 * la bitácora: validar la deja «Validada» (la propuesta formal la firma
 * Comercial, fuera del sistema), ajustar cambia la pre-propuesta sin cambiar
 * el estado y descartar guarda el motivo.
 */
export async function decidirLicitacion(
  id: string,
  accion: AccionDeLicitacion,
  datos: DatosDeDecision = {},
): Promise<LicitacionDeVenta> {
  const licitacion = await repoLicitacionesDeVenta.obtener(id);
  if (!licitacion) throw new ErrorDeNegocio("No se encontró la licitación.");
  const { hoy, ahora, usuarioId } = contextoDatos();
  const nota = accion === "AJUSTAR" ? datos.cambios?.notaDeAjuste : datos.nota;
  const error = errorDeDecision(licitacion, accion, nota, hoy);
  if (error) throw new ErrorDeNegocio(error);

  const actualizada = await repoLicitacionesDeVenta.actualizar(
    id,
    cambiosDeLaAccion(licitacion, accion, datos),
  );
  const notaLimpia = nota?.trim();
  await repoDecisionesDeLicitacion.crear({
    licitacionId: id,
    accion,
    usuarioId,
    fecha: ahora,
    ...(notaLimpia ? { nota: notaLimpia } : {}),
  });
  return actualizada;
}

export interface ResultadoDeEscaneo {
  escaneo: EscaneoDeLicitaciones;
  creadas: LicitacionDeVenta[];
  /** Ya había un escaneo de ese día: no se creó nada. */
  yaEscaneado: boolean;
}

/**
 * Escaneo simulado de los ocho portales (decisión 3). Idempotente por fecha:
 * si ya hay un escaneo de `hoy` devuelve ese sin crear nada; si no, crea de
 * una a tres licitaciones con las oportunidades menos usadas y el escaneo con
 * su resumen por portal.
 */
export async function escanearLicitaciones(hoy: FechaISO): Promise<ResultadoDeEscaneo> {
  const escaneos = await repoEscaneosDeLicitaciones.listarTodas();
  const deHoy = escaneos.find((e) => e.fecha === hoy);
  if (deHoy) return { escaneo: deHoy, creadas: [], yaEscaneado: true };

  const [licitaciones, productos] = await Promise.all([
    repoLicitacionesDeVenta.listarTodas(),
    repoProductos.listarTodas(),
  ]);
  const usos = new Map<string, number>();
  for (const licitacion of licitaciones) {
    usos.set(licitacion.origenId, (usos.get(licitacion.origenId) ?? 0) + 1);
  }
  const folios = licitaciones.map((l) => l.folio);
  const creadas: LicitacionDeVenta[] = [];
  for (const oportunidad of nuevasDelEscaneo(hoy, usos)) {
    const folio = siguienteFolio("LV", folios, anioDe(hoy));
    folios.push(folio);
    creadas.push(
      await repoLicitacionesDeVenta.crear({
        ...licitacionDeOportunidad(oportunidad, hoy, productos),
        folio,
      }),
    );
  }
  const escaneo = await repoEscaneosDeLicitaciones.crear({
    fecha: hoy,
    porPortal: resumenPorPortal(creadas),
    nuevas: creadas.length,
  });
  return { escaneo, creadas, yaEscaneado: false };
}

/**
 * Precio de referencia por producto de las partidas, con la regla del
 * cotizador (decisión 7): sin el cotizador prendido no se calcula nada y
 * devuelve `null` (una consulta no puede resolver en `undefined`). Un
 * producto que ya no existe queda sin precio.
 */
export async function preciosDeReferencia(
  partidas: readonly PartidaDePrepropuesta[],
): Promise<Map<string, number> | null> {
  if (!(await solucionPrendida("cotizador"))) return null;
  const productos = await repoProductos.listarTodas();
  const precios = new Map<string, number>();
  for (const partida of partidas) {
    const producto = productos.find((p) => p.id === partida.productoId);
    if (producto) precios.set(producto.id, precioDeReferencia(producto));
  }
  return precios;
}
