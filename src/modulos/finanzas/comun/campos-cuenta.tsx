"use client";

import type { ReactNode } from "react";

import { CampoFormulario } from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Moneda } from "@/nucleo/tipos";

import { ETIQUETA_ORIGEN_CUENTA } from "../dominio/cuentas";
import type { OrigenCuenta } from "../dominio/tipos";

export const ETIQUETA_MONEDA: Record<Moneda, string> = {
  MXN: "MXN · Peso mexicano",
  USD: "USD · Dólar estadounidense",
};

const SIN_OPCION = "ninguna";

/** Select de formulario con una opción "ninguno" que se guarda como cadena vacía. */
export function SelectOpcional({
  id,
  valor,
  onChange,
  opciones,
  ninguna,
  disabled,
}: {
  id: string;
  valor: string;
  onChange: (valor: string) => void;
  opciones: readonly { valor: string; etiqueta: string }[];
  ninguna: string;
  disabled?: boolean;
}) {
  const items = Object.fromEntries([
    [SIN_OPCION, ninguna],
    ...opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
  ]);
  return (
    <Select
      items={items}
      value={valor === "" ? SIN_OPCION : valor}
      disabled={disabled}
      onValueChange={(nuevo) =>
        onChange(nuevo === null || nuevo === SIN_OPCION ? "" : String(nuevo))
      }
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={SIN_OPCION}>{ninguna}</SelectItem>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CampoMonedaCuenta({
  id,
  valor,
  onChange,
  disabled,
  ayuda,
}: {
  id: string;
  valor: Moneda;
  onChange: (moneda: Moneda) => void;
  disabled?: boolean;
  ayuda?: ReactNode;
}) {
  return (
    <CampoFormulario etiqueta="Moneda" htmlFor={id} requerido ayuda={ayuda}>
      <Select
        items={ETIQUETA_MONEDA}
        value={valor}
        disabled={disabled}
        onValueChange={(nuevo) => onChange((nuevo as Moneda | null) ?? valor)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(ETIQUETA_MONEDA) as Moneda[]).map((moneda) => (
            <SelectItem key={moneda} value={moneda}>
              {ETIQUETA_MONEDA[moneda]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </CampoFormulario>
  );
}

/** Aviso del diálogo de edición cuando la cuenta viene de otro módulo o del buzón (decisión 13). */
export function AvisoOrigen({
  origen,
  tercero,
}: {
  origen: OrigenCuenta;
  tercero: string;
}) {
  if (origen === "MANUAL") {
    return null;
  }
  const texto =
    origen === "BUZON_SAT"
      ? `Los importes, el ${tercero}, el folio y la moneda vienen de la factura del Buzón SAT.`
      : `Esta cuenta viene de ${ETIQUETA_ORIGEN_CUENTA[origen].toLowerCase()}: aquí solo se editan la descripción, el vencimiento, la categoría y las notas.`;
  return (
    <p className="rounded-md border border-borde bg-superficie-hundida px-3 py-2 text-xs text-texto-secundario sm:col-span-2">
      {texto}
    </p>
  );
}
