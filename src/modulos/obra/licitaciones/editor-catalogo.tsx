"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import { AccionesFormulario } from "@/components/shared";
import { Button } from "@/components/ui/button";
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
import { ETIQUETA_UNIDAD, UNIDADES } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import { definirCatalogo } from "../datos/servicios";
import type { Licitacion } from "../dominio/tipos";
import {
  capturaDeCatalogo,
  catalogoDeCaptura,
  esquemaCatalogo,
  siguienteIdConcepto,
  type CapturaConcepto,
  type CatalogoFormulario,
} from "./esquemas";

function conceptoVacio(id: string): CapturaConcepto {
  return { id, clave: "", descripcion: "", unidad: "M2", volumen: "" };
}

function valoresIniciales(licitacion: Licitacion): CatalogoFormulario {
  return {
    conceptos:
      licitacion.conceptos.length > 0
        ? capturaDeCatalogo(licitacion.conceptos)
        : [conceptoVacio("k1")],
  };
}

/** Editor del catálogo de conceptos que se licita (sin precios), mientras no haya respuestas. */
export function EditorCatalogo({
  abierto,
  onAbiertoChange,
  licitacion,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
}) {
  const esquema = useMemo(() => esquemaCatalogo(licitacion), [licitacion]);
  const form = useForm<CatalogoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciales(licitacion),
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "conceptos",
  });

  useEffect(() => {
    if (abierto) form.reset(valoresIniciales(licitacion));
  }, [abierto, licitacion, form]);

  const guardar = useMutacion({
    ejecutar: (valores: CatalogoFormulario) =>
      definirCatalogo(licitacion.id, catalogoDeCaptura(valores.conceptos)),
    exito: "Catálogo guardado.",
  });

  async function enviar(valores: CatalogoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const errorGeneral = errors.conceptos?.root?.message ?? errors.conceptos?.message;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Catálogo de conceptos</DialogTitle>
          <DialogDescription>
            Lo que cotizan los contratistas: clave, descripción, unidad y volumen. Se
            puede editar hasta que alguien responda con precios.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <ul className="flex flex-col gap-3">
            {fields.map((field, i) => {
              const error = errors.conceptos?.[i]?.clave?.message;
              const base = `catalogo-${field.id}`;
              return (
                <li key={field.id} className="flex flex-col gap-1">
                  <div className="grid grid-cols-[96px_minmax(0,1fr)_104px_104px_32px] items-start gap-2">
                    <Input
                      aria-label={`Clave del concepto ${i + 1}`}
                      className="font-mono"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${base}-error` : undefined}
                      {...form.register(`conceptos.${i}.clave`)}
                    />
                    <Input
                      aria-label={`Descripción del concepto ${i + 1}`}
                      {...form.register(`conceptos.${i}.descripcion`)}
                    />
                    <Controller
                      control={form.control}
                      name={`conceptos.${i}.unidad`}
                      render={({ field: campo }) => (
                        <Select
                          items={ETIQUETA_UNIDAD}
                          value={campo.value}
                          onValueChange={(valor) => {
                            const unidad = UNIDADES.find((u) => u === valor);
                            if (unidad) campo.onChange(unidad);
                          }}
                        >
                          <SelectTrigger
                            aria-label={`Unidad del concepto ${i + 1}`}
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {UNIDADES.map((u) => (
                              <SelectItem key={u} value={u}>
                                {ETIQUETA_UNIDAD[u]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <Input
                      aria-label={`Volumen del concepto ${i + 1}`}
                      inputMode="decimal"
                      className="text-right tabular-nums"
                      {...form.register(`conceptos.${i}.volumen`)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar el concepto ${i + 1}`}
                      onClick={() => remove(i)}
                      disabled={fields.length === 1}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {error ? (
                    <span id={`${base}-error`} className="text-xs text-peligro">
                      {error}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                append(conceptoVacio(siguienteIdConcepto(form.getValues("conceptos"))))
              }
            >
              <Plus aria-hidden />
              Agregar concepto
            </Button>
            <span className="text-xs text-texto-terciario">
              Columnas: clave, descripción, unidad y volumen.
            </span>
          </div>
          {errorGeneral ? <p className="text-sm text-peligro">{errorGeneral}</p> : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Guardar catálogo"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
