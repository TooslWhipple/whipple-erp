"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { BookOpen, Pencil, Plus } from "lucide-react";

import {
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  formatCantidad,
  formatFecha,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { empleadosActivos } from "../dominio/plantilla";
import type { Curso, Empleado } from "../dominio/tipos";
import {
  DIAS_DE_AVISO_DE_VIGENCIA,
  ETIQUETA_COBERTURA_DE_EMPLEADO,
  ETIQUETA_ESTADO_VIGENCIA,
  ROTULO_CERTIFICACION,
  TONO_COBERTURA_DE_EMPLEADO,
  TONO_ESTADO_VIGENCIA,
  certificacionesPorVencer,
  coberturaDeEmpleado,
  coberturaObligatoria,
  completasDe,
  completosDelCurso,
  situacionDeEmpleado,
  tipoDeCurso,
  type CertificacionPorVencer,
  type CoberturaDeEmpleado,
} from "../dominio/vigencias";
import { DialogoCurso } from "./dialogo-curso";
import type { DatosDeCapacitacion } from "./use-capacitacion";

const PERMISO_CONFIGURAR = "personal.capacitacion.configurar";

interface FilaCurso {
  curso: Curso;
  completos: number;
}

interface FilaEmpleado {
  empleado: Empleado;
  completas: number;
  total: number;
  cobertura: CoberturaDeEmpleado;
}

/** «4/6»: obligatorias completas entre obligatorias, ambas calculadas. */
function fraccion(completas: number, total: number): string {
  return `${formatNumero(completas)}/${formatNumero(total)}`;
}

const COLUMNAS_POR_VENCER: ColumnDef<CertificacionPorVencer>[] = [
  { id: "empleado", header: "Empleado", accessorFn: (c) => c.empleado.nombre },
  { id: "curso", header: "Certificación", accessorFn: (c) => c.curso.nombre },
  {
    id: "vence",
    header: "Vence",
    accessorFn: (c) => c.vence,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">{formatFecha(row.original.vence)}</span>
    ),
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (c) => ETIQUETA_ESTADO_VIGENCIA[c.estado],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_ESTADO_VIGENCIA[row.original.estado]}
        etiqueta={ETIQUETA_ESTADO_VIGENCIA[row.original.estado]}
      />
    ),
  },
  {
    id: "dias",
    header: "Días",
    accessorFn: (c) => c.dias,
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {row.original.dias < 0
          ? `hace ${formatCantidad(-row.original.dias, "día", "días")}`
          : `en ${formatCantidad(row.original.dias, "día", "días")}`}
      </span>
    ),
    meta: { alinear: "derecha" },
  },
];

const COLUMNAS_EMPLEADO: ColumnDef<FilaEmpleado>[] = [
  { id: "numero", header: "Número", accessorFn: (f) => f.empleado.numero },
  { id: "empleado", header: "Empleado", accessorFn: (f) => f.empleado.nombre },
  {
    id: "obligatorias",
    header: "Obligatorias",
    accessorFn: (f) => f.completas,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {fraccion(row.original.completas, row.original.total)}
      </span>
    ),
    meta: { valorCsv: (f) => fraccion(f.completas, f.total) },
  },
  {
    id: "cobertura",
    header: "Situación",
    accessorFn: (f) => ETIQUETA_COBERTURA_DE_EMPLEADO[f.cobertura],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_COBERTURA_DE_EMPLEADO[row.original.cobertura]}
        etiqueta={ETIQUETA_COBERTURA_DE_EMPLEADO[row.original.cobertura]}
      />
    ),
  },
  {
    id: "departamento",
    header: "Departamento",
    accessorFn: (f) => f.empleado.departamento,
  },
  { id: "puesto", header: "Puesto", accessorFn: (f) => f.empleado.puesto },
];

/**
 * Vista «Cursos y certificaciones» (paso 11 del sub-plan 16b): la cobertura
 * obligatoria, el catálogo de cursos, las certificaciones por vencer y
 * vencidas, y cuántas obligatorias tiene completas cada empleado activo.
 */
export function VistaCursos({ datos }: { datos: DatosDeCapacitacion }) {
  const puedeConfigurar = usePermiso(PERMISO_CONFIGURAR);
  const [dialogo, setDialogo] = useState<{ curso?: Curso } | null>(null);
  const { empleados, cursos, participaciones, hoy, listo } = datos;

  const cobertura = coberturaObligatoria(empleados, cursos, participaciones, hoy);
  const porVencer = certificacionesPorVencer(empleados, cursos, participaciones, hoy);
  const vencidas = porVencer.filter((c) => c.estado === "VENCIDA").length;
  const filasCurso: FilaCurso[] = cursos.map((curso) => ({
    curso,
    completos: completosDelCurso(curso, empleados, participaciones, hoy),
  }));
  const filasEmpleado: FilaEmpleado[] = empleadosActivos(empleados).map((empleado) => {
    const situacion = situacionDeEmpleado(empleado, cursos, participaciones, hoy);
    return {
      empleado,
      completas: completasDe(situacion),
      total: situacion.length,
      cobertura: coberturaDeEmpleado(situacion),
    };
  });

  const columnasCurso: ColumnDef<FilaCurso>[] = [
    { id: "clave", header: "Clave", accessorFn: (f) => f.curso.clave },
    {
      id: "nombre",
      header: "Curso",
      accessorFn: (f) => f.curso.nombre,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="font-medium text-texto">{row.original.curso.nombre}</span>
          {row.original.curso.activo ? null : (
            <StatusChip tono="neutro" etiqueta="Inactivo" />
          )}
        </span>
      ),
    },
    { id: "tipo", header: "Tipo", accessorFn: (f) => tipoDeCurso(f.curso) },
    {
      id: "vigencia",
      header: "Vigencia",
      accessorFn: (f) => f.curso.vigenciaMeses,
      cell: ({ row }) => {
        const meses = row.original.curso.vigenciaMeses;
        return meses === undefined ? (
          <span className="text-texto-secundario">No vence</span>
        ) : (
          <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
            {formatCantidad(meses, "mes", "meses")}
            <StatusChip tono="azul" etiqueta={ROTULO_CERTIFICACION} />
          </span>
        );
      },
      meta: {
        valorCsv: (f) => f.curso.vigenciaMeses ?? "",
        etiquetaCsv: "Vigencia en meses",
      },
    },
    {
      id: "completos",
      header: "Lo tienen completo",
      accessorFn: (f) => f.completos,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatCantidad(row.original.completos, "empleado", "empleados")}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "accion",
      header: "Acción",
      cell: ({ row }) =>
        puedeConfigurar ? (
          <Button
            size="sm"
            variant="outline"
            onClick={(evento) => {
              evento.stopPropagation();
              setDialogo({ curso: row.original.curso });
            }}
          >
            <Pencil aria-hidden />
            Editar
          </Button>
        ) : null,
    },
  ];

  const botonNuevo = (
    <SoloConPermiso permiso={PERMISO_CONFIGURAR}>
      <Button onClick={() => setDialogo({})}>
        <Plus aria-hidden />
        Nuevo curso
      </Button>
    </SoloConPermiso>
  );

  return (
    <>
      {listo && cursos.length === 0 ? (
        <EmptyState
          icono={BookOpen}
          titulo="Sin cursos"
          descripcion="Da de alta los cursos obligatorios y las certificaciones con su vigencia para medir la capacitación."
          accion={botonNuevo}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Capacitación obligatoria"
              valor={formatNumero(cobertura.obligatorias)}
              subtexto={`${formatCantidad(empleadosActivos(empleados).length, "empleado activo", "empleados activos")} por sus cursos obligatorios`}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Completas"
              valor={fraccion(cobertura.completas, cobertura.obligatorias)}
              subtexto={
                cobertura.obligatorias === 0
                  ? "Sin cursos obligatorios"
                  : formatPorcentaje(cobertura.completas / cobertura.obligatorias)
              }
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Certificaciones por vencer"
              valor={formatNumero(porVencer.length - vencidas)}
              subtexto={`En ${formatCantidad(DIAS_DE_AVISO_DE_VIGENCIA, "día", "días")} o menos · ${formatCantidad(vencidas, "vencida", "vencidas")}`}
              tono={vencidas > 0 ? "peligro" : porVencer.length > 0 ? "alerta" : "neutro"}
              cargando={!listo}
            />
          </KpiRow>
          <SectionCard titulo="Cursos" extra={botonNuevo} sinPadding>
            <DataTable
              columnas={columnasCurso}
              datos={filasCurso}
              cargando={!listo}
              tamanoPagina={10}
              exportar={{ nombreArchivo: "cursos" }}
              idDeFila={(f) => f.curso.id}
              onFilaClick={
                puedeConfigurar ? (f) => setDialogo({ curso: f.curso }) : undefined
              }
              ocultarEnMovil={["vigencia", "completos", "accion"]}
            />
          </SectionCard>
          <SectionCard titulo="Certificaciones por vencer y vencidas" sinPadding>
            <DataTable
              columnas={COLUMNAS_POR_VENCER}
              datos={porVencer}
              cargando={!listo}
              tamanoPagina={10}
              exportar={{ nombreArchivo: "certificaciones-por-vencer" }}
              idDeFila={(c) => c.participacion.id}
              ocultarEnMovil={["dias"]}
              vacio={
                <EmptyState
                  icono={BookOpen}
                  titulo="Ninguna por vencer"
                  descripcion={`Aquí salen las certificaciones que vencen en ${formatCantidad(DIAS_DE_AVISO_DE_VIGENCIA, "día", "días")} o menos y las ya vencidas.`}
                />
              }
            />
          </SectionCard>
          <SectionCard titulo="Obligatorias por empleado" sinPadding>
            <DataTable
              columnas={COLUMNAS_EMPLEADO}
              datos={filasEmpleado}
              cargando={!listo}
              tamanoPagina={10}
              busqueda={{ marcador: "Buscar por número, nombre o departamento" }}
              exportar={{ nombreArchivo: "obligatorias-por-empleado" }}
              idDeFila={(f) => f.empleado.id}
              ocultarEnMovil={["departamento", "puesto"]}
            />
          </SectionCard>
        </div>
      )}
      {dialogo ? (
        <DialogoCurso curso={dialogo.curso} onCerrar={() => setDialogo(null)} />
      ) : null}
    </>
  );
}
