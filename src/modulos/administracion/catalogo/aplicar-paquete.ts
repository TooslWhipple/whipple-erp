"use client";

import { MODULOS } from "@/modulos/registro";
import { EVENTO_CONFIGURACION, registrarEvento } from "@/nucleo/auditoria/bitacora";
import { useMutacion } from "@/nucleo/datos/hooks";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import {
  paqueteDe,
  solucionesDePaquete,
  type IdPaquete,
} from "@/nucleo/modulos/paquetes";

/**
 * Aplica un paquete a la configuración, lo deja en la bitácora y avisa con un
 * toast. Lo comparten el Catálogo de soluciones y el Recorrido de demo, para
 * que solo un lugar escriba ese evento.
 */
export function useAplicarPaquete() {
  const { aplicarPaquete } = useConfiguracion();
  return useMutacion({
    ejecutar: async (id: IdPaquete) => {
      aplicarPaquete(id);
      const nombre = paqueteDe(id).nombre;
      const cuantas = solucionesDePaquete(id, MODULOS).length;
      await registrarEvento({
        ...EVENTO_CONFIGURACION,
        descripcion: `Aplicó el paquete ${nombre}: ${cuantas} soluciones prendidas.`,
      });
      return nombre;
    },
    exito: (nombre) => `Paquete ${nombre} aplicado.`,
  });
}
