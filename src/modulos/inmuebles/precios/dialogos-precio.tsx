"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import {
  cambiarPrecioLista,
  cambiarPrecioMinimo,
  fijarMetaPlaza,
} from "../datos/servicios";
import type { Local, Plaza } from "../dominio/tipos";
import {
  esquemaMeta,
  esquemaPrecioLista,
  esquemaPrecioMinimo,
  type MetaFormulario,
  type PrecioListaFormulario,
  type PrecioMinimoFormulario,
} from "./esquemas";

interface PropsDialogo {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}

/** Cambia el precio de lista de un local; nunca queda bajo su mínimo. */
export function DialogoPrecioLista({
  local,
  abierto,
  onAbiertoChange,
}: PropsDialogo & { local: Local }) {
  const form = useForm<PrecioListaFormulario>({
    resolver: zodResolver(esquemaPrecioLista(local.precioMinimo)),
    defaultValues: { precio: local.precioVigente },
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: PrecioListaFormulario) =>
      cambiarPrecioLista(local.id, valores.precio),
    exito: (editado) => `La lista del local ${editado.codigo} quedó actualizada.`,
  });

  useEffect(() => {
    if (abierto) form.reset({ precio: local.precioVigente });
  }, [abierto, form, local.precioVigente]);

  async function enviar(valores: PrecioListaFormulario) {
    if ((await guardar.ejecutar(valores)).ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Precio de lista del local {local.codigo}</DialogTitle>
          <DialogDescription>
            El mínimo autorizado es {formatMoneda(local.precioMinimo)}: la lista no puede
            quedar debajo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Precio de lista mensual"
            htmlFor="precio-lista"
            requerido
            error={errors.precio?.message}
          >
            <Controller
              control={form.control}
              name="precio"
              render={({ field }) => (
                <CampoMoneda
                  id="precio-lista"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.precio ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Cambia el mínimo de un local con su motivo; nunca arriba de la lista. */
export function DialogoPrecioMinimo({
  local,
  abierto,
  onAbiertoChange,
}: PropsDialogo & { local: Local }) {
  const valoresIniciales = { minimo: local.precioMinimo, motivo: "" };
  const form = useForm<PrecioMinimoFormulario>({
    resolver: zodResolver(esquemaPrecioMinimo(local.precioVigente)),
    defaultValues: valoresIniciales,
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: PrecioMinimoFormulario) =>
      cambiarPrecioMinimo(local.id, valores.minimo, valores.motivo),
    exito: (editado) => `El mínimo del local ${editado.codigo} quedó actualizado.`,
  });

  useEffect(() => {
    if (abierto) form.reset({ minimo: local.precioMinimo, motivo: "" });
  }, [abierto, form, local.precioMinimo]);

  async function enviar(valores: PrecioMinimoFormulario) {
    if ((await guardar.ejecutar(valores)).ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Mínimo autorizado del local {local.codigo}</DialogTitle>
          <DialogDescription>
            Debajo del mínimo solo se renta con una excepción autorizada. No puede pasar
            de la lista ({formatMoneda(local.precioVigente)}).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Mínimo mensual"
            htmlFor="precio-minimo"
            requerido
            error={errors.minimo?.message}
          >
            <Controller
              control={form.control}
              name="minimo"
              render={({ field }) => (
                <CampoMoneda
                  id="precio-minimo"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.minimo ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="precio-minimo-motivo"
            requerido
            error={errors.motivo?.message}
            ayuda="Queda en el historial de precios del local."
          >
            <Textarea
              id="precio-minimo-motivo"
              aria-invalid={errors.motivo ? true : undefined}
              {...form.register("motivo")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Meta de cumplimiento de la plaza (decisión 9). */
export function DialogoMeta({
  plaza,
  abierto,
  onAbiertoChange,
}: PropsDialogo & { plaza: Plaza }) {
  const form = useForm<MetaFormulario>({
    resolver: zodResolver(esquemaMeta),
    defaultValues: { meta: plaza.metaCumplimientoPct },
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: MetaFormulario) => fijarMetaPlaza(plaza.id, valores.meta),
    exito: (editada) =>
      `La meta de ${editada.nombre} quedó en ${editada.metaCumplimientoPct}%.`,
  });

  useEffect(() => {
    if (abierto) form.reset({ meta: plaza.metaCumplimientoPct });
  }, [abierto, form, plaza.metaCumplimientoPct]);

  async function enviar(valores: MetaFormulario) {
    if ((await guardar.ejecutar(valores)).ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Meta de cumplimiento de {plaza.nombre}</DialogTitle>
          <DialogDescription>
            Porcentaje de la renta planeada que debe lograrse con la renta contratada.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Meta (%)"
            htmlFor="meta-plaza"
            requerido
            error={errors.meta?.message}
          >
            <Input
              id="meta-plaza"
              type="number"
              inputMode="decimal"
              step="0.5"
              aria-invalid={errors.meta ? true : undefined}
              {...form.register("meta", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
