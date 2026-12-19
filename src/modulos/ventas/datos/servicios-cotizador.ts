import { repoProductos } from "@/modulos/catalogos";
import {
  existencias,
  repoAlmacenes,
  repoMovimientosInventario,
} from "@/modulos/inventario";
import { autorizacionVigente, repoAutorizaciones } from "@/nucleo/autorizaciones";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { sumarDias } from "@/nucleo/fechas";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  TIPO_AUTORIZACION_COTIZADOR,
  VALIDEZ_COTIZACION_DIAS,
  errorDeDescuentoDelCotizador,
  partidasDelCotizador,
  type FichaDeAutocotizacion,
  type LineaDelCotizador,
} from "../dominio/cotizador";
import type { Cotizacion, PartidaVenta } from "../dominio/tipos";
import { repoAutocotizaciones } from "./repositorios-aprobaciones";
import { repoCotizaciones, repoPedidos } from "./repositorios";
import { guardarCotizacion } from "./servicios";
import { fichaDeCotizacion } from "./servicios-aprobacion";

/*
 * Servicios del cotizador (sub-plan 13 del catálogo 88): guardar la
 * autocotización como una `Cotizacion` normal con su ficha, la disponibilidad
 * en la sucursal que surte y el historial para recotizar.
 */

/** Una línea como la captura la pantalla: el producto se lee del catálogo. */
export interface EntradaLineaAutocotizacion {
  productoId: string;
  cantidad: number;
  /** En pesos: el precio anterior al recotizar. */
  precioLista?: number;
}

export interface EntradaAutocotizacion {
  clienteId?: string;
  prospectoId?: string;
  /** Solo cuenta si quien cotiza no es vendedor (decisión 25). */
  vendedorId?: string;
  baseId: string;
  tipoCambio: number;
  tasaIva: number;
  descuentoSolicitado: number;
  lineas: readonly EntradaLineaAutocotizacion[];
  recotizadaDeId?: string;
  notas?: string;
}

/** El vendedor de la cotización: quien cotiza si es vendedor; si no, el que pide la entrada. */
async function vendedorDeLaCotizacion(vendedorId: string | undefined): Promise<string> {
  const { usuarioId } = contextoDatos();
  const usuarios = await repoUsuarios.listarTodas();
  if (usuarios.find((u) => u.id === usuarioId)?.esVendedor) return usuarioId;
  const elegido = usuarios.find((u) => u.id === vendedorId);
  if (!elegido?.esVendedor) {
    throw new ErrorDeNegocio("Elige el vendedor de la cotización.");
  }
  return elegido.id;
}

async function lineasDelCatalogo(
  lineas: readonly EntradaLineaAutocotizacion[],
): Promise<LineaDelCotizador[]> {
  const productos = new Map((await repoProductos.listarTodas()).map((p) => [p.id, p]));
  return lineas.map((linea) => {
    const producto = productos.get(linea.productoId);
    if (!producto) {
      throw new ErrorDeNegocio("Una de las líneas no es un producto del catálogo.");
    }
    return {
      producto,
      cantidad: linea.cantidad,
      ...(linea.precioLista === undefined ? {} : { precioLista: linea.precioLista }),
    };
  });
}

/** Si la cotización ya tiene una autorización pendiente, no se edita (decisión 24). */
async function exigirSinAutorizacionPendiente(cotizacionId: string): Promise<void> {
  const vigente = autorizacionVigente(
    TIPO_AUTORIZACION_COTIZADOR,
    cotizacionId,
    await repoAutorizaciones.listarTodas(),
  );
  if (vigente?.estado === "PENDIENTE") {
    throw new ErrorDeNegocio(
      `La autorización ${vigente.folio} está pendiente: cancela la solicitud para editar.`,
    );
  }
}

/**
 * Crea o edita la autocotización: guarda la `Cotizacion` con `guardarCotizacion`
 * (vigencia de 15 días y partidas del cotizador) y su ficha.
 */
export async function guardarAutocotizacion(
  entrada: EntradaAutocotizacion,
  cotizacionId?: string,
): Promise<{ cotizacion: Cotizacion; ficha: FichaDeAutocotizacion }> {
  const errorDescuento = errorDeDescuentoDelCotizador(entrada.descuentoSolicitado);
  if (errorDescuento) throw new ErrorDeNegocio(errorDescuento);
  if (entrada.lineas.length === 0) {
    throw new ErrorDeNegocio("Agrega al menos un producto a la cotización.");
  }
  if (entrada.lineas.some((l) => !Number.isFinite(l.cantidad) || l.cantidad <= 0)) {
    throw new ErrorDeNegocio("La cantidad de cada línea debe ser mayor que cero.");
  }
  const lineas = await lineasDelCatalogo(entrada.lineas);
  if (lineas.some((l) => l.producto.moneda === "USD") && !(entrada.tipoCambio > 0)) {
    throw new ErrorDeNegocio("Captura el tipo de cambio: hay productos en dólares.");
  }
  const anterior = cotizacionId ? await fichaDeCotizacion(cotizacionId) : undefined;
  if (cotizacionId) {
    if (!anterior) {
      throw new ErrorDeNegocio("Esa cotización no se armó en el cotizador.");
    }
    await exigirSinAutorizacionPendiente(cotizacionId);
  }
  const { hoy } = contextoDatos();
  const cotizacion = await guardarCotizacion(
    {
      clienteId: entrada.clienteId,
      prospectoId: entrada.prospectoId,
      vendedorId: await vendedorDeLaCotizacion(entrada.vendedorId),
      fecha: hoy,
      vigencia: sumarDias(hoy, VALIDEZ_COTIZACION_DIAS),
      partidas: partidasDelCotizador(
        lineas,
        entrada.descuentoSolicitado,
        entrada.tipoCambio,
      ),
      tasaIva: entrada.tasaIva,
      notas: entrada.notas,
    },
    cotizacionId,
  );
  const datosFicha = {
    cotizacionId: cotizacion.id,
    baseId: entrada.baseId,
    tipoCambio: entrada.tipoCambio,
    descuentoSolicitado: entrada.descuentoSolicitado,
    ...(entrada.recotizadaDeId ? { recotizadaDeId: entrada.recotizadaDeId } : {}),
  };
  const ficha = anterior
    ? await repoAutocotizaciones.actualizar(anterior.id, datosFicha)
    : await repoAutocotizaciones.crear({
        ...datosFicha,
        sucursalId: cotizacion.sucursalId,
      });
  return { cotizacion, ficha };
}

/** Existencia en la sucursal que surte y lo comprometido en sus pedidos abiertos. */
export interface ExistenciaEnBase {
  enBase: number;
  comprometidos: number;
}

/**
 * Por producto: la existencia en los almacenes activos y generales (sin
 * proyecto) de la base, y lo que piden sus pedidos abiertos (decisión 7).
 * Lee todas las sucursales: no depende de la sucursal activa.
 */
export async function disponibilidadPorProducto(
  productoIds: readonly string[],
  baseId: string,
): Promise<Map<string, ExistenciaEnBase>> {
  const [almacenes, movimientos, pedidos] = await Promise.all([
    repoAlmacenes.listarTodas(),
    repoMovimientosInventario.listarTodas(),
    repoPedidos.listarTodas(),
  ]);
  const deLaBase = new Set(
    almacenes
      .filter((a) => a.sucursalId === baseId && a.activo && !a.proyectoId)
      .map((a) => a.id),
  );
  const resultado = new Map<string, ExistenciaEnBase>(
    productoIds.map((id) => [id, { enBase: 0, comprometidos: 0 }]),
  );
  for (const existencia of existencias(movimientos)) {
    const fila = resultado.get(existencia.productoId);
    if (fila && deLaBase.has(existencia.almacenId)) {
      fila.enBase += existencia.cantidad;
    }
  }
  for (const pedido of pedidos) {
    if (pedido.estado !== "ABIERTO" || pedido.sucursalId !== baseId) continue;
    for (const partida of pedido.partidas) {
      const fila = partida.productoId ? resultado.get(partida.productoId) : undefined;
      if (fila) fila.comprometidos += partida.cantidad;
    }
  }
  return resultado;
}

/** Una cotización anterior del cliente para recotizar: solo las partidas con producto. */
export interface CotizacionRecotizable {
  cotizacion: Cotizacion;
  partidas: PartidaVenta[];
  omitidas: number;
}

/** Las cotizaciones anteriores del cliente con alguna partida del catálogo, de la más reciente a la más vieja. */
export async function cotizacionesRecotizables(
  clienteId: string,
): Promise<CotizacionRecotizable[]> {
  return (await repoCotizaciones.listarTodas())
    .filter((c) => c.clienteId === clienteId)
    .map((cotizacion) => {
      const partidas = cotizacion.partidas.filter((p) => p.productoId !== undefined);
      return {
        cotizacion,
        partidas,
        omitidas: cotizacion.partidas.length - partidas.length,
      };
    })
    .filter((r) => r.partidas.length > 0)
    .sort(
      (a, b) =>
        b.cotizacion.fecha.localeCompare(a.cotizacion.fecha) ||
        b.cotizacion.folio.localeCompare(a.cotizacion.folio),
    );
}
