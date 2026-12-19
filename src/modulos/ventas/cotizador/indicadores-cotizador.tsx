import { BarraProgreso, KpiCard } from "@/components/shared";
import { formatCantidad, formatMoneda, formatPorcentaje } from "@/nucleo/formato";

import {
  MARGEN_OBJETIVO,
  MARGEN_PISO,
  type DisponibilidadDeLinea,
  type ResumenDelCotizador,
} from "../dominio/cotizador";
import {
  ETIQUETA_NIVEL_DE_MARGEN,
  TONO_KPI_NIVEL_DE_MARGEN,
  TONO_NIVEL_DE_MARGEN,
} from "./agregados";

/**
 * Los tres indicadores de la captura: precio neto contra lista, margen
 * contra objetivo y piso, y disponibilidad. Van en una columna: el cotizador
 * los pinta en su marco lateral, angosto. Sin la existencia (error al
 * leerla), la disponibilidad no se calcula: dice por qué.
 */
export function IndicadoresCotizador({
  resumen,
  disponibilidad,
  cargando,
  errorDisponibilidad,
}: {
  resumen: ResumenDelCotizador;
  disponibilidad: { filas: readonly DisponibilidadDeLinea[]; porcentaje: number };
  cargando: boolean;
  errorDisponibilidad: Error | null;
}) {
  const alcanzan = disponibilidad.filas.filter((fila) => fila.alcanza).length;
  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-borde bg-borde">
      <KpiCard
        etiqueta="Precio neto antes de IVA"
        valor={formatMoneda(resumen.precioNeto)}
        subtexto={`${formatPorcentaje(-resumen.ahorroContraLista)} contra lista de ${formatMoneda(resumen.precioLista)}`}
      />
      <KpiCard
        etiqueta="Margen"
        valor={formatPorcentaje(resumen.margen)}
        tono={TONO_KPI_NIVEL_DE_MARGEN[resumen.nivelDeMargen]}
        subtexto={
          <span className="flex flex-col gap-1.5">
            <span>
              {`objetivo ${formatPorcentaje(MARGEN_OBJETIVO, 0)} · piso ${formatPorcentaje(MARGEN_PISO, 0)} · ${ETIQUETA_NIVEL_DE_MARGEN[resumen.nivelDeMargen]}`}
            </span>
            <BarraProgreso
              valor={resumen.margen / MARGEN_OBJETIVO}
              tono={TONO_NIVEL_DE_MARGEN[resumen.nivelDeMargen]}
              etiqueta="Avance del margen contra el objetivo"
            />
          </span>
        }
      />
      {errorDisponibilidad ? (
        <KpiCard
          etiqueta="Disponibilidad"
          valor="—"
          tono="peligro"
          subtexto={`No se pudo revisar la existencia: ${errorDisponibilidad.message}`}
        />
      ) : (
        <KpiCard
          etiqueta="Disponibilidad"
          valor={formatPorcentaje(disponibilidad.porcentaje, 0)}
          tono={disponibilidad.porcentaje < 1 ? "alerta" : "positivo"}
          subtexto={`${formatCantidad(alcanzan, "producto alcanza", "productos alcanzan")} de ${formatCantidad(disponibilidad.filas.length, "inventariable", "inventariables")}`}
          cargando={cargando}
        />
      )}
    </div>
  );
}
