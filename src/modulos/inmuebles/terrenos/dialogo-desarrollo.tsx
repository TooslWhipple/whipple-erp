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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Proyecto } from "@/modulos/proyectos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import type { Usuario } from "@/nucleo/sesion/tipos";

import { crearDesarrollo, editarDesarrollo } from "./datos/servicios";
import type { Desarrollo } from "./dominio/tipos";
import {
  SIN_PROYECTO,
  desarrolloVacio,
  entradaDeDesarrollo,
  esquemaDesarrollo,
  formularioDeDesarrollo,
  type DesarrolloFormulario,
} from "./esquemas";

/** Alta y edición de un desarrollo; `desarrollo` indefinido es un alta (nace en prospección). */
export function DialogoDesarrollo({
  desarrollo,
  responsables,
  proyectos,
  abierto,
  onAbiertoChange,
  onGuardado,
}: {
  desarrollo?: Desarrollo;
  responsables: readonly Usuario[];
  /** Proyectos de obra para ligar; vacío si la solución no está prendida. */
  proyectos: readonly Proyecto[];
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onGuardado?: (desarrollo: Desarrollo) => void;
}) {
  const responsablePorOmision = responsables[0]?.id ?? "";
  const form = useForm<DesarrolloFormulario>({
    resolver: zodResolver(esquemaDesarrollo),
    defaultValues: desarrollo
      ? formularioDeDesarrollo(desarrollo)
      : desarrolloVacio(hoyReal(), responsablePorOmision),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(
        desarrollo
          ? formularioDeDesarrollo(desarrollo)
          : desarrolloVacio(hoyReal(), responsablePorOmision),
      );
    }
  }, [abierto, desarrollo, form, responsablePorOmision]);

  const guardar = useMutacion({
    ejecutar: (valores: DesarrolloFormulario) =>
      desarrollo
        ? editarDesarrollo(desarrollo.id, entradaDeDesarrollo(valores))
        : crearDesarrollo(entradaDeDesarrollo(valores)),
    exito: (guardado) =>
      desarrollo ? `Se guardó ${guardado.nombre}.` : `Se dio de alta ${guardado.nombre}.`,
  });

  const itemsProyecto: Record<string, string> = {
    [SIN_PROYECTO]: "Sin proyecto",
    ...Object.fromEntries(proyectos.map((p) => [p.id, p.nombre])),
  };

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>
            {desarrollo ? `Editar ${desarrollo.nombre}` : "Nuevo desarrollo"}
          </DialogTitle>
          <DialogDescription>
            Etapa, avance e hitos se operan desde su detalle.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={form.handleSubmit(async (valores) => {
            const resultado = await guardar.ejecutar(valores);
            if (resultado.ok) {
              onAbiertoChange(false);
              onGuardado?.(resultado.salida);
            }
          })}
        >
          <CampoFormulario
            etiqueta="Nombre"
            htmlFor="desarrollo-nombre"
            requerido
            error={errors.nombre?.message}
          >
            <Input
              id="desarrollo-nombre"
              autoComplete="off"
              {...form.register("nombre")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Ciudad"
            htmlFor="desarrollo-ciudad"
            requerido
            error={errors.ciudad?.message}
          >
            <Input
              id="desarrollo-ciudad"
              autoComplete="off"
              {...form.register("ciudad")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Inicio"
            htmlFor="desarrollo-inicio"
            requerido
            error={errors.inicio?.message}
          >
            <Input id="desarrollo-inicio" type="date" {...form.register("inicio")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha objetivo"
            htmlFor="desarrollo-objetivo"
            requerido
            error={errors.fechaObjetivo?.message}
          >
            <Input
              id="desarrollo-objetivo"
              type="date"
              {...form.register("fechaObjetivo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Área (m²)"
            htmlFor="desarrollo-area"
            requerido
            error={errors.areaM2?.message}
          >
            <Input
              id="desarrollo-area"
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              {...form.register("areaM2", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Costo de adquisición"
            htmlFor="desarrollo-costo"
            requerido
            error={errors.costoAdquisicion?.message}
          >
            <Controller
              control={form.control}
              name="costoAdquisicion"
              render={({ field }) => (
                <CampoMoneda
                  id="desarrollo-costo"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Responsable"
            htmlFor="desarrollo-responsable"
            requerido
            error={errors.responsableId?.message}
          >
            <Controller
              control={form.control}
              name="responsableId"
              render={({ field }) => (
                <Select
                  items={Object.fromEntries(responsables.map((u) => [u.id, u.nombre]))}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="desarrollo-responsable" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {responsables.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          {proyectos.length > 0 ? (
            <CampoFormulario
              etiqueta="Proyecto de obra"
              htmlFor="desarrollo-proyecto"
              ayuda="Liga opcional al proyecto de Control de obra."
            >
              <Controller
                control={form.control}
                name="proyectoId"
                render={({ field }) => (
                  <Select
                    items={itemsProyecto}
                    value={field.value}
                    onValueChange={(valor) => field.onChange(valor ?? SIN_PROYECTO)}
                  >
                    <SelectTrigger id="desarrollo-proyecto" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SIN_PROYECTO}>Sin proyecto</SelectItem>
                      {proyectos.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          ) : null}
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={desarrollo ? "Guardar cambios" : "Dar de alta"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
