"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { MotivoDeshabilitado } from "./motivo-deshabilitado";

export interface OpcionLista<T extends string | number> {
  valor: T;
  etiqueta: string;
}

/**
 * Lista desplegable compacta con su etiqueta visible, para pocas opciones
 * (sede, día, hora). Con `motivo` queda deshabilitada y lo muestra debajo,
 * enlazado con `aria-describedby`; `disabled` solo, sin motivo propio, es para
 * cuando quien la usa ya muestra uno compartido. Los catálogos largos van en
 * `SelectorBuscable`.
 */
export function ListaDesplegable<T extends string | number>({
  id,
  etiqueta,
  opciones,
  valor,
  onChange,
  disabled,
  motivo,
}: {
  id: string;
  etiqueta: string;
  opciones: readonly OpcionLista<T>[];
  valor: T;
  onChange: (valor: T) => void;
  disabled?: boolean;
  motivo?: string;
}) {
  const items: Record<string, string> = Object.fromEntries(
    opciones.map((opcion) => [String(opcion.valor), opcion.etiqueta]),
  );
  const idMotivo = `${id}-motivo`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Select
        items={items}
        value={String(valor)}
        disabled={disabled === true || motivo !== undefined}
        onValueChange={(nuevo) => {
          const elegida = opciones.find((opcion) => String(opcion.valor) === nuevo);
          if (elegida) onChange(elegida.valor);
        }}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-describedby={motivo ? idMotivo : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opciones.map((opcion) => (
            <SelectItem key={String(opcion.valor)} value={String(opcion.valor)}>
              {opcion.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
    </div>
  );
}
