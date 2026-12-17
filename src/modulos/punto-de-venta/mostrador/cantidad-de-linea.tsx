"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";

import { esquemaCantidadDeLinea } from "./esquemas";

/** Cantidad editable de una partida: solo un número mayor que cero cambia el pedido. */
export function CantidadDeLinea({
  id,
  etiqueta,
  cantidad,
  onCambiar,
}: {
  id: string;
  etiqueta: string;
  cantidad: number;
  onCambiar: (cantidad: number) => void;
}) {
  const [texto, setTexto] = useState(String(cantidad));
  const [anterior, setAnterior] = useState(cantidad);
  if (anterior !== cantidad) {
    setAnterior(cantidad);
    setTexto(String(cantidad));
  }
  const valida = esquemaCantidadDeLinea.safeParse(Number(texto)).success;
  return (
    <Input
      id={id}
      aria-label={etiqueta}
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      value={texto}
      aria-invalid={valida ? undefined : true}
      className="w-24 text-right tabular-nums"
      onClick={(evento) => evento.stopPropagation()}
      onChange={(evento) => {
        setTexto(evento.target.value);
        const numero = Number(evento.target.value);
        if (esquemaCantidadDeLinea.safeParse(numero).success) onCambiar(numero);
      }}
    />
  );
}
