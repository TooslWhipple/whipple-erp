"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useMutacion } from "@/nucleo/datos/hooks";

import { editarLocal } from "../datos/servicios";
import { ETIQUETA_GIRO, GIROS } from "../dominio/ocupacion";
import type { Local } from "../dominio/tipos";
import {
  SIN_GIRO,
  cambiosDeFormulario,
  esquemaEditarLocal,
  formularioDeLocal,
  type EditarLocalFormulario,
} from "./esquemas";

const ITEMS_GIRO: Record<string, string> = {
  [SIN_GIRO]: "Sin giro",
  ...ETIQUETA_GIRO,
};

/** Edita los datos de un local que no son precios ni reglas (decisión 7). */
export function DialogoEditarLocal({
  local,
  abierto,
  onAbiertoChange,
}: {
  local: Local;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<EditarLocalFormulario>({
    resolver: zodResolver(esquemaEditarLocal),
    defaultValues: formularioDeLocal(local),
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: EditarLocalFormulario) =>
      editarLocal(local.id, cambiosDeFormulario(valores)),
    exito: (editado) => `Se guardó el local ${editado.codigo}.`,
  });

  useEffect(() => {
    if (abierto) form.reset(formularioDeLocal(local));
  }, [abierto, form, local]);

  async function enviar(valores: EditarLocalFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const rentado = local.estatus === "OCUPADO";

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Editar el local {local.codigo}</DialogTitle>
          <DialogDescription>
            Área, giro, ancla y renta planeada. Los precios y la regla se cambian en
            Precios y reglas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Área (m²)"
              htmlFor="local-area"
              requerido
              error={errors.areaM2?.message}
            >
              <Input
                id="local-area"
                type="number"
                inputMode="decimal"
                min={1}
                step="any"
                aria-invalid={errors.areaM2 ? true : undefined}
                {...form.register("areaM2", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Renta planeada mensual"
              htmlFor="local-renta-planeada"
              requerido
              error={errors.rentaPlaneada?.message}
              ayuda="La del plan de ingresos; base del cumplimiento de la plaza."
            >
              <Controller
                control={form.control}
                name="rentaPlaneada"
                render={({ field }) => (
                  <CampoMoneda
                    id="local-renta-planeada"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={errors.rentaPlaneada ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Giro"
            htmlFor="local-giro"
            error={errors.giro?.message}
          >
            <Controller
              control={form.control}
              name="giro"
              render={({ field }) => (
                <Select
                  items={ITEMS_GIRO}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange(GIROS.find((g) => g === valor) ?? SIN_GIRO)
                  }
                >
                  <SelectTrigger id="local-giro" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SIN_GIRO}>Sin giro</SelectItem>
                    {GIROS.map((giro) => (
                      <SelectItem key={giro} value={giro}>
                        {ETIQUETA_GIRO[giro]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Nombre comercial"
            htmlFor="local-nombre-comercial"
            error={errors.nombreComercial?.message}
            ayuda={
              rentado
                ? "El nombre del negocio; el arrendatario es la razón social."
                : "Solo un local rentado lleva nombre comercial."
            }
          >
            <Input
              id="local-nombre-comercial"
              autoComplete="off"
              disabled={!rentado}
              aria-invalid={errors.nombreComercial ? true : undefined}
              {...form.register("nombreComercial")}
            />
          </CampoFormulario>
          <Controller
            control={form.control}
            name="ancla"
            render={({ field }) => (
              <label className="flex items-center gap-2 text-sm text-texto">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(marcado) => field.onChange(marcado === true)}
                />
                Local ancla de la plaza
              </label>
            )}
          />
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
