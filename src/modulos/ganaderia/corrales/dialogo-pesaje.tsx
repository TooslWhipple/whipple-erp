"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  ListaDesplegable,
  type OpcionLista,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatKilos } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { registrarPesaje } from "../datos/servicios";
import type { CicloDeEngorda, Pesaje, TipoDePesaje } from "../dominio/tipos";
import {
  entradaDePesaje,
  esquemaPesaje,
  formularioDePesaje,
  type PesajeFormulario,
  type PesajeValidado,
} from "./esquemas";

const ETIQUETA_TIPO_DE_PESAJE: Readonly<Record<TipoDePesaje, string>> = {
  INGRESO: "Ingreso",
  REIMPLANTE: "Reimplante",
  RUTINA: "Rutina",
  SALIDA: "Salida (ticket de báscula)",
};

/**
 * Registro de un pesaje del ciclo (paso 8 del sub-plan 19). Con `tipoFijo`
 * el tipo no se elige (el 19b lo abre con `"SALIDA"`); sin él ofrece rutina
 * y, si el ciclo aún no lo tiene, reimplante. Quien lo usa lo monta al abrirlo.
 */
export function DialogoPesaje({
  ciclo,
  tipoFijo,
  conReimplante = false,
  hoy,
  onCerrar,
  onGuardado,
}: {
  ciclo: CicloDeEngorda;
  tipoFijo?: TipoDePesaje;
  /** Si el ciclo ya tiene su pesaje de reimplante. */
  conReimplante?: boolean;
  hoy: FechaISO;
  onCerrar: () => void;
  onGuardado?: (pesaje: Pesaje) => void;
}) {
  const form = useForm<PesajeFormulario, unknown, PesajeValidado>({
    resolver: zodResolver(esquemaPesaje),
    defaultValues: formularioDePesaje(tipoFijo ?? "RUTINA", hoy),
  });
  const { errors } = form.formState;
  const tipos: readonly TipoDePesaje[] = conReimplante
    ? ["RUTINA"]
    : ["RUTINA", "REIMPLANTE"];
  const opciones: OpcionLista<TipoDePesaje>[] = tipos.map((tipo) => ({
    valor: tipo,
    etiqueta: ETIQUETA_TIPO_DE_PESAJE[tipo],
  }));

  const guardar = useMutacion({
    ejecutar: (valores: PesajeValidado) =>
      registrarPesaje(entradaDePesaje(ciclo.id, valores)),
    exito: (pesaje) =>
      `Se registró el pesaje de ${formatKilos(pesaje.pesoPromedio)} del ciclo ${ciclo.folio}.`,
  });

  async function enviar(valores: PesajeValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onGuardado?.(resultado.salida);
      onCerrar();
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {tipoFijo
              ? `Pesaje de ${ETIQUETA_TIPO_DE_PESAJE[tipoFijo].toLowerCase()}`
              : "Registrar pesaje"}
          </DialogTitle>
          <DialogDescription>
            Ciclo {ciclo.folio}: peso promedio por cabeza, entre el ingreso y hoy.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          {tipoFijo ? null : (
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <div className="flex flex-col gap-1">
                  <ListaDesplegable<TipoDePesaje>
                    id="pesaje-tipo"
                    etiqueta="Tipo de pesaje"
                    opciones={opciones}
                    valor={field.value}
                    onChange={field.onChange}
                  />
                  {errors.tipo ? (
                    <span className="text-xs text-peligro">{errors.tipo.message}</span>
                  ) : null}
                </div>
              )}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="pesaje-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="pesaje-fecha"
                type="date"
                min={ciclo.inicio}
                max={hoy}
                aria-invalid={errors.fecha ? true : undefined}
                {...form.register("fecha")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Peso promedio (kg por cabeza)"
              htmlFor="pesaje-peso"
              requerido
              error={errors.pesoPromedio?.message}
            >
              <Input
                id="pesaje-peso"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                className="tabular-nums"
                aria-invalid={errors.pesoPromedio ? true : undefined}
                {...form.register("pesoPromedio", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Registrar pesaje"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
