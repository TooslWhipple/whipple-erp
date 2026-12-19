import { crearRepositorio, type Repositorio } from "../datos/repositorio";
import {
  COLECCION_BITACORA,
  PREFIJO_BITACORA,
  escribirEvento,
  type EventoBitacora,
  type NuevoEvento,
} from "../datos/eventos";

export type { AccionBitacora, EventoBitacora } from "../datos/eventos";

/** Bitácora de la empresa: no se filtra por sucursal y no se registra a sí misma. */
export const repoBitacora: Repositorio<EventoBitacora> = crearRepositorio<EventoBitacora>(
  {
    coleccion: COLECCION_BITACORA,
    etiqueta: "Bitácora",
    prefijoId: PREFIJO_BITACORA,
    semilla: () => [],
    sinBitacora: true,
    describir: (evento) => evento.descripcion,
  },
);

/** Registra un evento que no sale de un repositorio (un pago, un cambio de estado, la configuración). */
export async function registrarEvento(evento: NuevoEvento): Promise<void> {
  escribirEvento(evento);
}

/** Datos de un evento de configuración (soluciones, paquetes, datos de la demo) para `registrarEvento`. */
export const EVENTO_CONFIGURACION = {
  accion: "CONFIGURACION",
  coleccion: "nucleo.configuracion",
  etiqueta: "Configuración",
} as const;
