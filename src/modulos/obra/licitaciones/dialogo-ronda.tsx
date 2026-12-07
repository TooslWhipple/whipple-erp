"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useMutacion } from "@/nucleo/datos/hooks";

import { registrarRonda, responderLicitacion } from "../datos/servicios";
import { proveedoresActivos, rondaAbierta } from "../dominio/licitacion";
import type { Licitacion } from "../dominio/tipos";
import { nombreProveedor, type ProveedorNombrado } from "./agregados";
import {
  capturaDePrecios,
  entradaDeRonda,
  esquemaRespuesta,
  esquemaRonda,
  preciosDeCaptura,
  type RespuestaFormulario,
  type RespuestaValidada,
  type RondaFormulario,
} from "./esquemas";
import { FormularioPrecios } from "./formulario-precios";

/**
 * Respuesta de un contratista en la ronda abierta, capturada por control de
 * obra a su nombre (con catálogo, por precio unitario).
 */
export function DialogoRespuesta({
  abierto,
  onAbiertoChange,
  licitacion,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
  proveedores: readonly ProveedorNombrado[];
}) {
  const abierta = rondaAbierta(licitacion);
  const participantes = abierta?.propuestas ?? [];
  const esquema = useMemo(() => esquemaRespuesta(licitacion), [licitacion]);
  const form = useForm<RespuestaFormulario, unknown, RespuestaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: { proveedorId: "", precios: {} },
  });
  const { errors } = form.formState;
  const proveedorId = useWatch({ control: form.control, name: "proveedorId" });

  useEffect(() => {
    if (abierto) form.reset({ proveedorId: "", precios: {} });
  }, [abierto, form]);

  const responder = useMutacion({
    ejecutar: (valores: RespuestaValidada) =>
      responderLicitacion(
        licitacion.id,
        valores.proveedorId,
        preciosDeCaptura(licitacion.conceptos, valores.precios),
        "PMO",
      ),
    exito: "Respuesta guardada.",
  });

  async function enviar(valores: RespuestaValidada) {
    const resultado = await responder.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !responder.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            Capturar respuesta de la ronda {abierta?.numero ?? ""}
          </DialogTitle>
          <DialogDescription>
            Captura los precios unitarios que el contratista te envió. Se puede corregir
            mientras la ronda siga abierta.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Contratista"
            htmlFor="respuesta-proveedor"
            requerido
            error={errors.proveedorId?.message}
          >
            <Controller
              control={form.control}
              name="proveedorId"
              render={({ field }) => (
                <Select
                  items={Object.fromEntries(
                    participantes.map((p) => [
                      p.proveedorId,
                      nombreProveedor(proveedores, p.proveedorId),
                    ]),
                  )}
                  value={field.value === "" ? null : field.value}
                  onValueChange={(valor) => {
                    const id = valor === null ? "" : String(valor);
                    field.onChange(id);
                    const previa = participantes.find((p) => p.proveedorId === id);
                    form.setValue("precios", capturaDePrecios(previa?.precios));
                    form.clearErrors();
                  }}
                >
                  <SelectTrigger id="respuesta-proveedor" className="w-full">
                    <SelectValue placeholder="Elige el contratista" />
                  </SelectTrigger>
                  <SelectContent>
                    {participantes.map((p) => (
                      <SelectItem key={p.proveedorId} value={p.proveedorId}>
                        {nombreProveedor(proveedores, p.proveedorId)}
                        {p.respondio ? " (ya respondió)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          {proveedorId ? (
            <FormularioPrecios
              conceptos={licitacion.conceptos}
              form={form}
              prefijoId="respuesta-precio"
            />
          ) : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={responder.pendiente}
            textoGuardar="Guardar respuesta"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function rondaVacia(licitacion: Licitacion): RondaFormulario {
  return {
    montos: Object.fromEntries(
      proveedoresActivos(licitacion).map((id) => [id, { texto: "", noRespondio: false }]),
    ),
  };
}

/** Registro de una ronda por monto (licitaciones sin catálogo): monto o "no respondió" por contratista. */
export function DialogoRonda({
  abierto,
  onAbiertoChange,
  licitacion,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
  proveedores: readonly ProveedorNombrado[];
}) {
  const participantes = proveedoresActivos(licitacion);
  const esquema = useMemo(
    () => esquemaRonda(licitacion, proveedoresActivos(licitacion)),
    [licitacion],
  );
  const form = useForm<RondaFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: rondaVacia(licitacion),
  });
  const { errors } = form.formState;
  const montos = useWatch({ control: form.control, name: "montos" });

  useEffect(() => {
    if (abierto) form.reset(rondaVacia(licitacion));
  }, [abierto, licitacion, form]);

  const registrar = useMutacion({
    ejecutar: (valores: RondaFormulario) =>
      registrarRonda(licitacion.id, entradaDeRonda(participantes, valores.montos)),
    exito: "Ronda registrada.",
  });

  async function enviar(valores: RondaFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const errorGeneral =
    typeof errors.montos?.message === "string" ? errors.montos.message : undefined;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar ronda {licitacion.rondas.length + 1}</DialogTitle>
          <DialogDescription>
            Captura el monto total de cada contratista o marca que no respondió.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <ul className="flex flex-col gap-3">
            {participantes.map((id) => {
              const campo = `ronda-monto-${id}`;
              const error = errors.montos?.[id]?.texto?.message;
              const noRespondio = montos?.[id]?.noRespondio ?? false;
              return (
                <li key={id} className="grid gap-1.5">
                  <label htmlFor={campo} className="text-xs font-medium text-texto">
                    {nombreProveedor(proveedores, id)}
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <Input
                      id={campo}
                      inputMode="decimal"
                      placeholder="$ 0.00"
                      className="w-48 text-right tabular-nums"
                      disabled={noRespondio}
                      aria-invalid={error ? true : undefined}
                      {...form.register(`montos.${id}.texto`)}
                    />
                    <Controller
                      control={form.control}
                      name={`montos.${id}.noRespondio`}
                      render={({ field }) => (
                        <Label className="text-sm font-normal">
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(marcado) => field.onChange(marcado)}
                          />
                          No respondió
                        </Label>
                      )}
                    />
                  </div>
                  {error ? <span className="text-xs text-peligro">{error}</span> : null}
                </li>
              );
            })}
          </ul>
          {errorGeneral ? <p className="text-sm text-peligro">{errorGeneral}</p> : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar ronda"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
