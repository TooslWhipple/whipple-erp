"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { CampoFormulario, SelectorBuscable } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Proyecto } from "@/modulos/proyectos";

import { normalizarZona } from "../dominio/operativo";
import { UBICAR_VACIO, esquemaUbicar, type UbicarFormulario } from "./esquemas";

/**
 * Primer paso de Ubicar (decisión 12): elegir un proyecto sin ubicación y su
 * zona. Al aceptar no se guarda nada: el mapa entra en modo colocar y el clic
 * sobre el mapa es el que guarda.
 */
export function DialogoUbicar({
  abierto,
  onAbiertoChange,
  proyectos,
  zonasSugeridas,
  onAceptar,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Proyectos de la sucursal activa que todavía no están en el mapa. */
  proyectos: readonly Proyecto[];
  zonasSugeridas: readonly string[];
  onAceptar: (valores: { proyecto: Proyecto; zona: string }) => void;
}) {
  const form = useForm<UbicarFormulario>({
    resolver: zodResolver(esquemaUbicar),
    defaultValues: UBICAR_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(UBICAR_VACIO);
    }
  }, [abierto, form]);

  function aceptar(valores: UbicarFormulario) {
    const proyecto = proyectos.find((p) => p.id === valores.proyectoId);
    if (!proyecto) {
      form.setError("proyectoId", {
        message: "Ese proyecto ya no está pendiente de ubicar.",
      });
      return;
    }
    onAceptar({ proyecto, zona: normalizarZona(valores.zona, zonasSugeridas) });
    onAbiertoChange(false);
  }

  const opciones = proyectos.map((p) => ({
    valor: p.id,
    etiqueta: p.nombre,
    descripcion: p.clave,
  }));

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Ubicar una obra</DialogTitle>
          <DialogDescription>
            Elige el proyecto y su zona; después haz clic en el mapa donde está la obra.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(aceptar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Proyecto"
            htmlFor="ubicar-proyecto"
            requerido
            error={errors.proyectoId?.message}
          >
            <Controller
              control={form.control}
              name="proyectoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="ubicar-proyecto"
                  opciones={opciones}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige un proyecto sin ubicación"
                  vacio="No hay proyectos pendientes de ubicar."
                  aria-invalid={errors.proyectoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Zona"
            htmlFor="ubicar-zona"
            requerido
            error={errors.zona?.message}
            ayuda={
              zonasSugeridas.length > 0
                ? `Zonas de la sucursal: ${zonasSugeridas.join(", ")}.`
                : "Escribe una zona nueva, por ejemplo Norte o Centro."
            }
          >
            <Input
              id="ubicar-zona"
              list="ubicar-zonas-sugeridas"
              autoComplete="off"
              aria-invalid={errors.zona ? true : undefined}
              {...form.register("zona")}
            />
          </CampoFormulario>
          <datalist id="ubicar-zonas-sugeridas">
            {zonasSugeridas.map((zona) => (
              <option key={zona} value={zona} />
            ))}
          </datalist>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onAbiertoChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Elegir el punto en el mapa</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
