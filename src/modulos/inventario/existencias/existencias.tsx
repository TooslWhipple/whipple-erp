"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRightLeft, Package } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { ETIQUETA_UNIDAD, repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { SelectFiltro } from "../comun/piezas";
import { repoAlmacenes, repoMovimientosInventario } from "../datos/repositorios";
import { filasExistencias, kpisExistencias, type FilaExistencia } from "./agregados";
import { PanelKardex } from "./panel-kardex";

/**
 * Existencias: lo que hay de cada producto en cada almacén, a costo promedio,
 * con su valor y el kárdex al hacer clic.
 */
export function PantallaExistencias() {
  const movimientos = useLista(repoMovimientosInventario);
  const productos = useLista(repoProductos);
  const almacenes = useLista(repoAlmacenes);
  const puedeMover = usePermiso("inventario.movimientos.crear");
  const clienteConsultas = useQueryClient();

  const [almacenId, setAlmacenId] = useState<string | undefined>(undefined);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const consultas = [movimientos, productos, almacenes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(
    () =>
      filasExistencias(movimientos.datos, productos.datos, almacenes.datos, almacenId),
    [movimientos.datos, productos.datos, almacenes.datos, almacenId],
  );
  const kpis = kpisExistencias(
    movimientos.datos,
    productos.datos,
    almacenes.datos,
    almacenId,
  );
  const seleccionada = inspector
    ? filas.find((fila) => fila.id === inspector.id)
    : undefined;

  const opcionesAlmacen = almacenes.datos.map((almacen) => ({
    valor: almacen.id,
    etiqueta: `${almacen.clave} · ${almacen.nombre}`,
  }));

  const columnas: ColumnDef<FilaExistencia>[] = [
    {
      id: "clave",
      header: "Clave",
      accessorFn: (fila) => fila.producto?.clave ?? "",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.producto?.clave ?? "—"}</span>
      ),
    },
    {
      id: "descripcion",
      header: "Descripción",
      accessorFn: (fila) => fila.producto?.descripcion ?? "Producto sin registro",
      cell: ({ row }) => (
        <span className="block max-w-80 truncate font-medium text-texto">
          {row.original.producto?.descripcion ?? "Producto sin registro"}
        </span>
      ),
    },
    {
      id: "unidad",
      header: "Unidad",
      accessorFn: (fila) => (fila.producto ? ETIQUETA_UNIDAD[fila.producto.unidad] : ""),
    },
    {
      id: "almacen",
      header: "Almacén",
      accessorFn: (fila) => fila.almacen?.clave ?? "",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.almacen?.clave ?? "—"}</span>
      ),
    },
    {
      id: "cantidad",
      header: "Cantidad",
      accessorFn: (fila) => fila.existencia.cantidad,
      cell: ({ row }) => (
        <span
          className={
            row.original.existencia.cantidad > 0
              ? "tabular-nums"
              : "text-texto-terciario tabular-nums"
          }
        >
          {formatNumero(row.original.existencia.cantidad)}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "costoPromedio",
      header: "Costo promedio",
      accessorFn: (fila) => fila.existencia.costoPromedio,
      cell: ({ row }) => <MoneyAmount valor={row.original.existencia.costoPromedio} />,
      meta: { alinear: "derecha", valorCsv: (fila) => fila.existencia.costoPromedio },
    },
    {
      id: "valor",
      header: "Valor",
      accessorFn: (fila) => fila.existencia.valor,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.existencia.valor} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Existencias"
        conteo={filas.length}
        descripcion="Lo que hay de cada producto en cada almacén, valuado a costo promedio."
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Valor del inventario"
              valor={formatMonedaCompacta(kpis.valorTotal)}
              subtexto="A costo promedio, sin IVA"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Productos con existencia"
              valor={formatNumero(kpis.productosConExistencia)}
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Productos sin existencia"
              valor={formatNumero(kpis.productosSinExistencia)}
              subtexto="Inventariables activos"
              tono={kpis.productosSinExistencia > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Almacenes"
              valor={formatNumero(kpis.almacenes)}
              subtexto="Activos"
              href="/inventario/almacenes"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={
                almacenId !== undefined ? () => setAlmacenId(undefined) : undefined
              }
            >
              <SelectFiltro
                etiqueta="Filtrar por almacén"
                todos="Todos los almacenes"
                opciones={opcionesAlmacen}
                valor={almacenId}
                onChange={setAlmacenId}
                ancho="w-72"
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(fila) => fila.id}
              busqueda={{ marcador: "Buscar por clave, descripción o almacén" }}
              exportar={{ nombreArchivo: "existencias" }}
              onFilaClick={(fila) => setInspector({ id: fila.id, abierto: true })}
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={almacenId !== undefined}
              onLimpiarFiltros={() => setAlmacenId(undefined)}
              ocultarEnMovil={["unidad", "costoPromedio"]}
              vacio={
                <EmptyState
                  icono={Package}
                  titulo="Todavía no hay existencias"
                  descripcion="Registra la primera entrada de mercancía o recibe una orden de compra."
                  accion={
                    puedeMover ? (
                      <Link
                        href="/inventario/movimientos"
                        className={buttonVariants({ variant: "default" })}
                      >
                        <ArrowRightLeft aria-hidden />
                        Ir a movimientos
                      </Link>
                    ) : undefined
                  }
                />
              }
            />
          </div>
        </>
      )}

      <PanelKardex
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        existencia={seleccionada?.existencia}
        producto={seleccionada?.producto}
        almacen={seleccionada?.almacen}
        movimientos={movimientos.datos}
      />
    </>
  );
}
