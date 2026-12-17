"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { MailCheck, Pencil, Plus, Power, Send } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  GraficaLineas,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatMonedaCompacta } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import {
  ejecutarTarea,
  repoEjecuciones,
  type EjecucionTarea,
} from "@/nucleo/programador";
import { repoRoles, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { reportesVisibles } from "../reportes/definiciones";
import { alternarReporteProgramado } from "./datos/servicios";
import { repoReportesProgramados } from "./datos/repositorio";
import { reporteDiarioDeDireccion } from "./diario";
import { DialogoReporte } from "./dialogo-reporte";
import {
  TIPOS_DE_REPORTE_PROGRAMABLE,
  TIPO_DIARIO_DE_DIRECCION,
  etiquetaDeFrecuencia,
  nombreDeTipo,
  type ReporteProgramado,
} from "./dominio";
import { leerEntradaDelDiario } from "./lectura-del-diario";
import { PanelNotificaciones } from "./panel-notificaciones";
import { claveDeReporte, tareaDeReporte } from "./tareas";

const NUNCA = "Nunca";

/** Columnas que se ocultan bajo 1024 px. */
const OCULTAS_EN_MOVIL = ["tipo", "destinatarios", "ultima"];

type Edicion = { reporte: ReporteProgramado | undefined } | undefined;

/** La ejecución más reciente de la tarea de cada definición. */
function ultimaEjecucion(
  ejecuciones: readonly EjecucionTarea[],
  reporteId: string,
): EjecucionTarea | undefined {
  const clave = claveDeReporte(reporteId);
  return ejecuciones
    .filter((e) => e.clave === clave)
    .reduce<EjecucionTarea | undefined>(
      (ultima, e) => (ultima === undefined || e.creadoEn > ultima.creadoEn ? e : ultima),
      undefined,
    );
}

/** Panel del reporte diario de dirección: los cuatro indicadores y la venta de ocho semanas. */
function PanelDiario() {
  const { sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const consulta = useConsulta(
    ["tablero", "diario", hoy, sucursalActivaId, solucionesActivas],
    () => leerEntradaDelDiario(hoy),
  );
  const resultado = consulta.datos ? reporteDiarioDeDireccion(consulta.datos) : undefined;

  return (
    <SectionCard titulo={nombreDeTipo(TIPO_DIARIO_DE_DIRECCION)}>
      {consulta.error ? (
        <EstadoError
          error={consulta.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {resultado === undefined ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <KpiRow>
              {resultado.indicadores.map((indicador) => (
                <KpiCard
                  key={indicador.clave}
                  etiqueta={indicador.etiqueta}
                  valor={indicador.texto}
                  tono={indicador.tono}
                />
              ))}
            </KpiRow>
          )}
          {resultado === undefined ? null : resultado.semanas.length === 0 ? (
            <p className="text-sm text-texto-secundario">
              Sin dato de ventas: «{solucionDe("ventas-y-crm").nombre}» está apagada.
            </p>
          ) : (
            <GraficaLineas
              datos={resultado.semanas.map((s) => ({
                semana: formatFecha(s.semana),
                venta: s.total,
              }))}
              claveX="semana"
              series={[
                { clave: "venta", etiqueta: "Venta de la semana", tono: "serie1" },
              ]}
              formatoValor={formatMonedaCompacta}
              etiqueta="Venta de las últimas ocho semanas de la sucursal activa"
              alto={220}
            />
          )}
        </div>
      )}
    </SectionCard>
  );
}

/**
 * Reportes programados (captura p22-2, decisiones 9 a 13 del sub-plan 17):
 * el reporte diario de dirección, las notificaciones que el sistema ya envía
 * y las definiciones que se envían solas por correo. El correo es simulado.
 */
export function PantallaReportesProgramados() {
  const clienteConsultas = useQueryClient();
  const { rol } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const reportes = useLista(repoReportesProgramados);
  const usuarios = useLista(repoUsuarios);
  const roles = useLista(repoRoles);
  const sucursales = useLista(repoSucursales);
  const ejecuciones = useLista(repoEjecuciones);
  const [edicion, setEdicion] = useState<Edicion>(undefined);
  const [porEnviar, setPorEnviar] = useState<ReporteProgramado | undefined>(undefined);

  const enviar = useMutacion({
    ejecutar: (reporte: ReporteProgramado) =>
      ejecutarTarea(tareaDeReporte(reporte, { forzar: true }), false),
    exito: (ejecucion) => `Envío del reporte: ${ejecucion.resumen}.`,
  });
  const alternar = useMutacion({
    ejecutar: (reporte: ReporteProgramado) => alternarReporteProgramado(reporte.id),
    exito: (reporte) =>
      reporte.activo
        ? `«${reporte.nombre}» activado.`
        : `«${reporte.nombre}» desactivado.`,
  });

  const consultas = [reportes, usuarios, roles, sucursales, ejecuciones];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;
  const listo = !cargando && error === null;
  const sucursalesActivas = sucursales.datos.filter((s) => s.activa).length;
  const visibles = new Set(
    reportesVisibles(modulosActivos, rol, solucionesActivas).map((r) => r.id),
  );
  const tipos = TIPOS_DE_REPORTE_PROGRAMABLE.filter(
    (t) => t.tipo === TIPO_DIARIO_DE_DIRECCION || visibles.has(t.tipo),
  );

  const nombreDeUsuario = (id: string) =>
    usuarios.datos.find((u) => u.id === id)?.nombre ?? id;

  const columnas: ColumnDef<ReporteProgramado>[] = [
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (r) => r.nombre,
      cell: ({ row }) => (
        <span className="font-medium text-texto">{row.original.nombre}</span>
      ),
    },
    {
      id: "tipo",
      header: "Reporte",
      accessorFn: (r) => nombreDeTipo(r.tipo),
    },
    {
      id: "frecuencia",
      header: "Frecuencia",
      accessorFn: (r) => etiquetaDeFrecuencia(r),
    },
    {
      id: "destinatarios",
      header: "Destinatarios",
      accessorFn: (r) => r.destinatarioIds.map(nombreDeUsuario).join(", "),
      meta: { textoLargo: true },
    },
    {
      id: "ultima",
      header: "Última ejecución",
      accessorFn: (r) => {
        const ultima = ultimaEjecucion(ejecuciones.datos, r.id);
        return ultima ? `${formatFecha(ultima.fecha)} · ${ultima.resumen}` : NUNCA;
      },
      meta: { textoLargo: true },
    },
    {
      id: "activo",
      header: "Estado",
      accessorFn: (r) => (r.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.activo ? "verde" : "neutro"}
          etiqueta={row.original.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-wrap justify-end gap-1.5">
          <SoloConPermiso permiso="tablero.programados.ejecutar">
            <Button
              variant="outline"
              size="sm"
              disabled={enviar.pendiente}
              onClick={(e) => {
                e.stopPropagation();
                setPorEnviar(row.original);
              }}
            >
              <Send aria-hidden />
              Enviar ahora
            </Button>
          </SoloConPermiso>
          <SoloConPermiso permiso="tablero.programados.editar">
            <Button
              variant="outline"
              size="sm"
              disabled={alternar.pendiente}
              onClick={(e) => {
                e.stopPropagation();
                void alternar.ejecutar(row.original);
              }}
            >
              <Power aria-hidden />
              {row.original.activo ? "Desactivar" : "Activar"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setEdicion({ reporte: row.original });
              }}
            >
              <Pencil aria-hidden />
              Editar
            </Button>
          </SoloConPermiso>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Reportes programados"
        conteo={listo ? reportes.datos.length : undefined}
        descripcion="Reportes y avisos que se envían solos por correo, una vez al día y por sucursal activa, al abrir el ERP."
        acciones={
          <>
            <InsigniaDemostracion />
            <SoloConPermiso permiso="tablero.programados.crear">
              <Button onClick={() => setEdicion({ reporte: undefined })}>
                <Plus aria-hidden />
                Nuevo reporte
              </Button>
            </SoloConPermiso>
          </>
        }
      />

      <PanelDiario />
      <PanelNotificaciones />

      <SectionCard titulo="Reportes programados" sinPadding>
        {error ? (
          <EstadoError
            error={error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        ) : (
          <DataTable
            columnas={columnas}
            datos={reportes.datos}
            cargando={cargando}
            idDeFila={(r) => r.id}
            ocultarEnMovil={OCULTAS_EN_MOVIL}
            vacio={
              <EmptyState
                icono={MailCheck}
                titulo="Sin reportes programados"
                descripcion="Programa un reporte para que llegue solo al correo de quien lo necesita."
              />
            }
          />
        )}
      </SectionCard>

      {listo && edicion ? (
        <DialogoReporte
          reporte={edicion.reporte}
          tipos={tipos}
          usuarios={usuarios.datos}
          roles={roles.datos}
          onCerrar={() => setEdicion(undefined)}
        />
      ) : null}

      <DialogoConfirmar
        abierto={porEnviar !== undefined}
        onAbiertoChange={(abierto) => {
          if (!abierto) setPorEnviar(undefined);
        }}
        titulo={porEnviar ? `Enviar «${porEnviar.nombre}» ahora` : "Enviar ahora"}
        descripcion={
          porEnviar
            ? `Va un correo por sucursal activa (${formatCantidad(
                sucursalesActivas,
                "sucursal",
                "sucursales",
              )}) a ${formatCantidad(
                porEnviar.destinatarioIds.length,
                "destinatario",
                "destinatarios",
              )}, aunque hoy no le toque. El correo es de demostración.`
            : ""
        }
        textoConfirmar="Enviar ahora"
        onConfirmar={async () => {
          if (porEnviar) await enviar.ejecutar(porEnviar);
          setPorEnviar(undefined);
        }}
      />
    </>
  );
}
