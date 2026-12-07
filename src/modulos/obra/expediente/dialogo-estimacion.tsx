"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { redondearCentavos } from "@/nucleo/dinero";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { registrarEstimacion } from "../datos/servicios";
import { periodoSiguiente, volumenPorEstimar } from "../dominio/estimaciones";
import type { ContratoObra, CorteSemanal, EstimacionObra } from "../dominio/tipos";
import {
  entradaDeEstimacion,
  esquemaEstimacion,
  type EstimacionFormulario,
  type EstimacionValidada,
} from "./esquemas-cortes";
import { contratosEstimables, resumenCapturaEstimacion } from "./estimaciones";

/** Volúmenes por estimar del contrato, ya escritos en los campos. */
function volumenesPrecargados(
  contrato: ContratoObra | undefined,
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): Record<string, string> {
  if (!contrato) return {};
  const porEstimar = volumenPorEstimar(contrato, cortes, estimaciones, hoy);
  return Object.fromEntries(
    contrato.conceptos.map((c) => {
      const volumen = redondearCentavos(porEstimar[c.id] ?? 0);
      return [c.id, volumen > 0 ? String(volumen) : ""];
    }),
  );
}

function valoresIniciales(
  estimables: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  estimaciones: readonly EstimacionObra[],
  hoy: FechaISO,
): EstimacionFormulario {
  const contrato = estimables[0];
  return {
    contratoId: contrato?.id ?? "",
    volumenes: volumenesPrecargados(contrato, cortes, estimaciones, hoy),
    nota: "",
  };
}

const Renglon = ({
  etiqueta,
  valor,
  fuerte,
}: {
  etiqueta: string;
  valor: number;
  fuerte?: boolean;
}) => (
  <div className="flex items-baseline justify-between gap-3 text-sm">
    <span className={fuerte ? "font-medium text-texto" : "text-texto-secundario"}>
      {etiqueta}
    </span>
    <MoneyAmount valor={valor} className={fuerte ? "font-semibold" : undefined} />
  </div>
);

/**
 * Registro de una estimación: contrato, periodo sugerido y volúmenes por
 * estimar precargados, con el desglose de importes calculado en vivo.
 */
export function DialogoEstimacion({
  abierto,
  onAbiertoChange,
  contratos,
  cortes,
  estimaciones,
  hoy,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  contratos: readonly ContratoObra[];
  cortes: readonly CorteSemanal[];
  estimaciones: readonly EstimacionObra[];
  hoy: FechaISO;
}) {
  const estimables = useMemo(
    () => contratosEstimables(contratos, cortes, estimaciones, hoy),
    [contratos, cortes, estimaciones, hoy],
  );
  const esquema = useMemo(
    () => esquemaEstimacion(contratos, cortes, estimaciones, hoy),
    [contratos, cortes, estimaciones, hoy],
  );
  const form = useForm<EstimacionFormulario, unknown, EstimacionValidada>({
    resolver: zodResolver(esquema),
    mode: "onChange",
    defaultValues: valoresIniciales(estimables, cortes, estimaciones, hoy),
  });
  const { errors } = form.formState;
  const contratoId = useWatch({ control: form.control, name: "contratoId" });
  const textos = useWatch({ control: form.control, name: "volumenes" });

  useEffect(() => {
    if (abierto) form.reset(valoresIniciales(estimables, cortes, estimaciones, hoy));
  }, [abierto, estimables, cortes, estimaciones, hoy, form]);

  const contrato = contratos.find((c) => c.id === contratoId);
  const resumen = contrato
    ? resumenCapturaEstimacion(
        contrato,
        cortes,
        estimaciones,
        entradaDeEstimacion(contrato, textos ?? {}).volumenes.filter((v) =>
          Number.isFinite(v.volumen),
        ),
        hoy,
      )
    : undefined;
  const periodo = contrato ? periodoSiguiente(contrato, estimaciones, hoy) : undefined;

  const registrar = useMutacion({
    ejecutar: (valores: EstimacionValidada) => {
      const elegido = contratos.find((c) => c.id === valores.contratoId);
      if (!elegido) {
        throw new ErrorDeNegocio("El contrato elegido ya no está en el expediente.");
      }
      return registrarEstimacion(
        entradaDeEstimacion(elegido, valores.volumenes, valores.nota),
      );
    },
    exito: (estimacion) =>
      `Estimación ${estimacion.numero} registrada. Queda por autorizar.`,
  });

  async function enviar(valores: EstimacionValidada) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Registrar estimación</DialogTitle>
          <DialogDescription>
            Solo se estima el volumen validado en cortes de semanas ya cerradas. Al
            registrarla queda firmada y pasa a autorización.
          </DialogDescription>
        </DialogHeader>

        {estimables.length === 0 ? (
          <p className="text-sm text-texto-secundario">
            No hay volumen por estimar: los cortes validados de semanas cerradas ya están
            en estimaciones. Valida cortes o espera a que cierre la semana.
          </p>
        ) : (
          <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoFormulario
                etiqueta="Contrato"
                htmlFor="estimacion-contrato"
                requerido
                error={errors.contratoId?.message}
              >
                <Controller
                  control={form.control}
                  name="contratoId"
                  render={({ field }) => (
                    <Select
                      items={Object.fromEntries(
                        estimables.map((c) => [
                          c.id,
                          `${c.folio} · ${ETIQUETA_PARTIDA[c.partida]}`,
                        ]),
                      )}
                      value={field.value}
                      onValueChange={(valor) => {
                        const id = valor === null ? "" : String(valor);
                        field.onChange(id);
                        form.setValue(
                          "volumenes",
                          volumenesPrecargados(
                            contratos.find((c) => c.id === id),
                            cortes,
                            estimaciones,
                            hoy,
                          ),
                        );
                        form.clearErrors();
                      }}
                    >
                      <SelectTrigger id="estimacion-contrato" className="w-full">
                        <SelectValue placeholder="Elige el contrato" />
                      </SelectTrigger>
                      <SelectContent>
                        {estimables.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.folio} · {ETIQUETA_PARTIDA[c.partida]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              <div className="grid gap-1.5">
                <span className="text-xs font-medium text-texto">Periodo sugerido</span>
                <span className="flex h-control items-center text-sm tabular-nums">
                  {periodo
                    ? `${formatFecha(periodo.desde)} – ${formatFecha(periodo.hasta)}`
                    : "—"}
                </span>
              </div>
            </div>

            {contrato && resumen ? (
              <div className="overflow-x-auto rounded-lg border border-borde">
                <table className="w-full text-sm">
                  <caption className="sr-only">Volumen a estimar por concepto</caption>
                  <thead className="bg-superficie-hundida text-xs text-texto-secundario">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-medium">
                        Concepto
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        P. U.
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Por estimar
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Volumen a estimar
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {contrato.conceptos.map((concepto) => {
                      const id = `estimacion-volumen-${concepto.id}`;
                      const error = errors.volumenes?.[concepto.id]?.message;
                      return (
                        <tr key={concepto.id} className="border-t border-borde align-top">
                          <th scope="row" className="px-3 py-2 text-left font-normal">
                            <label htmlFor={id} className="block">
                              <span className="block font-mono text-xs text-texto-secundario">
                                {concepto.clave}
                              </span>
                              {concepto.descripcion}
                            </label>
                          </th>
                          <td className="px-3 py-2 text-right">
                            <MoneyAmount valor={concepto.precioUnitario} />
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                            {formatNumero(resumen.porEstimar[concepto.id] ?? 0)}{" "}
                            {ETIQUETA_UNIDAD[concepto.unidad]}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col items-end gap-1">
                              <Input
                                id={id}
                                inputMode="decimal"
                                autoComplete="off"
                                className="w-28 text-right tabular-nums"
                                aria-invalid={error ? true : undefined}
                                aria-describedby={error ? `${id}-error` : undefined}
                                {...form.register(`volumenes.${concepto.id}`)}
                              />
                              {error ? (
                                <span
                                  id={`${id}-error`}
                                  className="max-w-56 text-right text-xs text-peligro"
                                >
                                  {error}
                                </span>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            {typeof errors.volumenes?.message === "string" ? (
              <p className="text-sm text-peligro">{errors.volumenes.message}</p>
            ) : null}

            {contrato && resumen ? (
              <div className="flex flex-col gap-1.5 rounded-lg bg-superficie-hundida px-4 py-3">
                <Renglon etiqueta="Importe bruto" valor={resumen.importes.importeBruto} />
                <Renglon
                  etiqueta={`Amortización de anticipo (${formatPorcentaje(contrato.anticipoPct, 0)})`}
                  valor={-resumen.importes.amortizacionAnticipo}
                />
                <Renglon
                  etiqueta={`Fondo de garantía (${formatPorcentaje(contrato.fondoGarantiaPct, 0)})`}
                  valor={-resumen.importes.fondoGarantia}
                />
                <Renglon
                  etiqueta="Importe neto"
                  valor={resumen.importes.importeNeto}
                  fuerte
                />
              </div>
            ) : null}

            <CampoFormulario
              etiqueta="Nota"
              htmlFor="estimacion-nota"
              error={errors.nota?.message}
              ayuda="Opcional: qué cubre la estimación o qué aclarar a control de obra."
            >
              <Textarea id="estimacion-nota" rows={2} {...form.register("nota")} />
            </CampoFormulario>

            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={registrar.pendiente}
              textoGuardar="Registrar estimación"
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
