"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { repoClientes } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";

import { programarServicio } from "./datos/servicios";
import {
  CLASIFICACIONES,
  ETIQUETA_CLASIFICACION,
  TIPOS_DE_RESIDUO,
} from "./dominio/residuos";
import type { ServicioDeRecoleccion } from "./dominio/tipos";
import {
  entradaDeServicio,
  esquemaServicio,
  formularioDeServicio,
  type ServicioFormulario,
} from "./esquemas";

/** «Nuevo servicio»: cliente generador, fecha, tipos de residuo y notas (decisión 6). */
export function DialogoServicio({
  abierto,
  onAbiertoChange,
  clienteInicial,
  onGuardado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  clienteInicial: string;
  onGuardado?: (servicio: ServicioDeRecoleccion) => void;
}) {
  const clientes = useLista(repoClientes);
  const form = useForm<ServicioFormulario>({
    resolver: zodResolver(esquemaServicio),
    defaultValues: formularioDeServicio(clienteInicial, hoy()),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(formularioDeServicio(clienteInicial, hoy()));
  }, [abierto, form, clienteInicial]);

  const mutacion = useMutacion({
    ejecutar: (valores: ServicioFormulario) =>
      programarServicio(entradaDeServicio(valores)),
    exito: (servicio) => `Se programó el servicio ${servicio.folio}.`,
  });

  async function enviar(valores: ServicioFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGuardado?.(resultado.salida);
    }
  }

  const opcionesCliente = clientes.datos
    .filter((c) => c.activo)
    .map((c) => ({ valor: c.id, etiqueta: c.nombre }));

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nuevo servicio</DialogTitle>
          <DialogDescription>
            El servicio nace pendiente; la tarea diaria lo asigna a la ruta de reparto de
            su día, o se asigna a mano desde su detalle.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Cliente generador"
              htmlFor="servicio-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="servicio-cliente"
                    opciones={opcionesCliente}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Buscar cliente"
                    aria-invalid={errors.clienteId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="servicio-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="servicio-fecha"
                type="date"
                min={hoy()}
                aria-invalid={errors.fecha ? true : undefined}
                {...form.register("fecha")}
              />
            </CampoFormulario>
          </div>
          <Controller
            control={form.control}
            name="tiposDeResiduo"
            render={({ field }) => (
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-1.5 text-xs font-medium text-texto">
                  Tipos de residuo
                  <span aria-hidden className="text-peligro">
                    *
                  </span>
                </legend>
                {CLASIFICACIONES.map((clasificacion) => (
                  <div key={clasificacion} className="flex flex-col gap-2">
                    <span className="text-xs text-texto-secundario">
                      {ETIQUETA_CLASIFICACION[clasificacion]}
                    </span>
                    {TIPOS_DE_RESIDUO.filter(
                      (t) => t.clasificacion === clasificacion,
                    ).map((tipo) => (
                      <label
                        key={tipo.id}
                        className="flex cursor-pointer items-center gap-2 text-sm text-texto"
                      >
                        <Checkbox
                          checked={field.value.includes(tipo.id)}
                          onCheckedChange={(marcado) =>
                            field.onChange(
                              marcado === true
                                ? [...field.value, tipo.id]
                                : field.value.filter((id) => id !== tipo.id),
                            )
                          }
                        />
                        {tipo.nombre}
                      </label>
                    ))}
                  </div>
                ))}
                {errors.tiposDeResiduo?.message ? (
                  <p role="alert" className="text-xs text-peligro sm:col-span-2">
                    {errors.tiposDeResiduo.message}
                  </p>
                ) : null}
              </fieldset>
            )}
          />
          <CampoFormulario
            etiqueta="Notas"
            htmlFor="servicio-notas"
            error={errors.notas?.message}
            ayuda="Opcional: acceso, horario o contacto en sitio."
          >
            <Textarea
              id="servicio-notas"
              rows={2}
              aria-invalid={errors.notas ? true : undefined}
              {...form.register("notas")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar="Programar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
