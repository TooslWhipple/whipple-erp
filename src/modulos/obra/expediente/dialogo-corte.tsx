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
import { lunesDeSemana } from "@/nucleo/fechas";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { registrarCorte } from "../datos/servicios";
import type { ContratoObra, CorteSemanal } from "../dominio/tipos";
import { contratosCapturables, resumenCaptura, semanasCapturables } from "./cortes";
import {
  entradaDeCaptura,
  esquemaCorte,
  type CorteFormulario,
  type CorteValidado,
} from "./esquemas-cortes";

function etiquetaSemana(semana: FechaISO, hoy: FechaISO): string {
  return `Semana del ${formatFecha(semana)}${semana === lunesDeSemana(hoy) ? " (en curso)" : ""}`;
}

function valoresIniciales(
  capturables: readonly ContratoObra[],
  cortes: readonly CorteSemanal[],
  hoy: FechaISO,
): CorteFormulario {
  const contrato = capturables[0];
  return {
    contratoId: contrato?.id ?? "",
    semana: contrato ? (semanasCapturables(contrato, cortes, hoy).at(-1) ?? "") : "",
    volumenes: {},
    nota: "",
  };
}

/**
 * Captura y firma de un corte semanal: contrato, semana (lunes) y volumen por
 * concepto, viendo lo contratado, lo comprometido y lo disponible.
 */
export function DialogoCorte({
  abierto,
  onAbiertoChange,
  contratos,
  cortes,
  hoy,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  contratos: readonly ContratoObra[];
  cortes: readonly CorteSemanal[];
  hoy: FechaISO;
}) {
  const capturables = useMemo(
    () => contratosCapturables(contratos, cortes, hoy),
    [contratos, cortes, hoy],
  );
  const esquema = useMemo(() => esquemaCorte(contratos, cortes), [contratos, cortes]);
  const form = useForm<CorteFormulario, unknown, CorteValidado>({
    resolver: zodResolver(esquema),
    mode: "onChange",
    defaultValues: valoresIniciales(capturables, cortes, hoy),
  });
  const { errors } = form.formState;
  const contratoId = useWatch({ control: form.control, name: "contratoId" });
  const volumenes = useWatch({ control: form.control, name: "volumenes" });

  useEffect(() => {
    if (abierto) form.reset(valoresIniciales(capturables, cortes, hoy));
  }, [abierto, capturables, cortes, hoy, form]);

  const contrato = contratos.find((c) => c.id === contratoId);
  const semanas = contrato ? semanasCapturables(contrato, cortes, hoy) : [];
  const resumen = contrato
    ? resumenCaptura(contrato, cortes, volumenes ?? {})
    : undefined;

  const registrar = useMutacion({
    ejecutar: (valores: CorteValidado) => {
      const elegido = contratos.find((c) => c.id === valores.contratoId);
      if (!elegido) {
        throw new ErrorDeNegocio("El contrato elegido ya no está en el expediente.");
      }
      return registrarCorte(
        entradaDeCaptura(elegido, valores.semana, valores.volumenes, valores.nota),
      );
    },
    exito: "Corte firmado. Queda por validar.",
  });

  async function enviar(valores: CorteValidado) {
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
          <DialogTitle>Capturar corte semanal</DialogTitle>
          <DialogDescription>
            Captura lo ejecutado en la semana, no el acumulado. Al guardar, el corte queda
            firmado y pasa a validación.
          </DialogDescription>
        </DialogHeader>

        {capturables.length === 0 ? (
          <p className="text-sm text-texto-secundario">
            No hay semanas por capturar: los contratos aún no inician, ya tienen el corte
            de cada semana o terminaron su obra.
          </p>
        ) : (
          <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoFormulario
                etiqueta="Contrato"
                htmlFor="corte-contrato"
                requerido
                error={errors.contratoId?.message}
              >
                <Controller
                  control={form.control}
                  name="contratoId"
                  render={({ field }) => (
                    <Select
                      items={Object.fromEntries(
                        capturables.map((c) => [
                          c.id,
                          `${c.folio} · ${ETIQUETA_PARTIDA[c.partida]}`,
                        ]),
                      )}
                      value={field.value}
                      onValueChange={(valor) => {
                        const id = valor === null ? "" : String(valor);
                        field.onChange(id);
                        const elegido = contratos.find((c) => c.id === id);
                        form.setValue(
                          "semana",
                          elegido
                            ? (semanasCapturables(elegido, cortes, hoy).at(-1) ?? "")
                            : "",
                        );
                        form.setValue("volumenes", {});
                        form.clearErrors();
                      }}
                    >
                      <SelectTrigger id="corte-contrato" className="w-full">
                        <SelectValue placeholder="Elige el contrato" />
                      </SelectTrigger>
                      <SelectContent>
                        {capturables.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.folio} · {ETIQUETA_PARTIDA[c.partida]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Semana"
                htmlFor="corte-semana"
                requerido
                error={errors.semana?.message}
                ayuda="Semanas de lunes a domingo sin corte vigente."
              >
                <Controller
                  control={form.control}
                  name="semana"
                  render={({ field }) => (
                    <Select
                      items={Object.fromEntries(
                        semanas.map((s) => [s, etiquetaSemana(s, hoy)]),
                      )}
                      value={field.value}
                      onValueChange={(valor) =>
                        field.onChange(valor === null ? "" : String(valor))
                      }
                    >
                      <SelectTrigger id="corte-semana" className="w-full">
                        <SelectValue placeholder="Elige la semana" />
                      </SelectTrigger>
                      <SelectContent>
                        {[...semanas].reverse().map((s) => (
                          <SelectItem key={s} value={s}>
                            {etiquetaSemana(s, hoy)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
            </div>

            {contrato && resumen ? (
              <div className="overflow-x-auto rounded-lg border border-borde">
                <table className="w-full text-sm">
                  <caption className="sr-only">
                    Volúmenes de la semana por concepto
                  </caption>
                  <thead className="bg-superficie-hundida text-xs text-texto-secundario">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-medium">
                        Concepto
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Contratado
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Comprometido
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Disponible
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Esta semana
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.filas.map((fila) => {
                      const id = `corte-volumen-${fila.concepto.id}`;
                      const error = errors.volumenes?.[fila.concepto.id]?.message;
                      const unidad = ETIQUETA_UNIDAD[fila.concepto.unidad];
                      return (
                        <tr
                          key={fila.concepto.id}
                          className="border-t border-borde align-top"
                        >
                          <th scope="row" className="px-3 py-2 text-left font-normal">
                            <label htmlFor={id} className="block">
                              <span className="block font-mono text-xs text-texto-secundario">
                                {fila.concepto.clave}
                              </span>
                              {fila.concepto.descripcion}
                            </label>
                          </th>
                          <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                            {formatNumero(fila.concepto.volumenContratado)} {unidad}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                            {formatNumero(fila.anterior)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                            {formatNumero(fila.disponible)}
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
                                {...form.register(`volumenes.${fila.concepto.id}`)}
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

            {resumen ? (
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-lg bg-superficie-hundida px-4 py-3 text-sm">
                <span className="text-texto-secundario">
                  Importe de la semana{" "}
                  <MoneyAmount
                    valor={resumen.importe}
                    className="font-semibold text-texto"
                  />
                </span>
                <span className="text-texto-secundario">
                  Avance del contrato con esta captura{" "}
                  <span className="font-semibold text-texto tabular-nums">
                    {formatPorcentaje(resumen.avanceNuevo)}
                  </span>
                </span>
              </div>
            ) : null}

            <CampoFormulario
              etiqueta="Nota"
              htmlFor="corte-nota"
              error={errors.nota?.message}
              ayuda="Opcional: qué se hizo en la semana o qué aclarar a control de obra."
            >
              <Textarea id="corte-nota" rows={2} {...form.register("nota")} />
            </CampoFormulario>

            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={registrar.pendiente}
              textoGuardar="Firmar corte"
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
