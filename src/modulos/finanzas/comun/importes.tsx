"use client";

import { CampoFormulario, CampoMoneda, MoneyAmount } from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { redondearCentavos } from "@/nucleo/dinero";
import type { Moneda } from "@/nucleo/tipos";

import { ETIQUETA_MODO_IVA, MODO_MONTO_FIJO, OPCIONES_IVA, ivaSegunModo } from "./iva";
import { RenglonImporte } from "./piezas";

function numero(valor: number): number {
  return Number.isFinite(valor) ? valor : 0;
}

/**
 * Subtotal, IVA (16%, 8%, 0% o monto fijo) y el total calculado a la vista.
 * Presentacional: el formulario que lo usa guarda los valores.
 */
export function CamposImportes({
  idBase,
  moneda,
  subtotal,
  modoIva,
  ivaMonto,
  onSubtotal,
  onModoIva,
  onIvaMonto,
  errorSubtotal,
  errorIva,
  deshabilitado,
}: {
  idBase: string;
  moneda: Moneda;
  subtotal: number;
  modoIva: string;
  ivaMonto: number;
  onSubtotal: (valor: number) => void;
  onModoIva: (modo: string) => void;
  onIvaMonto: (valor: number) => void;
  errorSubtotal?: string;
  errorIva?: string;
  deshabilitado?: boolean;
}) {
  const iva = ivaSegunModo(numero(subtotal), modoIva, numero(ivaMonto));
  const total = redondearCentavos(numero(subtotal) + iva);

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-borde p-4">
      <legend className="px-1 text-xs font-medium text-texto-secundario">Importes</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoFormulario
          etiqueta="Subtotal (sin IVA)"
          htmlFor={`${idBase}-subtotal`}
          requerido
          error={errorSubtotal}
        >
          <CampoMoneda
            id={`${idBase}-subtotal`}
            moneda={moneda}
            valor={Number.isFinite(subtotal) ? subtotal : undefined}
            onChange={(valor) => onSubtotal(valor ?? Number.NaN)}
            disabled={deshabilitado}
            aria-invalid={errorSubtotal ? true : undefined}
          />
        </CampoFormulario>
        <CampoFormulario etiqueta="IVA" htmlFor={`${idBase}-modo-iva`} requerido>
          <Select
            items={ETIQUETA_MODO_IVA}
            value={modoIva}
            disabled={deshabilitado}
            onValueChange={(valor) => onModoIva(valor === null ? modoIva : String(valor))}
          >
            <SelectTrigger id={`${idBase}-modo-iva`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPCIONES_IVA.map((opcion) => (
                <SelectItem key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CampoFormulario>
        {modoIva === MODO_MONTO_FIJO ? (
          <div className="sm:col-start-2">
            <CampoFormulario
              etiqueta="Monto del IVA"
              htmlFor={`${idBase}-iva-monto`}
              requerido
              error={errorIva}
            >
              <CampoMoneda
                id={`${idBase}-iva-monto`}
                moneda={moneda}
                valor={Number.isFinite(ivaMonto) ? ivaMonto : undefined}
                onChange={(valor) => onIvaMonto(valor ?? Number.NaN)}
                disabled={deshabilitado}
                aria-invalid={errorIva ? true : undefined}
              />
            </CampoFormulario>
          </div>
        ) : null}
      </div>
      <RenglonImporte etiqueta="IVA">
        <MoneyAmount valor={iva} moneda={moneda} />
      </RenglonImporte>
      <RenglonImporte etiqueta="Total" fuerte>
        <MoneyAmount valor={total} moneda={moneda} />
      </RenglonImporte>
    </fieldset>
  );
}
