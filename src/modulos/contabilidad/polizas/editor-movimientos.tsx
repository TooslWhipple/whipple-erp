"use client";

import { useMemo } from "react";
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type UseFormSetValue,
} from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import { CampoMoneda, MoneyAmount, SelectorBuscable } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

import { estaCuadrada, totalesDePoliza } from "../dominio/polizas";
import type { CuentaContable } from "../dominio/tipos";
import { cuentasAfectables } from "./agregados";
import {
  RENGLON_VACIO,
  movimientosCapturados,
  type PolizaFormulario,
  type PolizaValidada,
} from "./esquemas";

/**
 * Renglones de la póliza: cuenta (solo activas y afectables), cargo o abono.
 * Los totales y la diferencia se ven en todo momento.
 */
export function EditorMovimientos({
  control,
  setValue,
  cuentas,
  error,
}: {
  control: Control<PolizaFormulario, unknown, PolizaValidada>;
  setValue: UseFormSetValue<PolizaFormulario>;
  cuentas: readonly CuentaContable[];
  error?: string;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: "movimientos" });
  const renglones = useWatch({ control, name: "movimientos" });
  const opciones = useMemo(
    () =>
      cuentasAfectables(cuentas).map((cuenta) => ({
        valor: cuenta.id,
        etiqueta: `${cuenta.codigo} ${cuenta.nombre}`,
      })),
    [cuentas],
  );
  const capturados = { movimientos: movimientosCapturados(renglones ?? []) };
  const totales = totalesDePoliza(capturados);
  const cuadrada = estaCuadrada(capturados);
  const cuadra = totales.cargos > 0 && cuadrada;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1.5 text-xs font-medium text-texto">Movimientos</legend>
      <div className="hidden grid-cols-[1fr_9rem_9rem_2rem] gap-2 text-xs text-texto-secundario sm:grid">
        <span>Cuenta</span>
        <span className="text-right">Cargo</span>
        <span className="text-right">Abono</span>
        <span />
      </div>
      {fields.map((campo, indice) => (
        <div
          key={campo.id}
          className="grid grid-cols-2 gap-2 border-b border-borde pb-2 sm:grid-cols-[1fr_9rem_9rem_2rem] sm:border-0 sm:pb-0"
        >
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <Label htmlFor={`movimiento-${indice}-cuenta`} className="sr-only">
              Cuenta del renglón {indice + 1}
            </Label>
            <Controller
              control={control}
              name={`movimientos.${indice}.cuentaId`}
              render={({ field }) => (
                <SelectorBuscable
                  id={`movimiento-${indice}-cuenta`}
                  opciones={opciones}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige la cuenta"
                />
              )}
            />
          </div>
          <div>
            <Label htmlFor={`movimiento-${indice}-cargo`} className="sr-only">
              Cargo del renglón {indice + 1}
            </Label>
            <Controller
              control={control}
              name={`movimientos.${indice}.cargo`}
              render={({ field }) => (
                <CampoMoneda
                  id={`movimiento-${indice}-cargo`}
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    if (valor !== undefined && valor > 0) {
                      setValue(`movimientos.${indice}.abono`, undefined);
                    }
                  }}
                />
              )}
            />
          </div>
          <div>
            <Label htmlFor={`movimiento-${indice}-abono`} className="sr-only">
              Abono del renglón {indice + 1}
            </Label>
            <Controller
              control={control}
              name={`movimientos.${indice}.abono`}
              render={({ field }) => (
                <CampoMoneda
                  id={`movimiento-${indice}-abono`}
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    if (valor !== undefined && valor > 0) {
                      setValue(`movimientos.${indice}.cargo`, undefined);
                    }
                  }}
                />
              )}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Quitar el renglón ${indice + 1}`}
            disabled={fields.length === 1}
            onClick={() => remove(indice)}
            className="col-span-2 justify-self-end sm:col-span-1"
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => append(RENGLON_VACIO)}
        >
          <Plus aria-hidden />
          Agregar renglón
        </Button>
        <dl
          aria-live="polite"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm tabular-nums"
        >
          <div className="flex gap-1.5">
            <dt className="text-texto-secundario">Cargos</dt>
            <dd>
              <MoneyAmount valor={totales.cargos} />
            </dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-texto-secundario">Abonos</dt>
            <dd>
              <MoneyAmount valor={totales.abonos} />
            </dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-texto-secundario">Diferencia</dt>
            <dd
              className={cn(
                "font-medium",
                !cuadrada
                  ? "text-peligro"
                  : cuadra
                    ? "text-exito"
                    : "text-texto-secundario",
              )}
            >
              <MoneyAmount valor={totales.diferencia} />
              {cuadra ? " · Cuadrada" : ""}
            </dd>
          </div>
        </dl>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-peligro">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
