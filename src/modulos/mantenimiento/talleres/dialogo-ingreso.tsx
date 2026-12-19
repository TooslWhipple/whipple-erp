"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";

import { ingresarATaller } from "../datos/servicios-activos";
import { ETIQUETA_ESTATUS_ACTIVO, estaEnTaller } from "../dominio/activos";
import type { Activo, Sede } from "../dominio/tipos";
import { esquemaIngreso, type IngresoFormulario } from "./esquemas";

/** Ingresa a un taller un activo disponible u operando: queda por diagnosticar (decisión 11). */
export function DialogoIngreso({
  abierto,
  onAbiertoChange,
  activos,
  talleres,
  tallerId,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  activos: readonly Activo[];
  talleres: readonly Sede[];
  /** El taller que se está viendo, propuesto por defecto. */
  tallerId: string | undefined;
}) {
  const form = useForm<IngresoFormulario>({
    resolver: zodResolver(esquemaIngreso),
    defaultValues: { activoId: "", sedeId: tallerId ?? "", motivo: "" },
  });
  const { errors } = form.formState;
  const ingresar = useMutacion({
    ejecutar: (valores: IngresoFormulario) =>
      ingresarATaller(valores.activoId, valores.sedeId, valores.motivo),
    exito: "El activo quedó por diagnosticar en el taller.",
  });

  useEffect(() => {
    if (abierto) form.reset({ activoId: "", sedeId: tallerId ?? "", motivo: "" });
  }, [abierto, form, tallerId]);

  async function enviar(valores: IngresoFormulario) {
    const resultado = await ingresar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const ingresables = activos
    .filter((a) => !estaEnTaller(a))
    .map((a) => ({
      valor: a.id,
      etiqueta: a.serie,
      descripcion: `${a.descripcion} · ${ETIQUETA_ESTATUS_ACTIVO[a.estatus]}`,
    }));
  const items = Object.fromEntries(talleres.map((t) => [t.id, t.nombre]));

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Ingresar a taller</DialogTitle>
          <DialogDescription>
            Solo entra un activo disponible u operando; queda por diagnosticar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Activo"
            htmlFor="ingreso-activo"
            requerido
            error={errors.activoId?.message}
          >
            <Controller
              control={form.control}
              name="activoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="ingreso-activo"
                  opciones={ingresables}
                  valor={field.value || undefined}
                  marcador="Buscar por serie"
                  onChange={field.onChange}
                  aria-invalid={errors.activoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Taller"
            htmlFor="ingreso-taller"
            requerido
            error={errors.sedeId?.message}
          >
            <Controller
              control={form.control}
              name="sedeId"
              render={({ field }) => (
                <Select
                  items={items}
                  value={field.value || null}
                  onValueChange={(valor) => field.onChange(valor ?? "")}
                >
                  <SelectTrigger id="ingreso-taller" className="w-full">
                    <SelectValue placeholder="Elige el taller" />
                  </SelectTrigger>
                  <SelectContent>
                    {talleres.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="ingreso-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea id="ingreso-motivo" rows={3} {...form.register("motivo")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={ingresar.pendiente}
            textoGuardar="Ingresar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
