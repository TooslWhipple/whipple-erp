"use client";

import { useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import type { Moneda } from "@/nucleo/tipos";

import { interpretarImporte, textoAlEnfocar, textoImporte } from "./campo-moneda-captura";

/**
 * Campo de importe: muestra el valor con separador de miles y dos decimales.
 * Al enfocarlo el texto no cambia (ver `textoImporte`); durante la captura se
 * respeta lo escrito y al salir se vuelve a formatear.
 */
export function CampoMoneda({
  id,
  valor,
  onChange,
  moneda = "MXN",
  ...resto
}: {
  id: string;
  valor: number | undefined;
  onChange: (valor: number | undefined) => void;
  moneda?: Moneda;
  disabled?: boolean;
  "aria-invalid"?: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");

  return (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>$</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        id={id}
        inputMode="decimal"
        autoComplete="off"
        className="text-right tabular-nums"
        value={editando ? texto : textoImporte(valor)}
        onFocus={() => {
          setTexto(textoAlEnfocar(valor));
          setEditando(true);
        }}
        onChange={(evento) => {
          setTexto(evento.target.value);
          onChange(interpretarImporte(evento.target.value));
        }}
        onBlur={() => setEditando(false)}
        {...resto}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupText className="text-xs">{moneda}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}
