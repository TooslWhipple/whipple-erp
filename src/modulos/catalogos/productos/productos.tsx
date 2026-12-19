"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageSearch, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoProductos } from "../datos/repositorios";
import { ETIQUETA_TIPO_PRODUCTO, ETIQUETA_UNIDAD } from "../dominio/reglas";
import type { Producto } from "../dominio/tipos";
import {
  conteoPorTipo,
  filtrarProductos,
  kpisProductos,
  margenDeProducto,
  type FiltroEstado,
  type FiltroTipo,
} from "./agregados";
import { DialogoProducto } from "./dialogo-producto";

const ETIQUETA_FILTRO_ESTADO: Record<FiltroEstado, string> = {
  todos: "Todos los estados",
  activos: "Activos",
  inactivos: "Inactivos",
};

function marcaYModelo(producto: Producto): string {
  return [producto.marca, producto.modelo].filter(Boolean).join(" · ");
}

/** Pantalla de Productos y servicios: indicadores, filtros, tabla, alta y edición. */
export function PantallaProductos() {
  const productos = useLista(repoProductos);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("catalogos.productos.crear");
  const puedeEditar = usePermiso("catalogos.productos.editar");

  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [dialogo, setDialogo] = useState<{ producto?: Producto } | null>(null);

  const filtrados = useMemo(
    () => filtrarProductos(productos.datos, { tipo, estado }),
    [productos.datos, tipo, estado],
  );
  const conteo = conteoPorTipo(productos.datos);
  const kpis = kpisProductos(productos.datos);
  const hayFiltros = tipo !== "todos" || estado !== "todos";
  // El diálogo lee la fila vigente: tras desactivarla, muestra su estado nuevo.
  const enEdicion = dialogo?.producto
    ? (productos.datos.find((p) => p.id === dialogo.producto?.id) ?? dialogo.producto)
    : undefined;

  function limpiarFiltros() {
    setTipo("todos");
    setEstado("todos");
  }

  const columnas: ColumnDef<Producto>[] = [
    {
      accessorKey: "clave",
      header: "Clave",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.clave}</span>,
    },
    {
      id: "descripcion",
      header: "Descripción",
      // Marca y modelo van en el valor para que la búsqueda también los encuentre.
      accessorFn: (producto) => `${producto.descripcion} ${marcaYModelo(producto)}`,
      cell: ({ row }) => {
        const detalle = marcaYModelo(row.original);
        return (
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="truncate">{row.original.descripcion}</span>
            {detalle ? (
              <span className="shrink-0 text-xs text-texto-secundario">{detalle}</span>
            ) : null}
          </div>
        );
      },
      meta: {
        textoLargo: true,
        etiquetaCsv: "Descripción",
        valorCsv: (producto) => {
          const detalle = marcaYModelo(producto);
          return detalle ? `${producto.descripcion} (${detalle})` : producto.descripcion;
        },
      },
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (producto) => ETIQUETA_TIPO_PRODUCTO[producto.tipo],
    },
    {
      id: "unidad",
      header: "Unidad",
      accessorFn: (producto) => ETIQUETA_UNIDAD[producto.unidad],
    },
    {
      accessorKey: "costo",
      header: "Costo",
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.costo} moneda={row.original.moneda} />
      ),
      meta: { alinear: "derecha" },
    },
    {
      accessorKey: "precioVenta",
      header: "Precio de venta",
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.precioVenta} moneda={row.original.moneda} />
      ),
      meta: { alinear: "derecha" },
    },
    {
      accessorKey: "moneda",
      header: "Moneda",
    },
    {
      id: "margen",
      header: "Margen",
      accessorFn: (producto) => margenDeProducto(producto) ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => {
        const margen = margenDeProducto(row.original);
        return margen === null ? "—" : formatPorcentaje(margen);
      },
      meta: {
        alinear: "derecha",
        etiquetaCsv: "Margen (%)",
        valorCsv: (producto) => {
          const margen = margenDeProducto(producto);
          return margen === null ? "" : Math.round(margen * 1000) / 10;
        },
      },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (producto) => (producto.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.activo ? "verde" : "neutro"}
          etiqueta={row.original.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Productos y servicios"
        conteo={productos.datos.length}
        descripcion="Lo que vendes y compras, con su costo, precio e IVA."
        acciones={
          <SoloConPermiso permiso="catalogos.productos.crear">
            <Button onClick={() => setDialogo({})}>
              <Plus aria-hidden />
              Nuevo producto
            </Button>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Activos"
          valor={formatNumero(kpis.activos)}
          subtexto={`de ${formatNumero(productos.datos.length)} registrados`}
          cargando={productos.cargando}
        />
        <KpiCard
          etiqueta="Servicios"
          valor={formatNumero(kpis.servicios)}
          subtexto="activos, sin existencias"
          cargando={productos.cargando}
          onClick={() => setTipo(tipo === "SERVICIO" ? "todos" : "SERVICIO")}
          activo={tipo === "SERVICIO"}
        />
        <KpiCard
          etiqueta="Margen promedio"
          valor={
            kpis.margenPromedio === null ? "—" : formatPorcentaje(kpis.margenPromedio)
          }
          subtexto="sobre el precio de venta"
          cargando={productos.cargando}
        />
      </KpiRow>

      {productos.error ? (
        <EstadoError
          error={productos.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
            <PillsFiltro<FiltroTipo>
              etiqueta="Tipo"
              valor={tipo}
              onChange={setTipo}
              opciones={[
                { valor: "todos", etiqueta: "Todos", conteo: conteo.todos },
                { valor: "PRODUCTO", etiqueta: "Productos", conteo: conteo.PRODUCTO },
                { valor: "SERVICIO", etiqueta: "Servicios", conteo: conteo.SERVICIO },
              ]}
            />
            <Select
              items={ETIQUETA_FILTRO_ESTADO}
              value={estado}
              onValueChange={(valor) =>
                setEstado((valor as FiltroEstado | null) ?? "todos")
              }
            >
              <SelectTrigger size="sm" aria-label="Filtrar por estado" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ETIQUETA_FILTRO_ESTADO) as FiltroEstado[]).map((valor) => (
                  <SelectItem key={valor} value={valor}>
                    {ETIQUETA_FILTRO_ESTADO[valor]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtrados}
            cargando={productos.cargando}
            idDeFila={(producto) => producto.id}
            busqueda={{ marcador: "Buscar por clave, descripción, marca o modelo" }}
            exportar={{ nombreArchivo: "productos-y-servicios" }}
            onFilaClick={puedeEditar ? (producto) => setDialogo({ producto }) : undefined}
            filaActivaId={enEdicion?.id}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["unidad", "costo", "moneda", "margen"]}
            vacio={
              <EmptyState
                icono={PackageSearch}
                titulo="Todavía no hay productos ni servicios"
                descripcion="Registra el primero para poder cotizarlo, venderlo o comprarlo."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setDialogo({})}>
                      <Plus aria-hidden />
                      Nuevo producto
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <DialogoProducto
        abierto={dialogo !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        producto={enEdicion}
        productos={productos.datos}
      />
    </>
  );
}
