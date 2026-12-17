import { repoProductos } from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import type { TipoDeVenta } from "../dominio/descuentos";
import {
  ETIQUETA_ESTADO_DE_PROMOCION,
  departamentoDeProducto,
  errorDePromocion,
  estadoDePromocion,
  promocionesAplicables,
  type Promocion,
} from "../dominio/promociones";
import { repoPromociones } from "./repositorios-promociones-y-puntos";

/*
 * Alta, edición y baja de promociones, y la prueba de cuál gana para un
 * producto (sub-plan 13 del catálogo 88, decisiones 12 a 14). No consultan
 * permisos: los aplica la pantalla.
 */

export type EntradaPromocion = Omit<Promocion, "id" | "creadoEn" | "actualizadoEn">;

function sinRepetir(lista: readonly string[]): string[] {
  return [...new Set(lista)];
}

/** Crea o edita una promoción: valida, quita repetidos y un fin vacío es «sin fin». */
export async function guardarPromocion(
  entrada: EntradaPromocion,
  id?: string,
): Promise<Promocion> {
  const fin = entrada.fin || undefined;
  const datos: EntradaPromocion = {
    nombre: entrada.nombre.trim(),
    descuento: entrada.descuento,
    tipo: entrada.tipo,
    origen: entrada.origen,
    inicio: entrada.inicio,
    ...(fin ? { fin } : {}),
    departamentos: sinRepetir(entrada.departamentos),
    sucursales: sinRepetir(entrada.sucursales),
  };
  const error = errorDePromocion(datos);
  if (error) throw new ErrorDeNegocio(error);
  if (id === undefined) return repoPromociones.crear(datos);
  if (!(await repoPromociones.obtener(id))) {
    throw new ErrorDeNegocio("No se encontró la promoción.");
  }
  return repoPromociones.actualizar(id, { ...datos, fin });
}

/** Solo se borra una promoción sin vigencia hoy: programada o vencida. */
export async function eliminarPromocion(id: string): Promise<void> {
  const promocion = await repoPromociones.obtener(id);
  if (!promocion) throw new ErrorDeNegocio("No se encontró la promoción.");
  const estado = estadoDePromocion(promocion, contextoDatos().hoy);
  if (estado === "VIGENTE") {
    throw new ErrorDeNegocio(
      `«${promocion.nombre}» está ${ETIQUETA_ESTADO_DE_PROMOCION.VIGENTE.toLowerCase()}: solo se elimina una programada o vencida.`,
    );
  }
  // El repositorio deja el evento ELIMINAR en la bitácora.
  await repoPromociones.eliminar(id);
}

/** Qué promociones aplican a un producto y cuál gana. */
export interface PruebaDePromocion {
  departamento: string;
  ganadora?: Promocion;
  /** Las que aplican, de la mejor a la peor (la primera es la ganadora). */
  aplicables: Promocion[];
}

/** «Probar promoción»: resuelve el departamento del producto y ordena las que aplican. */
export async function promocionesVigentesPara(
  productoId: string,
  sucursalId: string,
  tipoDeVenta: TipoDeVenta,
  fecha: FechaISO,
): Promise<PruebaDePromocion> {
  const producto = await repoProductos.obtener(productoId);
  if (!producto) throw new ErrorDeNegocio("No se encontró el producto.");
  const departamento = departamentoDeProducto(producto);
  const aplicables = promocionesAplicables(
    { productoId, departamento },
    await repoPromociones.listarTodas(),
    { fecha, sucursalId, tipoDeVenta },
  );
  return { departamento, ganadora: aplicables[0], aplicables };
}
