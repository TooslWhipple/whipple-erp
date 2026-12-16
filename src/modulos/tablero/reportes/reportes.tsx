"use client";

import { useState } from "react";
import Link from "next/link";
import { FileChartColumn } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { hoy } from "@/nucleo/fechas";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { PERMISOS_TABLERO, RUTAS_TABLERO } from "../tablero/agregados";
import { GRUPOS_REPORTE, PERMISO_EXPORTAR, reportesVisibles } from "./definiciones";
import type { IdReporte } from "./tipos";
import { VisorReporte } from "./visor-reporte";

/**
 * Centro de reportes: la lista de reportes visibles, agrupada por módulo, y el
 * reporte elegido con su periodo, gráfica y tabla.
 */
export function PantallaReportes() {
  const { rol, sucursalActivaId } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const [elegidoId, setElegidoId] = useState<IdReporte | null>(null);
  const fechaHoy = hoy();

  const visibles = reportesVisibles(modulosActivos, rol, solucionesActivas);
  const elegido = visibles.find((reporte) => reporte.id === elegidoId) ?? visibles[0];
  const grupos = GRUPOS_REPORTE.map((grupo) => ({
    ...grupo,
    reportes: visibles.filter((reporte) => reporte.grupo === grupo.id),
  })).filter((grupo) => grupo.reportes.length > 0);

  return (
    <>
      <PageHeader
        titulo="Reportes"
        conteo={visibles.length}
        descripcion="Cifras de cada módulo por periodo, con su gráfica y su tabla para descargar."
      />

      {elegido === undefined ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <EmptyState
            icono={FileChartColumn}
            titulo="No hay reportes para tu rol"
            descripcion="Los reportes aparecen cuando su módulo está encendido y tu rol puede ver la pantalla de la que salen sus cifras."
            accion={
              puede(rol, PERMISOS_TABLERO.modulos) ? (
                <Link
                  href={RUTAS_TABLERO.modulos}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Ir al Catálogo de soluciones
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav
            aria-label="Lista de reportes"
            className="flex flex-col gap-4 self-start rounded-lg border border-borde bg-superficie p-3"
          >
            {grupos.map((grupo) => (
              <div key={grupo.id} className="flex flex-col gap-1">
                <h2 className="px-2 text-xs font-medium text-texto-secundario">
                  {grupo.etiqueta}
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {grupo.reportes.map((reporte) => {
                    const activo = reporte.id === elegido.id;
                    return (
                      <li key={reporte.id}>
                        <button
                          type="button"
                          aria-current={activo ? "true" : undefined}
                          onClick={() => setElegidoId(reporte.id)}
                          className={cn(
                            "flex min-h-11 w-full items-center rounded-md px-2 text-left text-sm text-texto transition-colors duration-150 ease-salida hover:bg-superficie-hundida focus-visible:ring-2 focus-visible:ring-marca focus-visible:ring-offset-2 focus-visible:outline-none lg:min-h-8",
                            activo && "bg-superficie-hundida font-semibold",
                          )}
                        >
                          {reporte.titulo}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <VisorReporte
            key={elegido.id}
            reporte={elegido}
            puedeExportar={puede(rol, PERMISO_EXPORTAR)}
            sucursalActivaId={sucursalActivaId}
            hoy={fechaHoy}
          />
        </div>
      )}
    </>
  );
}
