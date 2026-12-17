"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { CampoFormulario, CampoMoneda, SectionCard } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { guardarParametrosDeTraslado } from "../datos/traslados";
import type { ParametrosDeTraslado } from "../dominio/tipos";
import {
  esquemaParametros,
  parametrosDelFormulario,
  type ParametrosFormulario,
} from "./esquemas";

/** Solo lectura: lo que ve quien no tiene `logistica.planeador.parametros`. */
function Lectura({ parametros }: { parametros: ParametrosDeTraslado | undefined }) {
  const filas: readonly [string, string][] = parametros
    ? [
        ["Costo por km", formatMoneda(parametros.costoPorKm)],
        ["Rendimiento", `${formatNumero(parametros.rendimientoKmPorLitro)} km/l`],
        [
          "Presupuesto de gasolina al mes",
          formatMoneda(parametros.presupuestoGasolinaMes),
        ],
        ["Tope de gasolina al mes", formatMoneda(parametros.topeGasolinaMes)],
      ]
    : [];
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      {filas.map(([etiqueta, valor]) => (
        <div
          key={etiqueta}
          className="flex justify-between gap-3 sm:flex-col sm:justify-start"
        >
          <dt className="text-texto-secundario">{etiqueta}</dt>
          <dd className="font-medium text-texto tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Formulario de edición; se vuelve a montar (con `key`) cuando cambia la fila guardada. */
function FormularioParametros({ parametros }: { parametros: ParametrosDeTraslado }) {
  const form = useForm<ParametrosFormulario>({
    resolver: zodResolver(esquemaParametros),
    defaultValues: parametrosDelFormulario(parametros),
  });
  const { errors, isDirty } = form.formState;
  const guardar = useMutacion({
    ejecutar: guardarParametrosDeTraslado,
    exito: "Parámetros de traslado guardados. Los costos de las rutas se recalcularon.",
  });

  async function enviar(valores: ParametrosFormulario) {
    await guardar.ejecutar(valores);
  }

  const campoMoneda = (
    nombre: "costoPorKm" | "presupuestoGasolinaMes" | "topeGasolinaMes",
    etiqueta: string,
  ) => (
    <CampoFormulario
      etiqueta={etiqueta}
      htmlFor={`parametros-${nombre}`}
      requerido
      error={errors[nombre]?.message}
    >
      <Controller
        control={form.control}
        name={nombre}
        render={({ field }) => (
          <CampoMoneda
            id={`parametros-${nombre}`}
            valor={Number.isFinite(field.value) ? field.value : undefined}
            onChange={(valor) => field.onChange(valor ?? Number.NaN)}
            aria-invalid={errors[nombre] ? true : undefined}
          />
        )}
      />
    </CampoFormulario>
  );

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {campoMoneda("costoPorKm", "Costo por km")}
        <CampoFormulario
          etiqueta="Rendimiento (km por litro)"
          htmlFor="parametros-rendimiento"
          requerido
          error={errors.rendimientoKmPorLitro?.message}
        >
          <Input
            id="parametros-rendimiento"
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            aria-invalid={errors.rendimientoKmPorLitro ? true : undefined}
            {...form.register("rendimientoKmPorLitro", { valueAsNumber: true })}
          />
        </CampoFormulario>
        {campoMoneda("presupuestoGasolinaMes", "Presupuesto de gasolina al mes")}
        {campoMoneda("topeGasolinaMes", "Tope de gasolina al mes")}
      </div>
      <p className="text-xs text-texto-terciario">
        El costo de cada ruta es km × costo por km. El tope es el máximo del mes por
        vendedor; sube solo con una gasolina adicional autorizada.
      </p>
      <div className="flex justify-end">
        <Button type="submit" disabled={guardar.pendiente || !isDirty}>
          {guardar.pendiente ? "Guardando…" : "Guardar parámetros"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Panel «Parámetros de traslado» del planeador (decisión 8): el único lugar
 * donde se editan el costo por km, el rendimiento, el presupuesto y el tope de
 * gasolina. Sin `logistica.planeador.parametros` se ve en solo lectura.
 */
export function PanelParametrosDeTraslado({
  parametros,
}: {
  parametros: ParametrosDeTraslado | undefined;
}) {
  const puedeEditar = usePermiso("logistica.planeador.parametros");
  return (
    <SectionCard titulo="Parámetros de traslado">
      {puedeEditar && parametros ? (
        <FormularioParametros key={parametros.actualizadoEn} parametros={parametros} />
      ) : (
        <Lectura parametros={parametros} />
      )}
    </SectionCard>
  );
}
