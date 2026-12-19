"use client";

import type { ReactNode } from "react";

import { MoneyAmount, PanelDetalle, StatusChip } from "@/components/shared";
import { formatPorcentaje } from "@/nucleo/formato";
import { solucionDe } from "@/nucleo/modulos/soluciones";

import {
  ETIQUETA_CLASE_PLAZA,
  ETIQUETA_FUENTE_DE_COSTO,
  FUENTES_DE_COSTO,
  SOLUCION_FUENTE_DE_COSTO,
  TONO_CLASE_PLAZA,
  textoDePlazas,
  type FilaDeSucursal,
} from "./agregados";

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <dt className="min-w-0 text-texto-secundario">{etiqueta}</dt>
      <dd className="text-right text-texto">{children}</dd>
    </div>
  );
}

/**
 * Detalle de una sucursal del comparativo: el resultado, el desglose del
 * costo por fuente (con «—» y su motivo si la fuente está apagada) y las
 * plazas con la venta de cada vendedor.
 */
export function DetalleDeCosto({
  fila,
  etiquetaUtilidad,
  onCerrar,
}: {
  fila: FilaDeSucursal | undefined;
  /** De `etiquetaDeUtilidad`: dice qué costos no descuenta. */
  etiquetaUtilidad: string;
  onCerrar: () => void;
}) {
  return (
    <PanelDetalle
      abierto={fila !== undefined}
      onCerrar={onCerrar}
      titulo={fila?.nombre ?? ""}
      subtitulo={fila ? textoDePlazas(fila.resumenDePlazas) : undefined}
      secciones={
        fila
          ? [
              {
                titulo: "Resultado de los últimos 30 días",
                contenido: (
                  <dl className="divide-y divide-borde">
                    <Renglon etiqueta="Venta">
                      <MoneyAmount valor={fila.venta} />
                    </Renglon>
                    <Renglon etiqueta="Costo">
                      <MoneyAmount valor={fila.costo} />
                    </Renglon>
                    <Renglon etiqueta="Costo / venta">
                      {fila.costoSobreVenta === null
                        ? "—"
                        : formatPorcentaje(fila.costoSobreVenta)}
                    </Renglon>
                    <Renglon etiqueta={etiquetaUtilidad}>
                      <MoneyAmount valor={fila.utilidad} conSigno />
                    </Renglon>
                  </dl>
                ),
              },
              {
                titulo: "Desglose del costo",
                contenido: (
                  <dl className="divide-y divide-borde">
                    {FUENTES_DE_COSTO.map((fuente) => {
                      const costo = fila.costos[fuente];
                      return (
                        <Renglon key={fuente} etiqueta={ETIQUETA_FUENTE_DE_COSTO[fuente]}>
                          {costo === null ? (
                            <span className="flex flex-col items-end">
                              <span>—</span>
                              <span className="text-xs text-texto-secundario">
                                Sin dato: «
                                {solucionDe(SOLUCION_FUENTE_DE_COSTO[fuente]).nombre}»
                                está apagada.
                              </span>
                            </span>
                          ) : (
                            <MoneyAmount valor={costo} />
                          )}
                        </Renglon>
                      );
                    })}
                  </dl>
                ),
              },
              {
                titulo: "Plazas",
                contenido:
                  fila.plazas.length === 0 ? (
                    <p className="text-sm text-texto-secundario">
                      Sin vendedores activos en esta sucursal.
                    </p>
                  ) : (
                    <dl className="divide-y divide-borde">
                      {fila.plazas.map((plaza) => (
                        <Renglon key={plaza.vendedorId} etiqueta={plaza.nombre}>
                          <span className="flex flex-wrap items-center justify-end gap-2">
                            <MoneyAmount valor={plaza.venta} />
                            <StatusChip
                              tono={TONO_CLASE_PLAZA[plaza.clase]}
                              etiqueta={ETIQUETA_CLASE_PLAZA[plaza.clase]}
                            />
                          </span>
                        </Renglon>
                      ))}
                    </dl>
                  ),
              },
            ]
          : []
      }
    />
  );
}
