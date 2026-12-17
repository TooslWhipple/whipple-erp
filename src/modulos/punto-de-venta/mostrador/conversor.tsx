"use client";

import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import {
  CampoFormulario,
  MotivoDeshabilitado,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatNumero } from "@/nucleo/formato";

import {
  ETIQUETA_UNIDAD_DE_MOSTRADOR,
  convertirCantidad,
  unidadDeMostrador,
  unidadesDeConversion,
  type UnidadDeMostrador,
} from "../dominio/conversion";
import type { ArticuloDeMostrador } from "../datos/lectura";
import { esquemaCantidadDeLinea } from "./esquemas";

const esquema = z.object({ cantidad: esquemaCantidadDeLinea });

/**
 * «Convertir: pieza, kilo, metro» (decisión 10 del sub-plan 14): traduce lo
 * que pide el cliente a la unidad del producto elegido y lo agrega al pedido.
 */
export function Conversor({
  articulo,
  onAgregar,
}: {
  articulo: ArticuloDeMostrador | undefined;
  onAgregar: (cantidad: number) => void;
}) {
  const idMotivo = useId();
  const propia = articulo ? unidadDeMostrador(articulo.producto.unidad) : undefined;
  const unidades = articulo
    ? unidadesDeConversion(articulo.producto.unidad, articulo.peso)
    : [];
  const [elegida, setElegida] = useState<UnidadDeMostrador | undefined>(undefined);
  const unidad = elegida && unidades.includes(elegida) ? elegida : unidades[0];
  const form = useForm<{ cantidad: number }>({
    resolver: zodResolver(esquema),
    defaultValues: { cantidad: Number.NaN },
  });
  const cantidad = useWatch({ control: form.control, name: "cantidad" });
  const convertida =
    articulo && propia && unidad && Number.isFinite(cantidad) && cantidad > 0
      ? convertirCantidad(cantidad, unidad, propia, articulo.peso)
      : undefined;
  const motivo =
    articulo && articulo.existencia <= 0 ? "Sin existencia en el mostrador." : undefined;

  return (
    <SectionCard titulo="Convertir: pieza, kilo, metro">
      {!articulo ? (
        <p className="text-sm text-texto-secundario">
          Elige un producto para convertir lo que pide el cliente.
        </p>
      ) : unidades.length <= 1 || !propia || !unidad ? (
        <p className="text-sm text-texto-secundario">
          {articulo.producto.descripcion}: este producto solo se vende en su unidad (
          {ETIQUETA_UNIDAD[articulo.producto.unidad]}).
        </p>
      ) : (
        <form
          onSubmit={form.handleSubmit(() => {
            if (convertida !== undefined) {
              onAgregar(convertida);
              form.reset({ cantidad: Number.NaN });
            }
          })}
          noValidate
          className="flex flex-col gap-3"
        >
          <p className="text-sm font-medium">{articulo.producto.descripcion}</p>
          <SegmentedControl
            etiqueta="Unidad que pide el cliente"
            opciones={unidades.map((valor) => ({
              valor,
              etiqueta: ETIQUETA_UNIDAD_DE_MOSTRADOR[valor],
            }))}
            valor={unidad}
            onChange={setElegida}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Cantidad que pide el cliente"
              htmlFor="conversor-cantidad"
              error={form.formState.errors.cantidad?.message}
            >
              <Controller
                control={form.control}
                name="cantidad"
                render={({ field }) => (
                  <Input
                    id="conversor-cantidad"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    name={field.name}
                    ref={field.ref}
                    value={Number.isNaN(field.value) ? "" : field.value}
                    onBlur={field.onBlur}
                    onChange={(evento) => field.onChange(evento.target.valueAsNumber)}
                  />
                )}
              />
            </CampoFormulario>
            <div className="flex flex-col justify-end text-sm">
              <span className="text-texto-secundario">Se venden</span>
              <span className="text-base font-semibold tabular-nums">
                {convertida === undefined
                  ? "—"
                  : `${formatNumero(convertida)} ${ETIQUETA_UNIDAD[articulo.producto.unidad]}`}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1">
            <Button
              type="submit"
              variant="outline"
              disabled={motivo !== undefined}
              aria-describedby={motivo ? idMotivo : undefined}
            >
              Agregar al pedido
            </Button>
            {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
          </div>
        </form>
      )}
    </SectionCard>
  );
}
