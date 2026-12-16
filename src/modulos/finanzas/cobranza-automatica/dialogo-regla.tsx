"use client";

import { useEffect } from "react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { CanalMensaje } from "@/nucleo/mensajeria";

import {
  CAMPOS_REGLA,
  ETIQUETA_CAMPO_REGLA,
  ETIQUETA_OPERADOR_REGLA,
  OPERADORES_REGLA,
  PLANTILLAS_DE_COBRANZA,
  plantillaDe,
  type ReglaDeCobranza,
} from "../dominio/cobranza";
import { guardarRegla } from "../datos/servicios-cobranza-automatica";
import {
  entradaDeRegla,
  esquemaRegla,
  formularioDeRegla,
  reglaVacia,
  type ReglaFormulario,
} from "./esquemas";

const ETIQUETA_CANAL: Record<CanalMensaje, string> = {
  WHATSAPP: "WhatsApp",
  CORREO: "Correo",
};

/** Un `Select` de opciones fijas ligado al formulario. */
function SelectFijo<T extends string>({
  id,
  valor,
  onChange,
  opciones,
}: {
  id: string;
  valor: T;
  onChange: (valor: T) => void;
  opciones: readonly { valor: T; etiqueta: string }[];
}) {
  return (
    <Select
      items={Object.fromEntries(
        opciones.map((opcion) => [opcion.valor, opcion.etiqueta]),
      )}
      value={valor}
      onValueChange={(nuevo) => {
        const elegido = opciones.find((opcion) => opcion.valor === nuevo);
        if (elegido) onChange(elegido.valor);
      }}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Alta o edición de una regla: «Si [fecha límite de pago | días vencidos] es
 * [operador] a N días, enviar [plantilla]», con su canal, la liga de pago
 * opcional y si está activa.
 */
export function DialogoRegla({
  abierto,
  onAbiertoChange,
  regla,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  regla?: ReglaDeCobranza;
}) {
  const form = useForm<ReglaFormulario>({
    resolver: zodResolver(esquemaRegla),
    defaultValues: regla ? formularioDeRegla(regla) : reglaVacia(),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(regla ? formularioDeRegla(regla) : reglaVacia());
  }, [abierto, regla, form]);

  const guardar = useMutacion({
    ejecutar: (valores: ReglaFormulario) =>
      guardarRegla(entradaDeRegla(valores, regla?.id)),
    exito: "Regla de cobranza guardada.",
  });

  async function enviar(valores: ReglaFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{regla ? "Editar regla" : "Nueva regla de cobranza"}</DialogTitle>
          <DialogDescription>
            La corrida diaria manda la plantilla a una cuenta por cliente, la más cercana
            al umbral, sin repetir el aviso.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario etiqueta="Si" htmlFor="regla-campo" requerido>
            <Controller
              control={form.control}
              name="campo"
              render={({ field }) => (
                <SelectFijo
                  id="regla-campo"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={CAMPOS_REGLA.map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_CAMPO_REGLA[valor],
                  }))}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Es" htmlFor="regla-operador" requerido>
            <Controller
              control={form.control}
              name="operador"
              render={({ field }) => (
                <SelectFijo
                  id="regla-operador"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={OPERADORES_REGLA.map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_OPERADOR_REGLA[valor],
                  }))}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Días"
            htmlFor="regla-dias"
            requerido
            error={errors.dias?.message}
          >
            <Input
              id="regla-dias"
              type="number"
              inputMode="numeric"
              min={0}
              aria-invalid={errors.dias ? true : undefined}
              {...form.register("dias", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Enviar" htmlFor="regla-plantilla" requerido>
            <Controller
              control={form.control}
              name="plantilla"
              render={({ field }) => (
                <SelectFijo
                  id="regla-plantilla"
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    const plantilla = plantillaDe(valor);
                    if (plantilla) form.setValue("canal", plantilla.canal);
                  }}
                  opciones={PLANTILLAS_DE_COBRANZA.map((plantilla) => ({
                    valor: plantilla.id,
                    etiqueta: plantilla.nombre,
                  }))}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Canal"
            htmlFor="regla-canal"
            ayuda="Sin teléfono, WhatsApp pasa a correo."
          >
            <Controller
              control={form.control}
              name="canal"
              render={({ field }) => (
                <SelectFijo<CanalMensaje>
                  id="regla-canal"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={(["WHATSAPP", "CORREO"] as const).map((valor) => ({
                    valor,
                    etiqueta: ETIQUETA_CANAL[valor],
                  }))}
                />
              )}
            />
          </CampoFormulario>
          <div className="flex flex-col justify-end gap-3">
            <Controller
              control={form.control}
              name="incluirLiga"
              render={({ field }) => (
                <Label className="text-sm font-normal">
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                  Incluir liga de pago
                </Label>
              )}
            />
            <Controller
              control={form.control}
              name="activa"
              render={({ field }) => (
                <Label className="text-sm font-normal">
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                  Activa
                </Label>
              )}
            />
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={regla ? "Guardar cambios" : "Crear regla"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
