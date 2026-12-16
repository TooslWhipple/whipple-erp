"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  EstadoError,
  PageHeader,
  PillsFiltro,
  SegmentedControl,
  VistaTelefono,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS, useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFechaLarga, formatNumero } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { useAlcanceVentas } from "../comun/piezas";
import {
  CATEGORIAS_DE_AGENDA,
  ETIQUETA_CATEGORIA_AGENDA,
  ETIQUETA_PRIORIDAD,
  resumenDeAgenda,
  type ActividadDeAgenda,
} from "../dominio/agenda";
import { agendaDelDia } from "../datos/agenda";
import { marcarActividadHecha } from "../datos/servicios-comercial";
import {
  agruparPorCategoria,
  agruparPorPrioridad,
  conteoPorCategoria,
  enlaceDeActividad,
  filtrarPorCategoria,
  type FiltroCategoria,
  type VistaAgenda,
} from "./agregados";
import { TarjetaActividad } from "./tarjeta-actividad";

const OPCIONES_VISTA: readonly { valor: VistaAgenda; etiqueta: string }[] = [
  { valor: "PRIORIDAD", etiqueta: "Por prioridad" },
  { valor: "CATEGORIA", etiqueta: "Por categoría" },
];

const SIN_ACTIVIDADES: ActividadDeAgenda[] = [];

/**
 * Agenda del día (captura p18-2; decisión 9 del sub-plan 08 del catálogo 88):
 * qué hacer hoy y por qué, ordenado por prioridad. Las reglas de prioridad
 * son diseño propio, por validar con Allan.
 */
export function PantallaAgenda() {
  const alcanceVentas = useAlcanceVentas();
  const verIdentidad = usePermiso("catalogos.identidad.ver");
  const puedeCompletar = usePermiso("ventas.agenda.completar");
  const { rol } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const clienteConsultas = useQueryClient();
  const alcance = { ...alcanceVentas, verIdentidad };
  const agenda = useConsulta(
    [
      "ventas.agenda",
      alcance.usuarioId,
      alcance.verEquipo,
      alcance.verIdentidad,
      solucionesActivas.join(","),
    ],
    () => agendaDelDia(alcance),
  );
  const [filtro, setFiltro] = useState<FiltroCategoria>("TODAS");
  const [vista, setVista] = useState<VistaAgenda>("PRIORIDAD");
  const completar = useMutacion({
    ejecutar: (clave: string) => marcarActividadHecha(clave),
    exito: "Actividad marcada como hecha.",
  });

  const actividades = agenda.datos?.actividades ?? SIN_ACTIVIDADES;
  const hechas = new Set(agenda.datos?.hechas ?? []);
  const resumen = resumenDeAgenda(actividades, hechas);
  const conteo = conteoPorCategoria(actividades);
  const filtradas = filtrarPorCategoria(actividades, filtro);
  const grupos =
    vista === "PRIORIDAD"
      ? agruparPorPrioridad(filtradas, hechas).map((g) => ({
          clave: g.clave,
          titulo: `Prioridad ${ETIQUETA_PRIORIDAD[g.clave].toLowerCase()}`,
          actividades: g.actividades,
        }))
      : agruparPorCategoria(filtradas, hechas).map((g) => ({
          clave: g.clave,
          titulo: ETIQUETA_CATEGORIA_AGENDA[g.clave],
          actividades: g.actividades,
        }));

  return (
    <>
      <PageHeader
        titulo="Agenda del día"
        conteo={actividades.length}
        descripcion="Qué hacer hoy y por qué. Alta: entregas de hoy o atrasadas, cotizaciones que vencen hoy o mañana, recompras atrasadas, clientes con 30 días o más sin contacto (o sin ninguno) y cruces de identidad fuertes. «Marcar como hecha» sustituye a «Registrar entrega»: los pedidos no tienen estados de reparto. Reglas de diseño propio, por validar con Allan."
      />

      {agenda.error ? (
        <EstadoError
          error={agenda.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <VistaTelefono titulo={`Hoy · ${formatFechaLarga(hoy())}`}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-borde bg-superficie p-2">
              <p className="text-xs text-texto-secundario">Pendientes</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatNumero(resumen.pendientes)}
              </p>
            </div>
            <div className="rounded-lg border border-borde bg-superficie p-2">
              <p className="text-xs text-texto-secundario">Prioridad alta</p>
              <p className="text-lg font-semibold text-peligro tabular-nums">
                {formatNumero(resumen.prioridadAlta)}
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-borde bg-superficie p-2">
            <p className="mb-1 text-xs text-texto-secundario">
              Hechas hoy: {formatNumero(resumen.hechas)} de{" "}
              {formatNumero(actividades.length)}
            </p>
            <BarraProgreso
              valor={resumen.porcentajeHechas / 100}
              tono="verde"
              etiqueta="Actividades hechas hoy"
            />
          </div>
          <PillsFiltro<FiltroCategoria>
            etiqueta="Categoría"
            valor={filtro}
            onChange={setFiltro}
            opciones={[
              { valor: "TODAS", etiqueta: "Todas", conteo: actividades.length },
              ...CATEGORIAS_DE_AGENDA.filter((c) => conteo[c] > 0).map((categoria) => ({
                valor: categoria,
                etiqueta: ETIQUETA_CATEGORIA_AGENDA[categoria],
                conteo: conteo[categoria],
              })),
            ]}
          />
          <SegmentedControl<VistaAgenda>
            etiqueta="Agrupar la agenda"
            opciones={OPCIONES_VISTA}
            valor={vista}
            onChange={setVista}
          />
          {agenda.cargando ? (
            <div className="space-y-2">
              <Skeleton className="h-28 rounded-lg" />
              <Skeleton className="h-28 rounded-lg" />
            </div>
          ) : filtradas.length === 0 ? (
            <EmptyState
              icono={CalendarCheck}
              titulo="Nada pendiente por hoy"
              descripcion="No hay entregas, cotizaciones, recompras, seguimientos ni cruces que atender."
            />
          ) : (
            grupos.map((grupo) => (
              <section key={grupo.clave} className="space-y-2">
                <h4 className="text-xs font-medium text-texto-secundario">
                  {grupo.titulo}
                </h4>
                {grupo.actividades.map((actividad) => (
                  <TarjetaActividad
                    key={actividad.clave}
                    actividad={actividad}
                    hecha={hechas.has(actividad.clave)}
                    enlace={enlaceDeActividad(actividad, solucionesActivas, (permiso) =>
                      puede(rol, permiso),
                    )}
                    puedeCompletar={puedeCompletar}
                    completando={completar.pendiente}
                    onCompletar={() => void completar.ejecutar(actividad.clave)}
                  />
                ))}
              </section>
            ))
          )}
        </VistaTelefono>
      )}
    </>
  );
}
