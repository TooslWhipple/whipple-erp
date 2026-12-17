"use client";

import { useState } from "react";

import {
  DialogoConfirmar,
  InsigniaDemostracion,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import {
  ETIQUETA_ESTADO_DE_PESO,
  diferenciaDePeso,
  estadoDePeso,
} from "../dominio/conversion";

/**
 * Báscula simulada (decisión 11 del sub-plan 14): el peso real en línea
 * contra el teórico del pedido. Fuera de tolerancia hay que confirmar antes
 * de cobrar.
 */
export function PanelDeBascula({
  teorico,
  real,
  confirmado,
  onPesarDeNuevo,
  onConfirmar,
}: {
  teorico: number;
  real: number;
  confirmado: boolean;
  onPesarDeNuevo: () => void;
  onConfirmar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const estado = estadoDePeso(teorico, real);
  const diferencia = diferenciaDePeso(teorico, real);

  return (
    <SectionCard titulo="Báscula" extra={<InsigniaDemostracion />}>
      {teorico <= 0 ? (
        <p className="text-sm text-texto-secundario">
          Báscula simulada: agrega productos con peso para pesar el pedido.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-texto-secundario">Báscula simulada</p>
          <div>
            <span className="text-sm text-texto-secundario">Peso real en línea</span>
            <p className="text-2xl font-semibold tabular-nums">{formatNumero(real)} kg</p>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-texto-secundario">Teórico</dt>
              <dd className="tabular-nums">{formatNumero(teorico)} kg</dd>
            </div>
            <div>
              <dt className="text-texto-secundario">Diferencia</dt>
              <dd className="tabular-nums">{formatPorcentaje(diferencia, 2)}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip
              tono={estado === "DENTRO" ? "verde" : confirmado ? "azul" : "ambar"}
              etiqueta={
                estado === "REVISAR" && confirmado
                  ? "Peso confirmado"
                  : ETIQUETA_ESTADO_DE_PESO[estado]
              }
            />
            <Button variant="outline" size="sm" onClick={onPesarDeNuevo}>
              Pesar de nuevo
            </Button>
            {estado === "REVISAR" && !confirmado ? (
              <Button size="sm" onClick={() => setConfirmando(true)}>
                Confirmar peso
              </Button>
            ) : null}
          </div>
        </div>
      )}
      <DialogoConfirmar
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo="Confirmar el peso"
        descripcion={`El peso real se aparta ${formatPorcentaje(Math.abs(diferencia), 2)} del teórico, más que la tolerancia. ¿Continuar con la venta?`}
        textoConfirmar="Continuar"
        onConfirmar={() => {
          onConfirmar();
          setConfirmando(false);
        }}
      />
    </SectionCard>
  );
}
