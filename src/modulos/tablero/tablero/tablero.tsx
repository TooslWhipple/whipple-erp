"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Gauge } from "lucide-react";

import { EmptyState, EstadoError, PageHeader } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFechaLarga } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import type { Rol } from "@/nucleo/sesion/tipos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  hayAlgunaSeccion,
  motivoSinSecciones,
  seccionesDelTablero,
} from "./agregados";
import { SeccionContabilidad } from "./seccion-contabilidad";
import { SeccionFinanzas } from "./seccion-finanzas";
import { SeccionOperacion } from "./seccion-operacion";
import { SeccionProyectos } from "./seccion-proyectos";
import { SeccionVentas } from "./seccion-ventas";

/** Estado vacío: el rol no tiene indicadores, o los módulos que los dan están apagados. */
function TableroVacio({ rol }: { rol: Rol | undefined }) {
  if (motivoSinSecciones(rol) === "modulos") {
    const enlace = enlaceSiPuede(rol, PERMISOS_TABLERO.modulos, RUTAS_TABLERO.modulos);
    return (
      <EmptyState
        icono={Gauge}
        titulo="Los módulos de tus indicadores están apagados"
        descripcion={
          enlace
            ? "Prende Finanzas, Proyectos, Ventas, Compras, Inventario o Contabilidad en el Catálogo de soluciones para ver sus cifras aquí."
            : "Pide a un administrador que encienda Finanzas, Proyectos, Ventas, Compras, Inventario o Contabilidad."
        }
        accion={
          enlace ? (
            <Link href={enlace} className={buttonVariants({ variant: "outline" })}>
              Ir al Catálogo de soluciones
            </Link>
          ) : undefined
        }
      />
    );
  }
  const enlace = enlaceSiPuede(rol, PERMISOS_TABLERO.roles, RUTAS_TABLERO.roles);
  return (
    <EmptyState
      icono={Gauge}
      titulo="Tu rol no tiene indicadores asignados"
      descripcion={
        enlace
          ? "Da a este rol acceso a las pantallas de origen de cada indicador en Roles y permisos."
          : "Pide a un administrador que te dé acceso a las pantallas de origen de los indicadores."
      }
      accion={
        enlace ? (
          <Link href={enlace} className={buttonVariants({ variant: "outline" })}>
            Ir a Roles y permisos
          </Link>
        ) : undefined
      }
    />
  );
}

function EncabezadoCargando() {
  return (
    <div className="flex flex-col gap-2" aria-busy>
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-4 w-80" />
    </div>
  );
}

/**
 * Tablero directivo: saluda, dice la sucursal y pinta una sección por módulo
 * encendido que el rol puede ver (decisión 1). Cada sección carga sola.
 */
export function PantallaTablero() {
  const { usuario, rol, cargando: cargandoSesion, sucursalActivaId } = useSesion();
  const { modulosActivos, solucionesActivas } = useConfiguracion();
  const sucursales = useLista(repoSucursales);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  if (sucursales.error) {
    return (
      <>
        <PageHeader titulo="Tablero" />
        <EstadoError
          error={sucursales.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      </>
    );
  }

  const secciones = seccionesDelTablero(modulosActivos, rol, solucionesActivas);
  const nombreSucursal =
    sucursalActivaId === null
      ? "Todas las sucursales"
      : (sucursales.datos.find((s) => s.id === sucursalActivaId)?.nombre ?? "Sucursal");
  const primerNombre = usuario?.nombre.split(" ")[0] ?? "";

  return (
    <div className="flex flex-col gap-6">
      {cargandoSesion || sucursales.cargando ? (
        <EncabezadoCargando />
      ) : (
        <PageHeader
          titulo={primerNombre ? `Hola, ${primerNombre}` : "Tablero"}
          descripcion={`${nombreSucursal} · ${formatFechaLarga(fechaHoy)}`}
        />
      )}

      {!hayAlgunaSeccion(secciones) ? (
        <div className="rounded-lg border border-borde bg-superficie">
          <TableroVacio rol={rol} />
        </div>
      ) : (
        <>
          {secciones.finanzas ? (
            <SeccionFinanzas partes={secciones.finanzas} rol={rol} hoy={fechaHoy} />
          ) : null}
          {secciones.proyectos ? (
            <SeccionProyectos partes={secciones.proyectos} rol={rol} hoy={fechaHoy} />
          ) : null}
          {secciones.ventas ? (
            <SeccionVentas rol={rol} hoy={fechaHoy} sucursalActivaId={sucursalActivaId} />
          ) : null}
          {secciones.operacion ? (
            <SeccionOperacion partes={secciones.operacion} rol={rol} />
          ) : null}
          {secciones.contabilidad ? (
            <SeccionContabilidad rol={rol} hoy={fechaHoy} />
          ) : null}
        </>
      )}
    </div>
  );
}
