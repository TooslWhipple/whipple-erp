"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";

import {
  ETIQUETA_RESULTADO_SEGUIMIENTO,
  ETIQUETA_TIPO_SEGUIMIENTO,
  RESULTADOS_SEGUIMIENTO,
  TIPOS_SEGUIMIENTO,
} from "../dominio/cuentas";
import type {
  CuentaPorCobrar,
  ResultadoSeguimiento,
  TipoSeguimiento,
} from "../dominio/tipos";
import { registrarSeguimiento } from "../datos/servicios";
import {
  SEGUIMIENTO_VACIO,
  entradaDeSeguimiento,
  esquemaSeguimiento,
  type SeguimientoFormulario,
} from "./esquemas";

/** Registrar una gestión de cobranza: tipo, resultado, qué se habló y la próxima fecha. */
export function DialogoSeguimiento({
  abierto,
  onAbiertoChange,
  cuenta,
  cliente,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta: CuentaPorCobrar;
  cliente: string;
}) {
  const fechaHoy = hoy();
  const esquema = useMemo(() => esquemaSeguimiento(fechaHoy), [fechaHoy]);
  const form = useForm<SeguimientoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: SEGUIMIENTO_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(SEGUIMIENTO_VACIO);
    }
  }, [abierto, form]);

  const guardar = useMutacion({
    ejecutar: (valores: SeguimientoFormulario) =>
      registrarSeguimiento(entradaDeSeguimiento(cuenta.id, valores)),
    exito: "Seguimiento registrado.",
  });

  async function enviar(valores: SeguimientoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar seguimiento</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{cuenta.folio}</span> · {cliente}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Tipo de contacto"
            htmlFor="seguimiento-tipo"
            requerido
          >
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_TIPO_SEGUIMIENTO}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as TipoSeguimiento | null) ?? field.value)
                  }
                >
                  <SelectTrigger id="seguimiento-tipo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_SEGUIMIENTO.map((tipo) => (
                      <SelectItem key={tipo} value={tipo}>
                        {ETIQUETA_TIPO_SEGUIMIENTO[tipo]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Resultado" htmlFor="seguimiento-resultado" requerido>
            <Controller
              control={form.control}
              name="resultado"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_RESULTADO_SEGUIMIENTO}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as ResultadoSeguimiento | null) ?? field.value)
                  }
                >
                  <SelectTrigger id="seguimiento-resultado" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RESULTADOS_SEGUIMIENTO.map((resultado) => (
                      <SelectItem key={resultado} value={resultado}>
                        {ETIQUETA_RESULTADO_SEGUIMIENTO[resultado]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Qué se habló"
              htmlFor="seguimiento-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Textarea
                id="seguimiento-descripcion"
                placeholder="Con quién hablaste y qué se acordó."
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Próximo contacto"
            htmlFor="seguimiento-proxima"
            error={errors.proximaFecha?.message}
          >
            <Input
              id="seguimiento-proxima"
              type="date"
              min={fechaHoy}
              aria-invalid={errors.proximaFecha ? true : undefined}
              {...form.register("proximaFecha")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Registrar seguimiento"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
