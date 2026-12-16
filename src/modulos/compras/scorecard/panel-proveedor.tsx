"use client";

import { PanelDetalle, StatusChip } from "@/components/shared";
import { useConsulta } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { Dato, SinDato } from "../comun/piezas";
import { detalleDeScorecard } from "../datos/scorecard-datos";
import {
  CORTE_AMARILLO,
  CORTE_VERDE,
  ETIQUETA_NIVEL_SCORE,
  PESOS_DEL_SCORE,
  PUNTUALIDAD_MINIMA,
  TOLERANCIA_DE_MERMA,
  TONO_NIVEL_SCORE,
  TOPE_SOBREPRECIO,
  TOPE_TASA_DE_DANOS,
  VENTANA_SCORECARD_MESES,
  type ScorecardDeProveedor,
} from "../dominio/scorecard";

/**
 * Detalle de un proveedor en el scorecard (decisión 16): el desglose por
 * orden, sus alertas y el cuadro «Cómo se calcula» con los pesos, la
 * tolerancia y los cortes. Diseño propio, por validar con Allan.
 */
export function PanelScorecard({
  scorecard,
  nombre,
  hoy,
  onCerrar,
}: {
  scorecard: ScorecardDeProveedor;
  nombre: string;
  hoy: string;
  onCerrar: () => void;
}) {
  const detalle = useConsulta(
    ["compras.scorecard.detalle", scorecard.proveedorId, hoy],
    () => detalleDeScorecard(scorecard.proveedorId, hoy),
  );
  const filas = detalle.datos?.filas ?? [];

  const secciones = [
    {
      titulo: "Resumen",
      contenido: (
        <dl>
          <Dato etiqueta="Clase">{scorecard.clase}</Dato>
          <Dato etiqueta="Órdenes evaluadas">{formatNumero(scorecard.ordenes)}</Dato>
          <Dato etiqueta="Puntualidad">{formatPorcentaje(scorecard.puntualidad)}</Dato>
          <Dato etiqueta="Cumplimiento">{formatPorcentaje(scorecard.cumplimiento)}</Dato>
          <Dato etiqueta="Daños">
            {scorecard.tasaDeDanos === null
              ? "Sin dato"
              : formatPorcentaje(scorecard.tasaDeDanos)}
          </Dato>
          <Dato etiqueta="Merma">
            <span
              className={
                scorecard.merma > scorecard.tolerancia ? "text-peligro" : undefined
              }
            >
              {formatPorcentaje(scorecard.merma)}
            </span>{" "}
            contra {formatPorcentaje(scorecard.tolerancia)}
          </Dato>
          <Dato etiqueta="Precio contra lista">
            {scorecard.precioVsLista === null ? (
              <SinDato />
            ) : (
              formatPorcentaje(scorecard.precioVsLista)
            )}
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Alertas",
      contenido:
        scorecard.alertas.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {scorecard.alertas.map((alerta) => (
              <StatusChip key={alerta} tono="rojo" etiqueta={alerta} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-texto-secundario">Sin alertas.</p>
        ),
    },
    {
      titulo: "Órdenes evaluadas",
      contenido: (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-texto-secundario">
              <tr className="border-b border-borde">
                <th className="py-2 pr-2 text-left font-medium">Orden</th>
                <th className="py-2 text-right font-medium">Pedidas</th>
                <th className="py-2 text-right font-medium">Recibidas</th>
                <th className="py-2 text-right font-medium">Dañadas</th>
                <th className="py-2 text-right font-medium">Merma</th>
                <th className="py-2 pl-2 text-left font-medium">A tiempo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={fila.ordenId} className="border-b border-borde last:border-0">
                  <td className="py-2 pr-2">
                    <span className="block font-mono">{fila.folio}</span>
                    <span className="text-xs text-texto-secundario">
                      Comprometida {formatFecha(fila.fechaComprometida)}
                    </span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(fila.piezasPedidas)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(fila.piezasRecibidas)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(fila.piezasDanadas)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatPorcentaje(fila.merma)}
                  </td>
                  <td className="py-2 pl-2">{fila.puntual ? "Sí" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    },
    {
      titulo: "Cómo se calcula",
      contenido: (
        <div className="space-y-2 text-sm text-texto-secundario">
          <p>
            Diseño propio, por validar con Allan. Se evalúan las órdenes de los últimos{" "}
            {VENTANA_SCORECARD_MESES} meses que ya vencieron (comprometidas hasta hoy o
            recibidas), de todas las sucursales.
          </p>
          <p>
            Puntaje de 0 a 100: {formatPorcentaje(PESOS_DEL_SCORE.puntualidad, 0)}{" "}
            puntualidad, {formatPorcentaje(PESOS_DEL_SCORE.cumplimiento, 0)} cumplimiento,{" "}
            {formatPorcentaje(PESOS_DEL_SCORE.calidad, 0)} calidad (cero con{" "}
            {formatPorcentaje(TOPE_TASA_DE_DANOS, 0)} de daños) y{" "}
            {formatPorcentaje(PESOS_DEL_SCORE.precio, 0)} precio (cero con{" "}
            {formatPorcentaje(TOPE_SOBREPRECIO, 0)} sobre la lista). Sin dato, un
            componente no pesa y los demás se reescalan.
          </p>
          <p>
            Merma = lo que se pidió y no llegó útil; tolerancia{" "}
            {formatPorcentaje(TOLERANCIA_DE_MERMA, 0)}. Verde desde {CORTE_VERDE},
            amarillo desde {CORTE_AMARILLO}, rojo debajo. Alerta con puntualidad menor a{" "}
            {formatPorcentaje(PUNTUALIDAD_MINIMA, 0)} o guías sin foto.
          </p>
        </div>
      ),
    },
  ];

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={nombre}
      subtitulo={`Puntaje ${scorecard.score} · clase ${scorecard.clase}`}
      estado={
        <StatusChip
          tono={TONO_NIVEL_SCORE[scorecard.nivel]}
          etiqueta={ETIQUETA_NIVEL_SCORE[scorecard.nivel]}
        />
      }
      secciones={secciones}
    />
  );
}
