"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";

import {
  MoneyAmount,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  CONCEPTOS_DE_COSTO,
  ETIQUETA_CONCEPTO_DE_COSTO,
  ETIQUETA_SEMAFORO,
  TONO_SEMAFORO,
  lineaEnPesos,
  type ResumenDeCostos,
} from "../dominio/costos";
import type { ConceptoDeCosto, LineaDeCosto } from "../dominio/tipos";
import { Dato } from "../comun/piezas";
import { DialogoLineaDeCosto } from "./dialogo-linea";

const ID_MOTIVO_EDITAR = "costos-editar-motivo";

/** Un importe en su moneda y, si es en dólares, también en pesos. */
function Importe({
  linea,
  monto,
  enPesos,
}: {
  linea: LineaDeCosto;
  monto: number;
  enPesos: number;
}) {
  return (
    <span className="inline-flex flex-col items-end">
      <MoneyAmount valor={monto} moneda={linea.moneda} />
      {linea.moneda === "USD" ? (
        <span className="text-xs text-texto-secundario">
          ≈ <MoneyAmount valor={enPesos} />
        </span>
      ) : null}
    </span>
  );
}

/**
 * Costos de un embarque (decisiones 9 y 10): una fila por concepto con su
 * presupuesto y su real en su moneda, el tipo de cambio y el equivalente en
 * pesos. Se edita con `comercio-exterior.costos.editar`; sin él, se lee.
 */
export function PanelCostos({
  resumen,
  onCerrar,
}: {
  resumen: ResumenDeCostos | undefined;
  onCerrar: () => void;
}) {
  const { sucursalActivaId } = useSesion();
  const [editando, setEditando] = useState<ConceptoDeCosto | null>(null);

  if (!resumen) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }

  const { embarque, lineas, desviacion } = resumen;
  const motivoEditar =
    sucursalActivaId === null
      ? "Elige la sucursal del embarque para capturar sus costos."
      : undefined;
  const lineaDe = (concepto: ConceptoDeCosto) =>
    lineas.find((l) => l.concepto === concepto);

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={embarque.referencia}
        subtitulo={`${embarque.mercancia} · ${embarque.naviera}`}
        estado={
          desviacion.semaforo ? (
            <StatusChip
              tono={TONO_SEMAFORO[desviacion.semaforo]}
              etiqueta={ETIQUETA_SEMAFORO[desviacion.semaforo]}
            />
          ) : (
            <StatusChip tono="neutro" etiqueta="Sin costo real" />
          )
        }
        secciones={[
          {
            titulo: "Resumen en pesos",
            contenido: (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <Dato alDerecha etiqueta="Presupuesto total">
                  <MoneyAmount valor={resumen.presupuestoTotalMxn} />
                </Dato>
                <Dato alDerecha etiqueta="Costo real capturado">
                  <MoneyAmount valor={resumen.realParcialMxn} />
                </Dato>
                <Dato alDerecha etiqueta="Presupuesto de lo facturado">
                  <MoneyAmount valor={desviacion.presupuestoMxn} />
                </Dato>
                <Dato alDerecha etiqueta="Diferencia">
                  {desviacion.semaforo ? (
                    <MoneyAmount valor={desviacion.diferenciaMxn} conSigno />
                  ) : (
                    "Sin costo real todavía"
                  )}
                </Dato>
                <Dato alDerecha etiqueta="Desviación">
                  {desviacion.fraccion !== undefined
                    ? formatPorcentaje(desviacion.fraccion)
                    : "Sin valor"}
                </Dato>
              </dl>
            ),
          },
          {
            titulo: "Conceptos",
            contenido: (
              <div className="space-y-3">
                {motivoEditar ? (
                  <SoloConPermiso permiso="comercio-exterior.costos.editar">
                    <MotivoDeshabilitado id={ID_MOTIVO_EDITAR} motivo={motivoEditar} />
                  </SoloConPermiso>
                ) : null}
                <ul className="space-y-2">
                  {CONCEPTOS_DE_COSTO.map((concepto) => {
                    const linea = lineaDe(concepto);
                    const pesos = linea ? lineaEnPesos(linea) : undefined;
                    return (
                      <li key={concepto} className="rounded-md border border-borde p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {ETIQUETA_CONCEPTO_DE_COSTO[concepto]}
                          </span>
                          <SoloConPermiso permiso="comercio-exterior.costos.editar">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={motivoEditar !== undefined}
                              aria-describedby={
                                motivoEditar ? ID_MOTIVO_EDITAR : undefined
                              }
                              aria-label={`${linea ? "Editar" : "Capturar"} ${ETIQUETA_CONCEPTO_DE_COSTO[concepto].toLowerCase()}`}
                              onClick={() => setEditando(concepto)}
                            >
                              <Pencil aria-hidden />
                              {linea ? "Editar" : "Capturar"}
                            </Button>
                          </SoloConPermiso>
                        </div>
                        {linea && pesos ? (
                          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                            <Dato alDerecha etiqueta="Presupuesto">
                              <Importe
                                linea={linea}
                                monto={linea.presupuesto}
                                enPesos={pesos.presupuestoMxn}
                              />
                            </Dato>
                            <Dato alDerecha etiqueta="Real">
                              {linea.real !== undefined && pesos.realMxn !== undefined ? (
                                <Importe
                                  linea={linea}
                                  monto={linea.real}
                                  enPesos={pesos.realMxn}
                                />
                              ) : (
                                <span className="text-texto-secundario">
                                  Por facturar
                                </span>
                              )}
                            </Dato>
                            {linea.moneda === "USD" ? (
                              <Dato alDerecha etiqueta="Tipo de cambio">
                                <span className="tabular-nums">
                                  {formatNumero(linea.tipoCambio)}
                                </span>
                              </Dato>
                            ) : null}
                          </dl>
                        ) : (
                          <p className="mt-1 text-sm text-texto-secundario">
                            Sin presupuesto
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ),
          },
        ]}
      />
      {editando ? (
        <DialogoLineaDeCosto
          embarque={embarque}
          concepto={editando}
          linea={lineaDe(editando)}
          onCerrar={() => setEditando(null)}
        />
      ) : null}
    </>
  );
}
