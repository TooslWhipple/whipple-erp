"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import { PERMISO_DE_RENTAS, cargarContextoDePlazas } from "../datos/plazas";
import { intencionesVisibles } from "../dominio/motor";
import { INTENCIONES_DE_PLAZAS, responderPlaza } from "./intenciones";

/**
 * Asistente de plazas (brief, punto 10): preguntas sugeridas sobre ocupación,
 * vacantes, rentas, cartera, vencimientos y reportes, con los datos de la
 * sucursal activa. Una pregunta que nombra una plaza la contesta para ella.
 */
export function PantallaCopilotoDePlazas() {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const verRentas = puede(rol, PERMISO_DE_RENTAS);
  const contexto = useConsulta(
    ["copiloto", "plazas", hoyReal(), sucursalActivaId, solucionesActivas, verRentas],
    () => cargarContextoDePlazas(verRentas),
  );

  return (
    <MarcoDelCopiloto
      titulo="Asistente de plazas"
      descripcion="Pregunta por la ocupación, los locales vacantes, las rentas y los contratos de tus plazas."
    >
      <Conversacion
        key={sucursalActivaId}
        intenciones={intencionesVisibles(INTENCIONES_DE_PLAZAS, "PLAZAS", (permiso) =>
          puede(rol, permiso),
        )}
        contexto={contexto.datos}
        cargando={contexto.cargando}
        error={contexto.error}
        responderLibre={responderPlaza}
        saludo="Pregunta por tus plazas o nombra una para ver cómo va. Respondo con los datos de hoy y te digo de dónde salen."
      />
    </MarcoDelCopiloto>
  );
}
