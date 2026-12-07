"use client";

import { KpiCard, KpiRow } from "@/components/shared";
import { repoOrdenesCompra } from "@/modulos/compras";
import { repoMovimientosInventario } from "@/modulos/inventario";
import { useLista } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero } from "@/nucleo/formato";
import type { Rol } from "@/nucleo/sesion/tipos";

import {
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  resumenOperacion,
  type SeccionesTablero,
} from "./agregados";
import { BloqueSeccion, estadoDeConsultas } from "./bloque-seccion";

/** Compras abiertas, lo que falta por recibir y el valor del inventario. */
export function SeccionOperacion({
  partes,
  rol,
}: {
  partes: NonNullable<SeccionesTablero["operacion"]>;
  rol: Rol | undefined;
}) {
  const ordenes = useLista(repoOrdenesCompra);
  const movimientos = useLista(repoMovimientosInventario);
  const { cargando, error } = estadoDeConsultas([ordenes, movimientos]);

  const resumen = resumenOperacion({
    ordenes: ordenes.datos,
    movimientos: movimientos.datos,
  });
  const enlaceOrdenes = enlaceSiPuede(
    rol,
    PERMISOS_TABLERO.ordenes,
    RUTAS_TABLERO.ordenes,
  );

  return (
    <BloqueSeccion
      titulo="Operación"
      descripcion="Compras en camino y lo que hay en los almacenes."
      error={error}
    >
      <KpiRow>
        {partes.compras ? (
          <KpiCard
            etiqueta="Órdenes de compra abiertas"
            valor={formatNumero(resumen.ordenesAbiertas)}
            subtexto="Emitidas o recibidas en parte"
            cargando={cargando}
            href={enlaceOrdenes}
          />
        ) : null}
        {partes.compras ? (
          <KpiCard
            etiqueta="Importe por recibir"
            valor={formatMoneda(resumen.importePorRecibir)}
            subtexto="Lo pendiente de las órdenes, sin IVA"
            cargando={cargando}
            href={enlaceOrdenes}
          />
        ) : null}
        {partes.inventario ? (
          <KpiCard
            etiqueta="Valor del inventario"
            valor={formatMoneda(resumen.valorInventario)}
            subtexto="Existencias a costo promedio"
            cargando={cargando}
            href={enlaceSiPuede(
              rol,
              PERMISOS_TABLERO.existencias,
              RUTAS_TABLERO.existencias,
            )}
          />
        ) : null}
      </KpiRow>
    </BloqueSeccion>
  );
}
