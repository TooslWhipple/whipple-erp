"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { BellOff, CheckCheck } from "lucide-react";

import { useBandeja } from "@/components/layout/use-bandeja";
import {
  BarraFiltros,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MODULOS } from "@/modulos/registro";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { usePorSucursal } from "@/nucleo/sesion/use-por-sucursal";

import { etiquetaDeDias, resumenDeTareas, tareasDelTablero } from "./agregados";
import { TarjetaDeTarea } from "./tarjeta-de-tarea";

const TODOS = "todos";
type FiltroModulo = IdModulo | typeof TODOS;

const SOLUCION_ALERTAS = "alertas-y-mi-bandeja";
const RUTA_ALERTAS = "/bandeja/alertas";
const RUTA_CATALOGO = "/administracion/catalogo";

/**
 * Tablero operativo (captura p15-1, decisiones 2 y 3 del sub-plan 17): lo
 * urgente del día reunido por módulo. Las tareas son las alertas urgentes y
 * en atención que la bandeja ya filtró por rol, sucursal, regla y ruta.
 */
export function PantallaTableroOperativo() {
  const clienteConsultas = useQueryClient();
  const conAlertas = useSolucionActiva(SOLUCION_ALERTAS);
  const bandeja = useBandeja(conAlertas);
  const [modulo, setModulo] = usePorSucursal<FiltroModulo>(TODOS);
  const hoy = hoyReal();

  const grupos = tareasDelTablero(bandeja.alertas, hoy, MODULOS);
  const resumen = resumenDeTareas(grupos, bandeja.alertas);
  const moduloVigente = grupos.some((g) => g.modulo === modulo) ? modulo : TODOS;
  const visibles =
    moduloVigente === TODOS ? grupos : grupos.filter((g) => g.modulo === moduloVigente);
  const listo = conAlertas && !bandeja.cargando;

  const verTodas =
    listo && bandeja.esAccesible(RUTA_ALERTAS) ? (
      <Link href={RUTA_ALERTAS} className={buttonVariants({ variant: "outline" })}>
        Ver todas ({formatNumero(resumen.total)})
      </Link>
    ) : null;

  const descripcion = listo
    ? `${formatCantidad(resumen.urgentes, "tarea urgente", "tareas urgentes")} y ${formatNumero(
        resumen.atencion,
      )} en atención. Lo que vence primero sale arriba.`
    : "Lo urgente del día reunido por área, de lo más vencido a lo menos.";

  if (!conAlertas) {
    const nombre = solucionDe(SOLUCION_ALERTAS).nombre;
    return (
      <>
        <PageHeader titulo="Tablero operativo" descripcion={descripcion} />
        <SectionCard>
          <EmptyState
            icono={BellOff}
            titulo={`Prende «${nombre}» para ver las tareas urgentes`}
            descripcion="Las tareas del tablero operativo son las alertas de cada módulo; sin esa solución no se calculan."
            accion={
              bandeja.esAccesible(RUTA_CATALOGO) ? (
                <Link
                  href={RUTA_CATALOGO}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Ir al Catálogo de soluciones
                </Link>
              ) : null
            }
          />
        </SectionCard>
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Tablero operativo"
        descripcion={descripcion}
        acciones={verTodas}
      />

      {bandeja.error ? (
        <EstadoError
          error={bandeja.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Urgentes"
              valor={formatNumero(resumen.urgentes)}
              tono={resumen.urgentes > 0 ? "peligro" : "neutro"}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="En atención"
              valor={formatNumero(resumen.atencion)}
              tono={resumen.atencion > 0 ? "alerta" : "neutro"}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="Módulos con pendientes"
              valor={formatNumero(grupos.length)}
              cargando={!listo}
            />
            <KpiCard
              etiqueta="La más antigua"
              valor={
                resumen.masAntigua === null ? "—" : etiquetaDeDias(resumen.masAntigua)
              }
              tono={
                resumen.masAntigua !== null && resumen.masAntigua > 0
                  ? "peligro"
                  : "neutro"
              }
              cargando={!listo}
            />
          </KpiRow>

          {!listo ? (
            <Skeleton className="h-64 w-full" />
          ) : grupos.length === 0 ? (
            <SectionCard>
              <EmptyState
                icono={CheckCheck}
                titulo="Nada urgente hoy"
                descripcion="Cuando una regla detecte algo urgente o que necesita atención, aparece aquí."
              />
            </SectionCard>
          ) : (
            <>
              <BarraFiltros
                onLimpiar={moduloVigente === TODOS ? undefined : () => setModulo(TODOS)}
              >
                <PillsFiltro<FiltroModulo>
                  etiqueta="Módulo"
                  valor={moduloVigente}
                  onChange={setModulo}
                  opciones={[
                    {
                      valor: TODOS,
                      etiqueta: "Todos",
                      conteo: resumen.urgentes + resumen.atencion,
                    },
                    ...grupos.map((grupo) => ({
                      valor: grupo.modulo,
                      etiqueta: grupo.nombre,
                      conteo: grupo.tareas.length,
                    })),
                  ]}
                />
              </BarraFiltros>
              {visibles.map((grupo) => (
                <SectionCard
                  key={grupo.modulo}
                  titulo={
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {grupo.nombre}
                      <span className="text-sm font-normal text-texto-secundario">
                        {formatCantidad(grupo.tareas.length, "tarea", "tareas")}
                      </span>
                    </span>
                  }
                >
                  <ul className="flex flex-col gap-2">
                    {grupo.tareas.map((tarea) => (
                      <TarjetaDeTarea key={tarea.alerta.id} tarea={tarea} />
                    ))}
                  </ul>
                </SectionCard>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
