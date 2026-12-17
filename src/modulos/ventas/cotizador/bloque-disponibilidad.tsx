import { EstadoError, SectionCard, StatusChip } from "@/components/shared";

import type { DisponibilidadDeLinea } from "../dominio/cotizador";
import { textoDeDisponibilidad, tonoDeDisponibilidad } from "./agregados";

/**
 * «Verificación de disponibilidad»: por producto inventariable, lo que
 * necesita la cotización contra lo disponible en la sucursal que surte. Si
 * no se pudo leer la existencia, lo dice en lugar de marcar cero disponibles.
 */
export function BloqueDisponibilidad({
  cargando,
  error,
  onReintentar,
  filas,
  nombres,
  sucursal,
}: {
  cargando: boolean;
  error: Error | null;
  onReintentar: () => void;
  filas: readonly DisponibilidadDeLinea[];
  nombres: ReadonlyMap<string, string>;
  sucursal: string;
}) {
  return (
    <SectionCard titulo="Verificación de disponibilidad">
      <p className="mb-3 text-xs text-texto-secundario">
        Existencia en {sucursal} menos lo comprometido en sus pedidos abiertos.
      </p>
      {error ? (
        <EstadoError error={error} onReintentar={onReintentar} />
      ) : cargando ? (
        <p className="text-sm text-texto-secundario">Revisando la existencia…</p>
      ) : filas.length === 0 ? (
        <p className="text-sm text-texto-secundario">
          Agrega productos inventariables para revisar su existencia.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-borde">
          {filas.map((fila) => (
            <li
              key={fila.productoId}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-sm text-texto">
                {nombres.get(fila.productoId) ?? fila.productoId}
              </span>
              <StatusChip
                tono={tonoDeDisponibilidad(fila)}
                etiqueta={textoDeDisponibilidad(fila)}
              />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
