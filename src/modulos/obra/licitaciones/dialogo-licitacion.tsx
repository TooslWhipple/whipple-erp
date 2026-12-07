"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ETIQUETA_PARTIDA,
  PARTIDAS_OBRA,
  proveedoresDePartida,
  type Proveedor,
} from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import { crearLicitacion } from "../datos/servicios";
import type { Licitacion } from "../dominio/tipos";
import {
  esquemaLicitacion,
  type LicitacionFormulario,
  type LicitacionValidada,
} from "./esquemas";

const VACIA: LicitacionFormulario = {
  partida: "ACABADOS",
  presupuestoBase: Number.NaN,
  invitados: [],
};

/** Alta de una licitación: partida, presupuesto base y contratistas a invitar. */
export function DialogoLicitacion({
  abierto,
  onAbiertoChange,
  proyectoId,
  proveedores,
  onCreada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  proyectoId: string;
  proveedores: readonly Proveedor[];
  onCreada: (licitacion: Licitacion) => void;
}) {
  const form = useForm<LicitacionFormulario, unknown, LicitacionValidada>({
    resolver: zodResolver(esquemaLicitacion),
    defaultValues: VACIA,
  });
  const { errors } = form.formState;
  const partida = useWatch({ control: form.control, name: "partida" });
  const candidatos = proveedoresDePartida(proveedores, partida);

  useEffect(() => {
    if (abierto) form.reset(VACIA);
  }, [abierto, form]);

  const crear = useMutacion({
    ejecutar: (valores: LicitacionValidada) =>
      crearLicitacion({ proyectoId, ...valores }),
    exito: (licitacion) => `Licitación ${licitacion.folio} creada.`,
  });

  async function enviar(valores: LicitacionValidada) {
    const resultado = await crear.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onCreada(resultado.salida);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !crear.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Nueva licitación</DialogTitle>
          <DialogDescription>
            Elige la partida y a quién invitar. El catálogo de conceptos se define
            después, antes de enviar las invitaciones.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Partida"
              htmlFor="licitacion-partida"
              requerido
              error={errors.partida?.message}
            >
              <Controller
                control={form.control}
                name="partida"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_PARTIDA}
                    value={field.value}
                    onValueChange={(valor) => {
                      const elegida = PARTIDAS_OBRA.find((p) => p === valor);
                      if (!elegida) return;
                      field.onChange(elegida);
                      form.setValue("invitados", []);
                    }}
                  >
                    <SelectTrigger id="licitacion-partida" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PARTIDAS_OBRA.map((p) => (
                        <SelectItem key={p} value={p}>
                          {ETIQUETA_PARTIDA[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Presupuesto base"
              htmlFor="licitacion-presupuesto"
              requerido
              error={errors.presupuestoBase?.message}
              ayuda="Interno, sin IVA: contra él se comparan las propuestas."
            >
              <Controller
                control={form.control}
                name="presupuestoBase"
                render={({ field }) => (
                  <CampoMoneda
                    id="licitacion-presupuesto"
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  />
                )}
              />
            </CampoFormulario>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-xs font-medium text-texto">
              Contratistas a invitar <span className="text-peligro">*</span>
            </legend>
            {candidatos.length === 0 ? (
              <p className="text-sm text-texto-secundario">
                No hay contratistas activos para esta partida. Dalos de alta en
                Proveedores.
              </p>
            ) : (
              <Controller
                control={form.control}
                name="invitados"
                render={({ field }) => (
                  <ul className="flex flex-col gap-2 rounded-lg border border-borde p-3">
                    {candidatos.map((p) => (
                      <li key={p.id}>
                        <Label className="text-sm font-normal">
                          <Checkbox
                            checked={field.value.includes(p.id)}
                            onCheckedChange={(marcado) =>
                              field.onChange(
                                marcado
                                  ? [...field.value, p.id]
                                  : field.value.filter((id) => id !== p.id),
                              )
                            }
                          />
                          {p.nombre}
                        </Label>
                      </li>
                    ))}
                  </ul>
                )}
              />
            )}
            {errors.invitados?.message ? (
              <p className="text-xs text-peligro">{errors.invitados.message}</p>
            ) : null}
          </fieldset>

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={crear.pendiente}
            textoGuardar="Crear licitación"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
