"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarPlus, ClipboardCheck, GraduationCap } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  MotivoDeshabilitado,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatFecha } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { BotonConMotivo, motivoSinSucursal } from "../comun/piezas";
import {
  ESTADOS_DE_PARTICIPACION,
  ETIQUETA_CAUSA,
  ETIQUETA_ESTADO_PARTICIPACION,
  TONO_ESTADO_PARTICIPACION,
  type EstadoDeParticipacion,
} from "../dominio/cumplimiento";
import {
  conteoPorEstado,
  filasDeParticipaciones,
  type FilaParticipacion,
} from "./agregados";
import { DialogoProgramar } from "./dialogo-programar";
import { DialogoResultado } from "./dialogo-resultado";
import type { DatosDeCapacitacion } from "./use-capacitacion";

const TODAS = "TODAS";
type FiltroEstado = EstadoDeParticipacion | typeof TODAS;

const ID_MOTIVO_REGISTRAR = "participaciones-registrar-motivo";

/**
 * Vista «Participaciones» (paso 10 del sub-plan 16b): todas las
 * participaciones con su estado y causa; programar con
 * `personal.capacitacion.programar` y registrar el resultado de las que ya
 * llegaron con `personal.capacitacion.registrar`.
 */
export function VistaParticipaciones({ datos }: { datos: DatosDeCapacitacion }) {
  const { sucursalActivaId } = useSesion();
  const puedeProgramar = usePermiso("personal.capacitacion.programar");
  const puedeRegistrar = usePermiso("personal.capacitacion.registrar");
  const [estado, setEstado] = useState<FiltroEstado>(TODAS);
  const [programando, setProgramando] = useState(false);
  const [registrando, setRegistrando] = useState<FilaParticipacion | null>(null);
  const { participaciones, empleados, cursos, hoy, listo } = datos;

  const todas = filasDeParticipaciones(participaciones, empleados, cursos, hoy);
  const conteo = conteoPorEstado(todas);
  const filas = estado === TODAS ? todas : todas.filter((f) => f.estado === estado);
  const motivoProgramar = motivoSinSucursal(
    sucursalActivaId,
    "el curso se programa en ella.",
  );
  const motivoRegistrar = motivoSinSucursal(
    sucursalActivaId,
    "el resultado se registra en ella.",
  );
  const abrirRegistro = (fila: FilaParticipacion) => {
    if (puedeRegistrar && fila.registrable && motivoRegistrar === undefined) {
      setRegistrando(fila);
    }
  };

  const columnas: ColumnDef<FilaParticipacion>[] = [
    {
      id: "empleado",
      header: "Empleado",
      accessorFn: (f) => `${f.empleado} ${f.numero}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">{row.original.empleado}</span>
          <span className="font-mono text-xs text-texto-secundario">
            {row.original.numero}
          </span>
        </span>
      ),
      meta: { valorCsv: (f) => f.empleado },
    },
    { id: "curso", header: "Curso", accessorFn: (f) => f.curso },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (f) => f.participacion.programadaPara,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFecha(row.original.participacion.programadaPara)}
        </span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_PARTICIPACION[f.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_PARTICIPACION[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_PARTICIPACION[row.original.estado]}
        />
      ),
    },
    {
      id: "causa",
      header: "Causa",
      accessorFn: (f) =>
        f.participacion.causa ? ETIQUETA_CAUSA[f.participacion.causa] : "",
    },
    {
      id: "accion",
      header: "Acción",
      cell: ({ row }) =>
        puedeRegistrar && row.original.registrable ? (
          <Button
            size="sm"
            variant="outline"
            disabled={motivoRegistrar !== undefined}
            aria-describedby={motivoRegistrar ? ID_MOTIVO_REGISTRAR : undefined}
            onClick={(evento) => {
              evento.stopPropagation();
              setRegistrando(row.original);
            }}
          >
            <ClipboardCheck aria-hidden />
            Registrar resultado
          </Button>
        ) : null,
    },
  ];

  const botonProgramar =
    puedeProgramar && listo ? (
      <BotonConMotivo
        id="participaciones-programar-motivo"
        motivo={motivoProgramar}
        onClick={() => setProgramando(true)}
      >
        <CalendarPlus aria-hidden />
        Programar participación
      </BotonConMotivo>
    ) : null;

  return (
    <>
      {listo && participaciones.length === 0 ? (
        <EmptyState
          icono={GraduationCap}
          titulo="Sin participaciones"
          descripcion="Programa la primera con «Programar participación»: elige al empleado, el curso y la fecha. Su resultado se registra a partir de ese día."
          accion={botonProgramar}
        />
      ) : (
        <SectionCard sinPadding>
          <div className="flex flex-col gap-2 px-4 pt-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              {puedeRegistrar && motivoRegistrar ? (
                <MotivoDeshabilitado id={ID_MOTIVO_REGISTRAR} motivo={motivoRegistrar} />
              ) : (
                <span />
              )}
              {botonProgramar}
            </div>
            <BarraFiltros
              onLimpiar={estado === TODAS ? undefined : () => setEstado(TODAS)}
            >
              <PillsFiltro<FiltroEstado>
                etiqueta="Estado de la participación"
                valor={estado}
                onChange={setEstado}
                opciones={[
                  {
                    valor: TODAS,
                    etiqueta: "Todas",
                    conteo: listo ? todas.length : undefined,
                  },
                  ...ESTADOS_DE_PARTICIPACION.map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_ESTADO_PARTICIPACION[valor],
                    conteo: listo ? conteo[valor] : undefined,
                  })),
                ]}
              />
            </BarraFiltros>
          </div>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={!listo}
            busqueda={{ marcador: "Buscar por empleado, número o curso" }}
            exportar={{ nombreArchivo: "participaciones" }}
            idDeFila={(f) => f.participacion.id}
            onFilaClick={abrirRegistro}
            filtrosActivos={estado !== TODAS}
            onLimpiarFiltros={() => setEstado(TODAS)}
            ocultarEnMovil={["causa", "accion"]}
          />
        </SectionCard>
      )}
      {programando ? (
        <DialogoProgramar
          empleados={empleados}
          cursos={cursos}
          hoy={hoy}
          onCerrar={() => setProgramando(false)}
        />
      ) : null}
      {registrando ? (
        <DialogoResultado fila={registrando} onCerrar={() => setRegistrando(null)} />
      ) : null}
    </>
  );
}
