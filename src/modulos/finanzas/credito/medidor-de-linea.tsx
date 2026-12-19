import { BarraProgreso, MoneyAmount } from "@/components/shared";
import { formatPorcentaje } from "@/nucleo/formato";

import { TONO_SEMAFORO, type ResumenDeCredito } from "../dominio/credito";

/**
 * Medidor de la línea (diseño propio, por validar con Allan): el disponible
 * como porcentaje del límite, (límite − usado) / límite, con lo usado y lo
 * disponible en pesos. Sin línea no se muestra.
 */
export function MedidorDeLinea({
  resumen,
  compacto,
}: {
  resumen: ResumenDeCredito;
  compacto?: boolean;
}) {
  if (!resumen.linea || resumen.porcentajeDisponible === undefined) return null;
  const tono = TONO_SEMAFORO[resumen.semaforo];
  const porcentaje = formatPorcentaje(resumen.porcentajeDisponible, 0);
  if (compacto) {
    return (
      <BarraProgreso
        valor={resumen.porcentajeDisponible}
        tono={tono === "neutro" ? "marca" : tono}
        etiqueta={`${porcentaje} disponible`}
      />
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-2xl font-semibold tabular-nums">
        {porcentaje}{" "}
        <span className="text-sm font-normal text-texto-secundario">disponible</span>
      </p>
      <BarraProgreso
        valor={resumen.porcentajeDisponible}
        tono={tono === "neutro" ? "marca" : tono}
        etiqueta={`${porcentaje} disponible`}
      />
      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-texto-secundario">Límite</dt>
          <dd>
            <MoneyAmount valor={resumen.linea.limite} />
          </dd>
        </div>
        <div>
          <dt className="text-texto-secundario">Usado</dt>
          <dd>
            <MoneyAmount valor={resumen.usado} />
          </dd>
        </div>
        <div>
          <dt className="text-texto-secundario">Disponible</dt>
          <dd>
            <MoneyAmount valor={resumen.disponible ?? 0} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
