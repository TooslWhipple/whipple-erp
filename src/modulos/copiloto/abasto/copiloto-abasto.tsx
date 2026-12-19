"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import { cargarContextoDeAbasto } from "../datos/abasto";
import { intencionesVisibles } from "../dominio/motor";
import { INTENCIONES_DE_ABASTO } from "./intenciones";

/**
 * Copiloto de abasto (captura p17-1): riesgo de desabasto, contenedores en
 * camino, pedidos detenidos y qué comprar, con los datos de la sucursal activa.
 */
export function PantallaCopilotoDeAbasto() {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const contexto = useConsulta(
    ["copiloto", "abasto", hoyReal(), sucursalActivaId, solucionesActivas],
    cargarContextoDeAbasto,
  );

  return (
    <MarcoDelCopiloto
      titulo="Copiloto de abasto"
      descripcion="Qué se acaba, qué viene en camino y qué está detenido, con los datos de hoy."
    >
      <Conversacion
        key={sucursalActivaId}
        intenciones={intencionesVisibles(INTENCIONES_DE_ABASTO, "COMPRAS", (permiso) =>
          puede(rol, permiso),
        )}
        contexto={contexto.datos}
        cargando={contexto.cargando}
        error={contexto.error}
        saludo="Pregunta por tu abasto, tus embarques o tus pedidos detenidos. Respondo con los datos de hoy y te digo de dónde salen."
      />
    </MarcoDelCopiloto>
  );
}
