"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Warehouse } from "lucide-react";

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
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import type { Almacen } from "../dominio/tipos";
import { repoAlmacenes, repoMovimientosInventario } from "../datos/repositorios";
import { valorPorAlmacen } from "../existencias/agregados";
import { DialogoAlmacen } from "./dialogo-almacen";

type FiltroEstado = "todos" | "activos" | "inactivos";

interface FilaAlmacen {
  almacen: Almacen;
  proyecto: string;
  valor: number;
}

/**
 * Almacenes de la sucursal: generales y de obra, con el valor de su
 * inventario. Excepción declarada a C5: sin franja de indicadores (son pocos
 * registros; el valor ya está en cada fila y en Existencias).
 */
export function PantallaAlmacenes() {
  const almacenes = useLista(repoAlmacenes);
  const movimientos = useLista(repoMovimientosInventario);
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("inventario.almacenes.crear");
  const puedeEditar = usePermiso("inventario.almacenes.editar");
  const clienteConsultas = useQueryClient();

  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [dialogo, setDialogo] = useState<{ almacenId?: string } | null>(null);

  const consultas = [almacenes, movimientos, proyectos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(() => {
    const valores = valorPorAlmacen(movimientos.datos);
    const porProyecto = new Map(proyectos.datos.map((p) => [p.id, p]));
    return almacenes.datos
      .filter(
        (almacen) => estado === "todos" || (estado === "activos") === almacen.activo,
      )
      .map((almacen): FilaAlmacen => {
        const proyecto = almacen.proyectoId
          ? porProyecto.get(almacen.proyectoId)
          : undefined;
        return {
          almacen,
          proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          valor: valores.get(almacen.id) ?? 0,
        };
      })
      .sort((a, b) => a.almacen.clave.localeCompare(b.almacen.clave, "es"));
  }, [almacenes.datos, movimientos.datos, proyectos.datos, estado]);
  const activos = almacenes.datos.filter((almacen) => almacen.activo).length;
  const enEdicion = dialogo?.almacenId
    ? almacenes.datos.find((almacen) => almacen.id === dialogo.almacenId)
    : undefined;

  const columnas: ColumnDef<FilaAlmacen>[] = [
    {
      id: "clave",
      header: "Clave",
      accessorFn: (fila) => fila.almacen.clave,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.almacen.clave}</span>
      ),
    },
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (fila) => fila.almacen.nombre,
      cell: ({ row }) => (
        <span className="block max-w-72 truncate font-medium text-texto">
          {row.original.almacen.nombre}
        </span>
      ),
    },
    {
      id: "ubicacion",
      header: "Ubicación",
      accessorFn: (fila) => fila.almacen.ubicacion,
      cell: ({ row }) =>
        row.original.almacen.ubicacion ? (
          <span className="block max-w-56 truncate text-texto-secundario">
            {row.original.almacen.ubicacion}
          </span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    ...(conProyectos
      ? [
          {
            id: "proyecto",
            header: "Proyecto",
            accessorFn: (fila: FilaAlmacen) => fila.proyecto,
            cell: ({ row }: { row: { original: FilaAlmacen } }) =>
              row.original.proyecto ? (
                <span className="block max-w-56 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">General</span>
              ),
          } satisfies ColumnDef<FilaAlmacen>,
        ]
      : []),
    {
      id: "valor",
      header: "Valor del inventario",
      accessorFn: (fila) => fila.valor,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.valor} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => (fila.almacen.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.almacen.activo ? "verde" : "neutro"}
          etiqueta={row.original.almacen.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
  ];

  const botonNuevo = (
    <Button onClick={() => setDialogo({})}>
      <Plus aria-hidden />
      Nuevo almacén
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Almacenes"
        conteo={almacenes.datos.length}
        descripcion="Almacenes generales y de obra de la sucursal, con el valor de lo que guardan."
        acciones={
          <SoloConPermiso permiso="inventario.almacenes.crear">
            {botonNuevo}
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
          <BarraFiltros>
            <PillsFiltro<FiltroEstado>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "todos", etiqueta: "Todos", conteo: almacenes.datos.length },
                { valor: "activos", etiqueta: "Activos", conteo: activos },
                {
                  valor: "inactivos",
                  etiqueta: "Inactivos",
                  conteo: almacenes.datos.length - activos,
                },
              ]}
            />
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(fila) => fila.almacen.id}
            busqueda={{ marcador: "Buscar por clave, nombre o proyecto" }}
            exportar={{ nombreArchivo: "almacenes" }}
            onFilaClick={
              puedeEditar
                ? (fila) => setDialogo({ almacenId: fila.almacen.id })
                : undefined
            }
            filaActivaId={enEdicion?.id}
            filtrosActivos={estado !== "todos"}
            onLimpiarFiltros={() => setEstado("todos")}
            ocultarEnMovil={["ubicacion", "proyecto"]}
            vacio={
              <EmptyState
                icono={Warehouse}
                titulo="Todavía no hay almacenes"
                descripcion="Crea el almacén general de la sucursal para empezar a registrar existencias."
                accion={puedeCrear ? botonNuevo : undefined}
              />
            }
          />
        </div>
      )}

      <DialogoAlmacen
        abierto={dialogo !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogo(null)}
        almacen={enEdicion}
        almacenes={almacenes.datos}
      />
    </>
  );
}
