import type { Cliente, Producto } from "@/modulos/catalogos";
import {
  validarCobro,
  type DatosDeCobro,
  type FormaDeCobro,
  type Validacion,
} from "@/modulos/finanzas";
import type { Almacen } from "@/modulos/inventario";
import {
  departamentoDeProducto,
  mejorPromocion,
  totalesDeDocumento,
  type ContextoDePromocion,
  type PartidaVenta,
  type Promocion,
  type TotalesDocumento,
} from "@/modulos/ventas";
import { TASA_IVA, aPesos, redondearCentavos } from "@/nucleo/dinero";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { ErrorDeNegocio } from "@/nucleo/tipos";

/*
 * Reglas de la venta de mostrador (decisiones 2, 5, 6 y 13 del sub-plan 14):
 * partidas en pesos, descuento de promoción y de canje, almacén y vendedor
 * del documento, existencia y cobro. Los totales son los de `ventas`
 * (`totalesDeDocumento`): una sola regla de IVA.
 */

/** Una línea del pedido de mostrador: la cantidad va en la unidad de venta del producto. */
export interface LineaDeMostrador {
  productoId: string;
  cantidad: number;
  promocionId?: string;
}

/** El cobro de la venta: una sola forma por el total (sin pago mixto). */
export interface CobroDeMostrador {
  forma: FormaDeCobro;
  monto: number;
  datos: DatosDeCobro;
}

/** Decimales con que se guarda un porcentaje de descuento combinado. */
const DECIMALES_DE_DESCUENTO = 10_000;

/**
 * Las partidas del documento: precio de lista en pesos (los productos en
 * dólares se convierten con la paridad de la caja), la unidad del producto y
 * el descuento de cada línea en porcentaje.
 */
export function partidasDeVenta(
  lineas: readonly Pick<LineaDeMostrador, "productoId" | "cantidad">[],
  productos: readonly Producto[],
  descuentoPorLinea: readonly number[],
  tipoCambio: number,
): PartidaVenta[] {
  const porId = new Map(productos.map((producto) => [producto.id, producto]));
  return lineas.map((linea, indice) => {
    const producto = porId.get(linea.productoId);
    if (!producto) {
      throw new ErrorDeNegocio("No se encontró uno de los productos del pedido.");
    }
    return {
      productoId: producto.id,
      descripcion: producto.descripcion,
      cantidad: linea.cantidad,
      unidad: producto.unidad,
      precioUnitario: aPesos(producto.precioVenta, producto.moneda, tipoCambio),
      descuento: descuentoPorLinea[indice] ?? 0,
    };
  });
}

/**
 * El canje de puntos como porcentaje común sobre el subtotal (ya con
 * promociones): nunca más de 100 aunque el canje pase del subtotal.
 */
export function descuentoPorCanje(subtotal: number, valorDelCanje: number): number {
  if (subtotal <= 0 || valorDelCanje <= 0) return 0;
  return Math.min(
    100,
    Math.round((valorDelCanje / subtotal) * 100 * DECIMALES_DE_DESCUENTO) /
      DECIMALES_DE_DESCUENTO,
  );
}

/** El descuento de una partida con promoción y canje: el canje se aplica sobre lo que deja la promoción. */
export function descuentoCombinado(promocion: number, canje: number): number {
  const combinado = 100 - ((100 - promocion) * (100 - canje)) / 100;
  return Math.round(combinado * DECIMALES_DE_DESCUENTO) / DECIMALES_DE_DESCUENTO;
}

/** La promoción que gana para el producto en ese contexto (su departamento es su familia). */
export function promocionDeProducto(
  producto: Pick<Producto, "id" | "descripcion">,
  promociones: readonly Promocion[],
  contexto: ContextoDePromocion,
): Promocion | undefined {
  return mejorPromocion(
    { productoId: producto.id, departamento: departamentoDeProducto(producto) },
    promociones,
    contexto,
  );
}

export interface CotizacionDeVenta {
  partidas: PartidaVenta[];
  /** La promoción aplicada a cada línea, en el orden de las líneas. */
  promociones: (Promocion | undefined)[];
  /** El canje como porcentaje común sobre lo que dejan las promociones. */
  porcentajeDeCanje: number;
  totales: TotalesDocumento;
}

/**
 * Las partidas y los totales de la venta (decisiones 6 y 13): precio en
 * pesos, la mejor promoción de cada línea y el canje prorrateado. La misma
 * cuenta la hacen la pantalla y el servicio. Tasa del documento: `TASA_IVA`.
 */
export function cotizarVenta(entrada: {
  lineas: readonly Pick<LineaDeMostrador, "productoId" | "cantidad">[];
  productos: readonly Producto[];
  promociones: readonly Promocion[];
  contexto: ContextoDePromocion;
  tipoCambio: number;
  /** Lo que valen en pesos los puntos a canjear (0 sin canje). */
  valorDelCanje: number;
}): CotizacionDeVenta {
  const porId = new Map(entrada.productos.map((producto) => [producto.id, producto]));
  const promociones = entrada.lineas.map((linea) => {
    const producto = porId.get(linea.productoId);
    return producto
      ? promocionDeProducto(producto, entrada.promociones, entrada.contexto)
      : undefined;
  });
  const conPromocion = partidasDeVenta(
    entrada.lineas,
    entrada.productos,
    promociones.map((promocion) => promocion?.descuento ?? 0),
    entrada.tipoCambio,
  );
  const previos = totalesDeDocumento(conPromocion, TASA_IVA);
  const porcentajeDeCanje = descuentoPorCanje(
    redondearCentavos(previos.subtotal - previos.descuento),
    entrada.valorDelCanje,
  );
  const partidas = conPromocion.map((partida) => ({
    ...partida,
    descuento: descuentoCombinado(partida.descuento, porcentajeDeCanje),
  }));
  return {
    partidas,
    promociones,
    porcentajeDeCanje,
    totales: totalesDeDocumento(partidas, TASA_IVA),
  };
}

/** El almacén de donde sale la venta: el primer almacén activo de la sucursal sin proyecto, por clave. */
export function almacenDeMostrador(
  almacenes: readonly Almacen[],
  sucursalId: string,
): Almacen | undefined {
  return almacenes
    .filter(
      (almacen) =>
        almacen.sucursalId === sucursalId &&
        almacen.activo &&
        almacen.proyectoId === undefined,
    )
    .sort((a, b) => a.clave.localeCompare(b.clave))[0];
}

/**
 * El vendedor del documento (decisión 5): el del cliente o, si no tiene, el
 * primer vendedor activo de la sucursal por id. El cajero no es vendedor.
 */
export function vendedorDeLaVenta(
  cliente: Pick<Cliente, "vendedorId">,
  usuarios: readonly Pick<Usuario, "id" | "activo" | "esVendedor" | "sucursalId">[],
  sucursalId: string,
): string | undefined {
  if (cliente.vendedorId) return cliente.vendedorId;
  return usuarios
    .filter(
      (usuario) =>
        usuario.activo && usuario.esVendedor && usuario.sucursalId === sucursalId,
    )
    .map((usuario) => usuario.id)
    .sort()[0];
}

export interface ProblemaDeExistencia {
  productoId: string;
  pedida: number;
  disponible: number;
}

/** Los productos cuya cantidad pedida (sumando sus líneas) pasa de su existencia. */
export function problemasDeExistencia(
  lineas: readonly Pick<LineaDeMostrador, "productoId" | "cantidad">[],
  existenciaPorProducto: ReadonlyMap<string, number>,
): ProblemaDeExistencia[] {
  const pedidas = new Map<string, number>();
  for (const linea of lineas) {
    pedidas.set(linea.productoId, (pedidas.get(linea.productoId) ?? 0) + linea.cantidad);
  }
  return [...pedidas]
    .map(([productoId, pedida]) => ({
      productoId,
      pedida,
      disponible: existenciaPorProducto.get(productoId) ?? 0,
    }))
    .filter((problema) => problema.pedida > problema.disponible);
}

/**
 * El cobro de una venta con las reglas de cobranza (`validarCobro`) contra el
 * total: el monto es el total completo, el efectivo cubre lo cobrado y las
 * demás formas llevan sus datos y su banco de depósito.
 */
export function validarCobroDeVenta(cobro: CobroDeMostrador, total: number): Validacion {
  const validacion = validarCobro(cobro.forma, cobro.monto, total, cobro.datos);
  if (!validacion.valido) return validacion;
  if (redondearCentavos(cobro.monto) < redondearCentavos(total)) {
    return { valido: false, motivo: "El cobro debe ser por el total de la venta." };
  }
  return validacion;
}
