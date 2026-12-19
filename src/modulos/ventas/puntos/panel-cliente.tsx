"use client";

import { useState } from "react";
import { Gift } from "lucide-react";

import {
  MoneyAmount,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatCantidad, formatFecha, formatNumero } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_VENTA, TONO_TIPO_DE_VENTA } from "../dominio/descuentos";
import {
  ETIQUETA_MOVIMIENTO_DE_PUNTOS,
  TONO_MOVIMIENTO_DE_PUNTOS,
  type MovimientoDePuntos,
  type ReglaDePuntos,
} from "../dominio/puntos";
import type { FilaDeCliente } from "./agregados";
import { DialogoCanje } from "./dialogo-canje";

const ID_MOTIVO_CANJE = "puntos-canje-motivo";

/** Movimientos de un cliente (acumular, canjear y caducar, con su lote) y el canje. */
export function PanelCliente({
  fila,
  movimientos,
  regla,
  vence,
  sinSucursal,
  onCerrar,
}: {
  fila?: FilaDeCliente;
  movimientos: readonly MovimientoDePuntos[];
  regla?: ReglaDePuntos;
  /** «31/12/AAAA» ya formateado. */
  vence: string;
  sinSucursal: boolean;
  onCerrar: () => void;
}) {
  const [canjeando, setCanjeando] = useState(false);
  const propios = fila
    ? movimientos
        .filter((m) => m.clienteId === fila.clienteId)
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
    : [];
  const motivoCanje = !fila
    ? undefined
    : sinSucursal
      ? "Elige una sucursal: el canje se registra en la tuya."
      : fila.saldo <= 0
        ? "El cliente no tiene puntos vigentes para canjear."
        : !regla
          ? "Falta la equivalencia del tipo de venta del cliente."
          : undefined;

  return (
    <>
      <PanelDetalle
        abierto={fila !== undefined}
        onCerrar={onCerrar}
        titulo={fila?.nombre ?? ""}
        subtitulo={fila ? `Vence el ${vence}` : undefined}
        estado={
          fila ? (
            <StatusChip
              tono={TONO_TIPO_DE_VENTA[fila.tipoDeVenta]}
              etiqueta={ETIQUETA_TIPO_DE_VENTA[fila.tipoDeVenta]}
            />
          ) : undefined
        }
        secciones={
          fila
            ? [
                {
                  titulo: "Saldo vigente",
                  contenido: (
                    <p>
                      <span className="text-lg font-semibold tabular-nums">
                        {formatCantidad(fila.saldo, "punto", "puntos")}
                      </span>{" "}
                      · <MoneyAmount valor={fila.valorEnPesos} />
                    </p>
                  ),
                },
                {
                  titulo: "Movimientos",
                  contenido: (
                    <ul className="flex flex-col divide-y divide-borde">
                      {propios.map((m) => (
                        <li key={m.id} className="flex flex-col gap-1 py-2">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <StatusChip
                              tono={TONO_MOVIMIENTO_DE_PUNTOS[m.tipo]}
                              etiqueta={ETIQUETA_MOVIMIENTO_DE_PUNTOS[m.tipo]}
                            />
                            <span className="font-medium tabular-nums">
                              {m.tipo === "ACUMULAR" ? "+" : "−"}
                              {formatNumero(m.puntos)}
                            </span>
                          </span>
                          <span className="text-xs text-texto-secundario">
                            {formatFecha(m.fecha)} · lote {m.anioDeLote} · {m.referencia}
                            {m.valorEnPesos !== undefined ? (
                              <>
                                {" · "}
                                <MoneyAmount valor={m.valorEnPesos} />
                              </>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []
        }
        acciones={
          fila ? (
            <SoloConPermiso permiso="ventas.puntos.canjear">
              <div className="flex flex-col gap-1">
                <Button
                  disabled={motivoCanje !== undefined}
                  aria-describedby={motivoCanje ? ID_MOTIVO_CANJE : undefined}
                  onClick={() => setCanjeando(true)}
                >
                  <Gift aria-hidden />
                  Canjear puntos
                </Button>
                {motivoCanje ? (
                  <MotivoDeshabilitado id={ID_MOTIVO_CANJE} motivo={motivoCanje} />
                ) : null}
              </div>
            </SoloConPermiso>
          ) : undefined
        }
      />
      {fila && regla ? (
        <DialogoCanje
          abierto={canjeando}
          onAbiertoChange={setCanjeando}
          clienteId={fila.clienteId}
          nombre={fila.nombre}
          regla={regla}
        />
      ) : null}
    </>
  );
}
