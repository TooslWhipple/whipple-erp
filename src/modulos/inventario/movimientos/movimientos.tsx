"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRightLeft, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoProductos } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { FiltroRangoFechas, SelectFiltro } from "../comun/piezas";
import {
  TONO_CLASE_MOVIMIENTO,
  claseDeMovimiento,
  etiquetaDeMovimiento,
} from "../dominio/existencias";
import type { MovimientoInventario } from "../dominio/tipos";
import { repoAlmacenes, repoMovimientosInventario } from "../datos/repositorios";
import {
  PESTANAS_MOVIMIENTO,
  SIN_FILTROS_MOVIMIENTOS,
  conteoPorClase,
  filtrarMovimientos,
  hayFiltrosMovimientos,
  type FiltroClase,
  type FiltrosMovimientos,
} from "./agregados";
import { DialogoMovimiento } from "./dialogo-movimiento";
import { DialogoTraspaso } from "./dialogo-traspaso";

const ETIQUETA_PESTANA: Record<FiltroClase, string> = {
  TODOS: "Todos",
  ENTRADA: "Entradas",
  SALIDA: "Salidas",
  AJUSTE: "Ajustes",
  TRASPASO: "Traspasos",
};

interface FilaMovimiento {
  movimiento: MovimientoInventario;
  producto: string;
  clave: string;
  almacen: string;
  proyecto: string;
  usuario: string;
}

/**
 * Movimientos de inventario: entradas, salidas, ajustes y traspasos, con
 * filtros por tipo, almacén y fechas, y el registro de cada uno.
 */
export function PantallaMovimientos() {
  const movimientos = useLista(repoMovimientosInventario);
  const almacenes = useLista(repoAlmacenes);
  const productos = useLista(repoProductos);
  const proyectos = useLista(repoProyectos);
  const usuarios = useLista(repoUsuarios);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("inventario.movimientos.crear");
  const clienteConsultas = useQueryClient();

  const [filtros, setFiltros] = useState<FiltrosMovimientos>(SIN_FILTROS_MOVIMIENTOS);
  const [dialogo, setDialogo] = useState<"movimiento" | "traspaso" | null>(null);

  const consultas = [movimientos, almacenes, productos, proyectos, usuarios];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(() => {
    const porProducto = new Map(productos.datos.map((p) => [p.id, p]));
    const porAlmacen = new Map(almacenes.datos.map((a) => [a.id, a]));
    const porProyecto = new Map(proyectos.datos.map((p) => [p.id, p]));
    const porUsuario = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
    return filtrarMovimientos(movimientos.datos, filtros).map(
      (movimiento): FilaMovimiento => {
        const producto = porProducto.get(movimiento.productoId);
        const almacen = porAlmacen.get(movimiento.almacenId);
        const proyecto = movimiento.proyectoId
          ? porProyecto.get(movimiento.proyectoId)
          : undefined;
        return {
          movimiento,
          producto: producto?.descripcion ?? "Producto sin registro",
          clave: producto?.clave ?? "",
          almacen: almacen?.clave ?? "",
          proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          usuario: porUsuario.get(movimiento.registradoPor) ?? movimiento.registradoPor,
        };
      },
    );
  }, [
    movimientos.datos,
    filtros,
    productos.datos,
    almacenes.datos,
    proyectos.datos,
    usuarios.datos,
  ]);
  const conteo = conteoPorClase(movimientos.datos, filtros);
  const filtrando = hayFiltrosMovimientos(filtros);

  const opcionesAlmacen = almacenes.datos.map((almacen) => ({
    valor: almacen.id,
    etiqueta: `${almacen.clave} · ${almacen.nombre}`,
  }));

  function cambiarFiltros(cambios: Partial<FiltrosMovimientos>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
  }

  const columnas: ColumnDef<FilaMovimiento>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.movimiento.fecha,
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(row.original.movimiento.fecha)}
        </span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (fila) => etiquetaDeMovimiento(fila.movimiento),
      cell: ({ row }) => {
        const clase = claseDeMovimiento(row.original.movimiento);
        return (
          <StatusChip
            tono={TONO_CLASE_MOVIMIENTO[clase]}
            etiqueta={etiquetaDeMovimiento(row.original.movimiento)}
          />
        );
      },
    },
    {
      id: "producto",
      header: "Producto",
      accessorFn: (fila) => `${fila.clave} ${fila.producto}`,
      cell: ({ row }) => (
        <span className="flex max-w-72 min-w-0 items-baseline gap-2">
          <span className="font-mono text-xs text-texto-secundario">
            {row.original.clave}
          </span>
          <span className="truncate text-texto">{row.original.producto}</span>
        </span>
      ),
    },
    {
      id: "almacen",
      header: "Almacén",
      accessorFn: (fila) => fila.almacen,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.almacen}</span>
      ),
    },
    {
      id: "cantidad",
      header: "Cantidad",
      accessorFn: (fila) =>
        fila.movimiento.tipo === "SALIDA"
          ? -fila.movimiento.cantidad
          : fila.movimiento.cantidad,
      cell: ({ row }) => {
        const { movimiento } = row.original;
        const sale = movimiento.tipo === "SALIDA";
        return (
          <span className="tabular-nums">
            {sale ? "−" : "+"}
            {formatNumero(movimiento.cantidad)}
          </span>
        );
      },
      meta: { alinear: "derecha" },
    },
    {
      id: "costo",
      header: "Costo unitario",
      accessorFn: (fila) => fila.movimiento.costoUnitario,
      cell: ({ row }) => <MoneyAmount valor={row.original.movimiento.costoUnitario} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "referencia",
      header: "Referencia",
      accessorFn: (fila) => fila.movimiento.referencia,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.movimiento.referencia}</span>
      ),
    },
    ...(conProyectos
      ? [
          {
            id: "proyecto",
            header: "Proyecto",
            accessorFn: (fila: FilaMovimiento) => fila.proyecto,
            cell: ({ row }: { row: { original: FilaMovimiento } }) =>
              row.original.proyecto ? (
                <span className="block max-w-48 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<FilaMovimiento>,
        ]
      : []),
    {
      id: "usuario",
      header: "Registró",
      accessorFn: (fila) => fila.usuario,
      cell: ({ row }) => (
        <span className="block max-w-40 truncate text-texto-secundario">
          {row.original.usuario}
        </span>
      ),
    },
  ];

  const botonNuevo = (
    <Button onClick={() => setDialogo("movimiento")}>
      <Plus aria-hidden />
      Registrar movimiento
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Movimientos"
        conteo={movimientos.datos.length}
        descripcion="Entradas, salidas, ajustes y traspasos de inventario."
        acciones={
          <SoloConPermiso permiso="inventario.movimientos.crear">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDialogo("traspaso")}>
                <ArrowRightLeft aria-hidden />
                Traspasar
              </Button>
              {botonNuevo}
            </div>
          </SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros
            onLimpiar={filtrando ? () => setFiltros(SIN_FILTROS_MOVIMIENTOS) : undefined}
          >
            <PillsFiltro<FiltroClase>
              etiqueta="Tipo de movimiento"
              valor={filtros.clase}
              onChange={(clase) => cambiarFiltros({ clase })}
              opciones={PESTANAS_MOVIMIENTO.map((clase) => ({
                valor: clase,
                etiqueta: ETIQUETA_PESTANA[clase],
                conteo: conteo[clase],
              }))}
            />
          </BarraFiltros>
          <div className="flex flex-wrap items-center gap-3">
            <SelectFiltro
              etiqueta="Filtrar por almacén"
              todos="Todos los almacenes"
              opciones={opcionesAlmacen}
              valor={filtros.almacenId}
              onChange={(almacenId) => cambiarFiltros({ almacenId })}
              ancho="w-72"
            />
            <FiltroRangoFechas
              id="mov-filtro-fechas"
              desde={filtros.desde}
              hasta={filtros.hasta}
              onChange={cambiarFiltros}
            />
          </div>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(fila) => fila.movimiento.id}
            busqueda={{ marcador: "Buscar por producto, referencia o proyecto" }}
            exportar={{ nombreArchivo: "movimientos-de-inventario" }}
            filtrosActivos={filtrando}
            onLimpiarFiltros={() => setFiltros(SIN_FILTROS_MOVIMIENTOS)}
            ocultarEnMovil={["costo", "referencia", "proyecto", "usuario"]}
            vacio={
              <EmptyState
                icono={ArrowRightLeft}
                titulo="Todavía no hay movimientos"
                descripcion="Registra la primera entrada de mercancía para empezar a llevar existencias."
                accion={puedeCrear ? botonNuevo : undefined}
              />
            }
          />
        </div>
      )}

      <DialogoMovimiento
        abierto={dialogo === "movimiento"}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        almacenes={almacenes.datos}
        movimientos={movimientos.datos}
      />
      <DialogoTraspaso
        abierto={dialogo === "traspaso"}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        almacenes={almacenes.datos}
        movimientos={movimientos.datos}
      />
    </>
  );
}
