"use client";

import { StatusChip } from "@/components/shared";
import { useBandeja } from "@/components/layout/use-bandeja";
import { MODULOS } from "@/modulos/registro";
import { tareasDelTablero } from "@/modulos/tablero";
import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useConfiguracion, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import { cargarContextoDeOperacion, type ContextoDeOperacion } from "../datos/operacion";
import { intencionesVisibles } from "../dominio/motor";
import { INTENCIONES_DE_OPERACION } from "./intenciones";

/**
 * Copiloto de operación (captura p08-2). Las alertas salen de la bandeja, ya
 * filtradas para quien está en sesión, y se agrupan igual que en el tablero
 * operativo; con la solución de alertas apagada quedan en `undefined`, porque
 * una lista vacía significa que no hay nada pendiente.
 */
export function PantallaCopilotoDeOperacion() {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const conAlertas = useSolucionActiva("alertas-y-mi-bandeja");
  const bandeja = useBandeja(conAlertas);
  const hoy = hoyReal();
  const consulta = useConsulta(
    ["copiloto", "operacion", hoy, sucursalActivaId, solucionesActivas],
    cargarContextoDeOperacion,
  );

  const contexto: ContextoDeOperacion | undefined =
    consulta.datos && conAlertas
      ? {
          ...consulta.datos,
          alertas: bandeja.alertas,
          grupos: tareasDelTablero(bandeja.alertas, hoy, MODULOS),
        }
      : consulta.datos;

  return (
    <MarcoDelCopiloto
      titulo="Copiloto de operación"
      descripcion="Qué atender primero, cómo va la operación y los reportes del día."
      acciones={<StatusChip tono="azul" etiqueta="Perfil activo: Dirección" />}
    >
      <Conversacion
        key={sucursalActivaId}
        intenciones={intencionesVisibles(
          INTENCIONES_DE_OPERACION,
          "DIRECCION",
          (permiso) => puede(rol, permiso),
        )}
        contexto={contexto}
        cargando={consulta.cargando || bandeja.cargando}
        error={consulta.error ?? bandeja.error}
        saludo="Respondo con los datos de operación según tu perfil. Si no tengo el dato, te digo qué falta."
      />
    </MarcoDelCopiloto>
  );
}
