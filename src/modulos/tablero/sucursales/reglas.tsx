"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";

import {
  CampoFormulario,
  CampoMoneda,
  EstadoError,
  MotivoDeshabilitado,
  SectionCard,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  guardarParametrosDeTraslado,
  parametrosDeTraslado,
  type ParametrosDeTraslado,
} from "@/modulos/logistica";
import { guardarParametrosDePersonal, parametrosDePersonal } from "@/modulos/personal";
import { RAIZ_CONSULTAS, useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { guardarParametrosDeTablero, parametrosDeTablero } from "../datos/parametros";
import { SOLUCION_FUENTE_DE_COSTO } from "./agregados";
import {
  esquemaReglas,
  formularioDeReglas,
  fraccionDePorcentaje,
  reglasPorOmision,
  type ReglasFormulario,
  type ReglasValidadas,
} from "./esquemas";

const PERMISO_EDITAR = "tablero.sucursales.editar";

interface Vigentes {
  ventaMinimaFuncional: number;
  cargasSociales: number;
  traslado: ParametrosDeTraslado;
}

async function leerVigentes(): Promise<Vigentes> {
  const [tablero, personal, traslado] = await Promise.all([
    parametrosDeTablero(),
    parametrosDePersonal(),
    parametrosDeTraslado(),
  ]);
  return {
    ventaMinimaFuncional: tablero.ventaMinimaFuncional,
    cargasSociales: personal.cargasSociales,
    traslado,
  };
}

/** Guarda solo lo que cambió, cada umbral por la función de su dueño; devuelve lo guardado. */
async function guardarCambios({
  valores,
  vigentes,
}: {
  valores: ReglasValidadas;
  vigentes: Vigentes;
}): Promise<string[]> {
  const guardados: string[] = [];
  if (valores.ventaMinimaFuncional !== vigentes.ventaMinimaFuncional) {
    await guardarParametrosDeTablero({
      ventaMinimaFuncional: valores.ventaMinimaFuncional,
    });
    guardados.push("venta mínima funcional");
  }
  const cargasSociales = fraccionDePorcentaje(valores.cargasSociales);
  if (cargasSociales !== vigentes.cargasSociales) {
    await guardarParametrosDePersonal({ cargasSociales });
    guardados.push("cargas sociales");
  }
  if (valores.costoPorKm !== vigentes.traslado.costoPorKm) {
    const { rendimientoKmPorLitro, presupuestoGasolinaMes, topeGasolinaMes } =
      vigentes.traslado;
    await guardarParametrosDeTraslado({
      costoPorKm: valores.costoPorKm,
      rendimientoKmPorLitro,
      presupuestoGasolinaMes,
      topeGasolinaMes,
    });
    guardados.push("costo por km");
  }
  return guardados;
}

function motivoDeApagada(solucion: Parameters<typeof solucionDe>[0]): string {
  return `Se edita con «${solucionDe(solucion).nombre}» prendida.`;
}

function FormularioReglas({ vigentes }: { vigentes: Vigentes }) {
  const conPersonal = useSolucionActiva(SOLUCION_FUENTE_DE_COSTO.personal);
  const conTraslados = useSolucionActiva(SOLUCION_FUENTE_DE_COSTO.traslados);
  const form = useForm<ReglasFormulario, unknown, ReglasValidadas>({
    resolver: zodResolver(esquemaReglas),
    defaultValues: formularioDeReglas({
      ventaMinimaFuncional: vigentes.ventaMinimaFuncional,
      cargasSociales: vigentes.cargasSociales,
      costoPorKm: vigentes.traslado.costoPorKm,
    }),
  });
  const { errors, isSubmitted } = form.formState;
  const guardar = useMutacion({
    ejecutar: guardarCambios,
    exito: (guardados) =>
      guardados.length === 0
        ? "No había cambios que guardar."
        : `Se guardó: ${guardados.join(", ")}. El comparativo se recalculó.`,
  });

  async function enviar(valores: ReglasValidadas) {
    await guardar.ejecutar({ valores, vigentes });
  }

  /** Llena los campos habilitados con lo de omisión de cada dueño; no guarda. */
  function restablecer() {
    const omision = reglasPorOmision();
    const opciones = { shouldDirty: true, shouldValidate: isSubmitted };
    form.setValue("ventaMinimaFuncional", omision.ventaMinimaFuncional, opciones);
    if (conPersonal) form.setValue("cargasSociales", omision.cargasSociales, opciones);
    if (conTraslados) form.setValue("costoPorKm", omision.costoPorKm, opciones);
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <CampoFormulario
          etiqueta="Venta mínima funcional al mes"
          htmlFor="reglas-venta-minima"
          requerido
          error={errors.ventaMinimaFuncional?.message}
          ayuda="Venta del mes que justifica una plaza de vendedor."
        >
          <Controller
            control={form.control}
            name="ventaMinimaFuncional"
            render={({ field }) => (
              <CampoMoneda
                id="reglas-venta-minima"
                valor={field.value === "" ? undefined : field.value}
                onChange={(valor) => field.onChange(valor ?? "")}
                aria-invalid={errors.ventaMinimaFuncional ? true : undefined}
              />
            )}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Cargas sociales (%)"
          htmlFor="reglas-cargas-sociales"
          requerido
          error={errors.cargasSociales?.message}
          ayuda={
            conPersonal ? (
              "Se suman al sueldo en el costo de personal."
            ) : (
              <MotivoDeshabilitado
                id="reglas-cargas-sociales-motivo"
                motivo={motivoDeApagada(SOLUCION_FUENTE_DE_COSTO.personal)}
              />
            )
          }
        >
          <Controller
            control={form.control}
            name="cargasSociales"
            render={({ field }) => (
              <Input
                id="reglas-cargas-sociales"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                max={100}
                disabled={!conPersonal}
                aria-describedby={
                  conPersonal ? undefined : "reglas-cargas-sociales-motivo"
                }
                aria-invalid={errors.cargasSociales ? true : undefined}
                value={field.value}
                onChange={(e) =>
                  field.onChange(e.target.value === "" ? "" : Number(e.target.value))
                }
                onBlur={field.onBlur}
              />
            )}
          />
        </CampoFormulario>
        <CampoFormulario
          etiqueta="Costo por km"
          htmlFor="reglas-costo-km"
          requerido
          error={errors.costoPorKm?.message}
          ayuda={
            conTraslados ? (
              "El costo de cada ruta es km × costo por km."
            ) : (
              <MotivoDeshabilitado
                id="reglas-costo-km-motivo"
                motivo={motivoDeApagada(SOLUCION_FUENTE_DE_COSTO.traslados)}
              />
            )
          }
        >
          <Controller
            control={form.control}
            name="costoPorKm"
            render={({ field }) => (
              <CampoMoneda
                id="reglas-costo-km"
                valor={field.value === "" ? undefined : field.value}
                onChange={(valor) => field.onChange(valor ?? "")}
                disabled={!conTraslados}
                aria-invalid={errors.costoPorKm ? true : undefined}
              />
            )}
          />
        </CampoFormulario>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <p id="reglas-restablecer-ayuda" className="text-sm text-texto-secundario">
          No se guarda hasta que pulses Guardar reglas
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={restablecer}
          aria-describedby="reglas-restablecer-ayuda"
        >
          Restablecer valores por omisión
        </Button>
        <Button type="submit" disabled={guardar.pendiente}>
          {guardar.pendiente ? "Guardando…" : "Guardar reglas"}
        </Button>
      </div>
    </form>
  );
}

/** Solo lectura: lo que ve quien no tiene `tablero.sucursales.editar`. */
function LecturaReglas({ vigentes }: { vigentes: Vigentes }) {
  const filas: readonly [string, string][] = [
    ["Venta mínima funcional al mes", formatMoneda(vigentes.ventaMinimaFuncional)],
    ["Cargas sociales", formatPorcentaje(vigentes.cargasSociales)],
    ["Costo por km", formatMoneda(vigentes.traslado.costoPorKm)],
  ];
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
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

/**
 * Pestaña «Reglas» (decisión 4 del sub-plan 17): los tres umbrales del
 * comparativo leídos de sus dueños y editados solo por sus funciones. Un
 * campo cuyo dueño está apagado sale deshabilitado con su motivo.
 */
export function ReglasDelTablero() {
  const clienteConsultas = useQueryClient();
  const puedeEditar = usePermiso(PERMISO_EDITAR);
  const vigentes = useConsulta(["tablero", "reglas"], leerVigentes);

  if (vigentes.error) {
    return (
      <EstadoError
        error={vigentes.error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  const datos = vigentes.datos;
  return (
    <SectionCard titulo="Reglas del comparativo">
      {datos === undefined ? (
        <Skeleton className="h-24 w-full" />
      ) : puedeEditar ? (
        <FormularioReglas
          key={`${datos.ventaMinimaFuncional}-${datos.cargasSociales}-${datos.traslado.actualizadoEn}`}
          vigentes={datos}
        />
      ) : (
        <LecturaReglas vigentes={datos} />
      )}
    </SectionCard>
  );
}
