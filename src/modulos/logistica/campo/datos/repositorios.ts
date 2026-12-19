import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatCantidad } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_ACCION, type AccionEnCola } from "../dominio/asesores";
import type { EntregaDeParada } from "../dominio/entrega";

/*
 * Colecciones propias de la app de campo (decisiones 3 y 11 del sub-plan 11b).
 * Las dos son de sucursal y empiezan vacías: las llena la operación del día.
 */

/** Una fila por parada entregada o no entregada: evidencia, firma, encuesta y motivo. */
export const repoEntregas: Repositorio<EntregaDeParada> =
  crearRepositorio<EntregaDeParada>({
    coleccion: "logistica.entregas",
    etiqueta: "Entregas de reparto",
    prefijoId: "ent",
    porSucursal: true,
    semilla: () => [],
    describir: (entrega) =>
      `Parada ${entrega.paradaId} de ${entrega.rutaId}: ${formatCantidad(
        entrega.evidencia.length,
        "foto",
        "fotos",
      )}${entrega.firma ? `, firmada por ${entrega.firma.nombre}` : ""}`,
  });

/** Lo que el asesor captura sin señal, hasta sincronizarlo. */
export const repoColaDeCampo: Repositorio<AccionEnCola> = crearRepositorio<AccionEnCola>({
  coleccion: "logistica.colaDeCampo",
  etiqueta: "Cola sin señal",
  prefijoId: "cla",
  porSucursal: true,
  maximoFilas: 300,
  semilla: () => [],
  describir: (fila) => `${ETIQUETA_TIPO_DE_ACCION[fila.accion.tipo]}: ${fila.estado}`,
});
