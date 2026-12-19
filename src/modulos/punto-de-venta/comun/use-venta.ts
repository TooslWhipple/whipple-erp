"use client";

import { useState } from "react";

import { repoProductos } from "@/modulos/catalogos";
import { repoPromociones } from "@/modulos/ventas";
import { useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";

import {
  agregarAlCarrito,
  cambiarCantidad,
  quitarDelCarrito,
  type LineaDeCarrito,
} from "../dominio/carrito";
import type { CanalDeVenta, SesionDeCaja } from "../dominio/tipos";
import {
  cotizarVenta,
  type CobroDeMostrador,
  type CotizacionDeVenta,
} from "../dominio/venta";
import { catalogoDeMostrador, type ArticuloDeMostrador } from "../datos/lectura";
import {
  registrarVentaDeMostrador,
  type ResultadoDeVenta,
} from "../datos/servicios-venta";
import { useCaja } from "./use-caja";

/** Lo que el cajero confirma al cobrar además del pedido. */
export interface DetalleDeCobro {
  cobro?: CobroDeMostrador;
  puntosACanjear?: number;
  pesoTeorico?: number;
  pesoReal?: number;
}

function mensajeDeVenta({ venta, motivoSinCobro }: ResultadoDeVenta): string {
  if (motivoSinCobro) {
    return `Venta ${venta.folio} facturada y por cobrar: ${motivoSinCobro}`;
  }
  return venta.estado === "COBRADA"
    ? `Venta ${venta.folio} cobrada y facturada.`
    : `Venta ${venta.folio} facturada y por cobrar.`;
}

/**
 * Estado de una venta del mostrador o de la venta rápida: el turno, el
 * catálogo con existencias, el carrito, la cotización (la misma cuenta que el
 * servicio) y el cobro. Mientras algo carga no hay cotización.
 */
export function useVenta({
  canal,
  clienteId,
  porCobrar,
  valorDelCanje,
}: {
  canal: CanalDeVenta;
  clienteId: string;
  porCobrar: boolean;
  /** Lo que valen en pesos los puntos a canjear (0 sin canje). */
  valorDelCanje: number;
}): {
  sesion: SesionDeCaja | undefined;
  sucursalActivaId: string | null;
  articulos: ArticuloDeMostrador[];
  carrito: LineaDeCarrito[];
  cotizacion: CotizacionDeVenta | undefined;
  cargando: boolean;
  error: Error | null;
  agregar: (productoId: string, cantidad: number) => void;
  cambiar: (productoId: string, cantidad: number) => void;
  quitar: (productoId: string) => void;
  cobrar: (detalle: DetalleDeCobro) => Promise<ResultadoDeVenta | undefined>;
  pendiente: boolean;
} {
  const {
    sesion,
    sucursalActivaId,
    cargando: cargandoCaja,
    error: errorCaja,
  } = useCaja();
  const catalogo = useConsulta(["punto-de-venta", "catalogo", sucursalActivaId], () =>
    catalogoDeMostrador(),
  );
  const productos = useLista(repoProductos);
  const conPromociones = useSolucionActiva("promociones");
  const promociones = useLista(repoPromociones);
  const [carrito, setCarrito] = useState<LineaDeCarrito[]>([]);

  const cargando =
    cargandoCaja || catalogo.cargando || productos.cargando || promociones.cargando;
  const error = errorCaja ?? catalogo.error ?? productos.error ?? promociones.error;
  const articulos = catalogo.datos ?? [];
  const existencia = (productoId: string) =>
    articulos.find((articulo) => articulo.producto.id === productoId)?.existencia ?? 0;

  const conocidos = new Set(productos.datos.map((producto) => producto.id));
  const cotizacion =
    cargando ||
    error ||
    !sesion ||
    carrito.length === 0 ||
    carrito.some((linea) => !conocidos.has(linea.productoId))
      ? undefined
      : cotizarVenta({
          lineas: carrito,
          productos: productos.datos,
          promociones: conPromociones ? promociones.datos : [],
          contexto: {
            fecha: hoy(),
            sucursalId: sesion.sucursalId,
            tipoDeVenta: porCobrar ? "CREDITO" : "CONTADO",
          },
          tipoCambio: sesion.tipoCambio,
          valorDelCanje,
        });

  const registrar = useMutacion({
    ejecutar: registrarVentaDeMostrador,
    exito: mensajeDeVenta,
  });

  async function cobrar(detalle: DetalleDeCobro): Promise<ResultadoDeVenta | undefined> {
    if (!sesion || !cotizacion) return undefined;
    const resultado = await registrar.ejecutar({
      sesionId: sesion.id,
      canal,
      clienteId,
      lineas: carrito.map((linea, indice) => {
        const promocionId = cotizacion.promociones[indice]?.id;
        return promocionId ? { ...linea, promocionId } : linea;
      }),
      ...detalle,
    });
    if (!resultado.ok) return undefined;
    setCarrito([]);
    return resultado.salida;
  }

  return {
    sesion,
    sucursalActivaId,
    articulos,
    carrito,
    cotizacion,
    cargando,
    error,
    agregar: (productoId, cantidad) =>
      setCarrito((actual) =>
        agregarAlCarrito(actual, productoId, cantidad, existencia(productoId)),
      ),
    cambiar: (productoId, cantidad) =>
      setCarrito((actual) =>
        cambiarCantidad(actual, productoId, cantidad, existencia(productoId)),
      ),
    quitar: (productoId) => setCarrito((actual) => quitarDelCarrito(actual, productoId)),
    cobrar,
    pendiente: registrar.pendiente,
  };
}
