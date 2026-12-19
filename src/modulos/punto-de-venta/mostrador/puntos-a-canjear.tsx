"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { CampoFormulario, MoneyAmount } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { formatCantidad } from "@/nucleo/formato";

import { esquemaPuntosACanjear } from "./esquemas";

/**
 * «Puntos a canjear» (decisión 23 del sub-plan 14): enteros y hasta el saldo;
 * vacío no canjea. Avisa al pedido solo un valor válido.
 */
export function PuntosACanjear({
  saldo,
  valorEnPesos,
  onChange,
}: {
  saldo: number;
  /** Lo que valen los puntos válidos capturados. */
  valorEnPesos: number;
  onChange: (puntos: number | undefined, valido: boolean) => void;
}) {
  const esquema = useMemo(
    () => z.object({ puntos: esquemaPuntosACanjear(saldo).or(z.nan()) }),
    [saldo],
  );
  const form = useForm<{ puntos: number }>({
    resolver: zodResolver(esquema),
    defaultValues: { puntos: Number.NaN },
    mode: "onChange",
  });
  const puntos = useWatch({ control: form.control, name: "puntos" });
  const error = form.formState.errors.puntos?.message;

  useEffect(() => {
    const valido = esquema.safeParse({ puntos }).success;
    onChange(valido && Number.isFinite(puntos) ? puntos : undefined, valido);
  }, [esquema, puntos, onChange]);

  return (
    <CampoFormulario
      etiqueta="Puntos a canjear"
      htmlFor="mostrador-puntos"
      error={error}
      ayuda={
        <>
          Saldo: {formatCantidad(saldo, "punto", "puntos")}
          {valorEnPesos > 0 ? (
            <>
              {" "}
              · descuento de <MoneyAmount valor={valorEnPesos} />
            </>
          ) : null}
        </>
      }
    >
      <Controller
        control={form.control}
        name="puntos"
        render={({ field }) => (
          <Input
            id="mostrador-puntos"
            type="number"
            inputMode="numeric"
            min={1}
            max={saldo}
            step={1}
            aria-invalid={error ? true : undefined}
            name={field.name}
            ref={field.ref}
            value={Number.isNaN(field.value) ? "" : field.value}
            onBlur={field.onBlur}
            onChange={(evento) => field.onChange(evento.target.valueAsNumber)}
          />
        )}
      />
    </CampoFormulario>
  );
}
