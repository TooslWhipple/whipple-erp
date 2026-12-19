"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  CampoMoneda,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad, formatMoneda } from "@/nucleo/formato";

import { guardarReglaDePuntos } from "../datos/servicios-puntos";
import { ETIQUETA_TIPO_DE_VENTA, type TipoDeVenta } from "../dominio/descuentos";
import type { ReglaDePuntos } from "../dominio/puntos";
import { esquemaReglaDePuntos, type ReglaFormulario } from "./esquemas";

/**
 * Configuración del programa (decisión 15): por tipo de venta, «por cada
 * [$ monto] pesos → [n] puntos» y «1 punto → [$ valor] pesos». Quien no
 * configura ve los valores sin editar.
 */
export function ConfiguracionDePuntos({ reglas }: { reglas: readonly ReglaDePuntos[] }) {
  const [tipo, setTipo] = useState<TipoDeVenta>("CONTADO");
  const regla = reglas.find((r) => r.tipoDeVenta === tipo);
  return (
    <SectionCard
      titulo={
        <PillsFiltro<TipoDeVenta>
          etiqueta="Tipo de venta"
          valor={tipo}
          onChange={setTipo}
          opciones={reglas.map((r) => ({
            valor: r.tipoDeVenta,
            etiqueta: ETIQUETA_TIPO_DE_VENTA[r.tipoDeVenta],
          }))}
        />
      }
    >
      {regla ? (
        <SoloConPermiso
          permiso="ventas.puntos.configurar"
          alterno={<LecturaDeRegla regla={regla} />}
        >
          <EdicionDeRegla key={`${regla.id}-${regla.actualizadoEn}`} regla={regla} />
        </SoloConPermiso>
      ) : (
        <p className="text-sm text-texto-secundario">
          No hay equivalencia para {ETIQUETA_TIPO_DE_VENTA[tipo].toLowerCase()}.
        </p>
      )}
    </SectionCard>
  );
}

function LecturaDeRegla({ regla }: { regla: ReglaDePuntos }) {
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <dt className="text-xs font-medium text-texto-secundario">
          Equivalencia de compra
        </dt>
        <dd className="text-texto">
          Por cada {formatMoneda(regla.pesosPorBloque)} pesos →{" "}
          {formatCantidad(regla.puntosPorBloque, "punto", "puntos")}
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-xs font-medium text-texto-secundario">
          Equivalencia de valor
        </dt>
        <dd className="text-texto">
          1 punto → {formatMoneda(regla.valorDelPunto)} pesos
        </dd>
      </div>
    </dl>
  );
}

/** Nace con cada versión guardada de la regla: el formulario parte de lo guardado. */
function EdicionDeRegla({ regla }: { regla: ReglaDePuntos }) {
  const form = useForm<ReglaFormulario>({
    resolver: zodResolver(esquemaReglaDePuntos),
    defaultValues: {
      pesosPorBloque: regla.pesosPorBloque,
      puntosPorBloque: regla.puntosPorBloque,
      valorDelPunto: regla.valorDelPunto,
    },
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (formulario: ReglaFormulario) =>
      guardarReglaDePuntos(regla.tipoDeVenta, formulario),
    exito: `Equivalencia de ${ETIQUETA_TIPO_DE_VENTA[regla.tipoDeVenta].toLowerCase()} guardada.`,
  });
  const prefijo = `puntos-${regla.tipoDeVenta.toLowerCase()}`;
  const errorCompra = errors.pesosPorBloque?.message ?? errors.puntosPorBloque?.message;

  async function enviar(valores: ReglaFormulario) {
    await guardar.ejecutar(valores);
  }

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={form.handleSubmit(enviar)}>
      <div className="grid gap-6 lg:grid-cols-2">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-medium text-texto-secundario">
            Equivalencia de compra
          </legend>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor={`${prefijo}-pesos`}>Por cada</label>
            <div className="w-32">
              <Controller
                control={form.control}
                name="pesosPorBloque"
                render={({ field }) => (
                  <CampoMoneda
                    id={`${prefijo}-pesos`}
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(pesos) => field.onChange(pesos ?? Number.NaN)}
                    aria-invalid={errors.pesosPorBloque ? true : undefined}
                  />
                )}
              />
            </div>
            <span>pesos →</span>
            <Input
              id={`${prefijo}-puntos`}
              aria-label="Puntos por bloque"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              className="w-20 text-right tabular-nums"
              aria-invalid={errors.puntosPorBloque ? true : undefined}
              {...form.register("puntosPorBloque", { valueAsNumber: true })}
            />
            <span>puntos</span>
          </div>
          {errorCompra ? <p className="text-xs text-peligro">{errorCompra}</p> : null}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-medium text-texto-secundario">
            Equivalencia de valor
          </legend>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor={`${prefijo}-valor`}>1 punto →</label>
            <div className="w-32">
              <Controller
                control={form.control}
                name="valorDelPunto"
                render={({ field }) => (
                  <CampoMoneda
                    id={`${prefijo}-valor`}
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.valorDelPunto ? true : undefined}
                  />
                )}
              />
            </div>
            <span>pesos</span>
          </div>
          {errors.valorDelPunto ? (
            <p className="text-xs text-peligro">{errors.valorDelPunto.message}</p>
          ) : null}
        </fieldset>
      </div>
      <div>
        <Button type="submit" disabled={guardar.pendiente}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
