"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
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
import { Textarea } from "@/components/ui/textarea";

import {
  CALIFICACIONES_DE_ENTREGA,
  ETIQUETA_MOTIVO_DE_NO_ENTREGA,
  MAXIMO_COMENTARIO_ENCUESTA,
  MOTIVOS_DE_NO_ENTREGA,
  validarMotivoDeNoEntrega,
} from "../dominio/entrega";
import {
  ENCUESTA_VACIA,
  FIRMA_VACIA,
  NO_ENTREGA_VACIA,
  esquemaEncuesta,
  esquemaFirma,
  esquemaNoEntrega,
  type EncuestaFormulario,
  type FirmaFormulario,
  type NoEntregaFormulario,
} from "./esquemas";

/* Formularios del teléfono del operador: firma, encuesta y no entrega. */

/** Firma simulada: el nombre de quien recibe; la hora la pone el servicio. */
export function FormularioFirma({
  pendiente,
  onFirmar,
}: {
  pendiente: boolean;
  onFirmar: (nombre: string) => Promise<boolean>;
}) {
  const form = useForm<FirmaFormulario>({
    resolver: zodResolver(esquemaFirma),
    defaultValues: FIRMA_VACIA,
  });
  const { errors } = form.formState;

  async function enviar(valores: FirmaFormulario) {
    if (await onFirmar(valores.nombre)) form.reset(FIRMA_VACIA);
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-2">
      <CampoFormulario
        etiqueta="Nombre de quien recibe"
        htmlFor="reparto-firma"
        requerido
        error={errors.nombre?.message}
      >
        <Input
          id="reparto-firma"
          autoComplete="off"
          aria-invalid={errors.nombre ? true : undefined}
          {...form.register("nombre")}
        />
      </CampoFormulario>
      <Button type="submit" variant="outline" disabled={pendiente}>
        Firmar de recibido
      </Button>
    </form>
  );
}

const ITEMS_CALIFICACION = Object.fromEntries(
  CALIFICACIONES_DE_ENTREGA.map((c) => [String(c), `${c} de 5`]),
);

/** Encuesta opcional: calificación de 1 a 5 y comentario. */
export function FormularioEncuesta({
  pendiente,
  onGuardar,
}: {
  pendiente: boolean;
  onGuardar: (valores: EncuestaFormulario) => Promise<boolean>;
}) {
  const form = useForm<EncuestaFormulario>({
    resolver: zodResolver(esquemaEncuesta),
    defaultValues: ENCUESTA_VACIA,
  });
  const { errors } = form.formState;

  async function enviar(valores: EncuestaFormulario) {
    if (await onGuardar(valores)) form.reset(ENCUESTA_VACIA);
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-2">
      <CampoFormulario
        etiqueta="Calificación del servicio"
        htmlFor="reparto-calificacion"
        error={errors.calificacion?.message}
      >
        <Controller
          control={form.control}
          name="calificacion"
          render={({ field }) => (
            <Select
              items={ITEMS_CALIFICACION}
              value={Number.isFinite(field.value) ? String(field.value) : null}
              onValueChange={(valor) => valor && field.onChange(Number(valor))}
            >
              <SelectTrigger
                id="reparto-calificacion"
                className="w-full"
                aria-invalid={errors.calificacion ? true : undefined}
              >
                <SelectValue placeholder="Elige de 1 a 5" />
              </SelectTrigger>
              <SelectContent>
                {CALIFICACIONES_DE_ENTREGA.map((c) => (
                  <SelectItem key={c} value={String(c)}>
                    {ITEMS_CALIFICACION[String(c)]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Comentario"
        htmlFor="reparto-comentario"
        error={errors.comentario?.message}
      >
        <Textarea
          id="reparto-comentario"
          rows={2}
          maxLength={MAXIMO_COMENTARIO_ENCUESTA}
          aria-invalid={errors.comentario ? true : undefined}
          {...form.register("comentario")}
        />
      </CampoFormulario>
      <Button type="submit" variant="outline" disabled={pendiente}>
        Guardar encuesta
      </Button>
    </form>
  );
}

const ITEMS_MOTIVO = Object.fromEntries(
  MOTIVOS_DE_NO_ENTREGA.map((m) => [m, ETIQUETA_MOTIVO_DE_NO_ENTREGA[m]]),
);

/** «No entregado»: el motivo de la lista o, con «Otro», el texto libre. */
export function DialogoNoEntrega({
  abierto,
  cliente,
  pendiente,
  onCerrar,
  onConfirmar,
}: {
  abierto: boolean;
  cliente: string;
  pendiente: boolean;
  onCerrar: () => void;
  onConfirmar: (motivo: string) => Promise<void>;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>No entregado</DialogTitle>
          <DialogDescription>
            La parada de {cliente} queda sin entregar, con su motivo. No se factura ni se
            avisa al cliente.
          </DialogDescription>
        </DialogHeader>
        {abierto ? (
          <FormularioNoEntrega
            pendiente={pendiente}
            onCancelar={onCerrar}
            onConfirmar={onConfirmar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormularioNoEntrega({
  pendiente,
  onCancelar,
  onConfirmar,
}: {
  pendiente: boolean;
  onCancelar: () => void;
  onConfirmar: (motivo: string) => Promise<void>;
}) {
  const form = useForm<NoEntregaFormulario>({
    resolver: zodResolver(esquemaNoEntrega),
    defaultValues: NO_ENTREGA_VACIA,
  });
  const { errors } = form.formState;
  const clave = useWatch({ control: form.control, name: "clave" });

  async function enviar(valores: NoEntregaFormulario) {
    const motivo = validarMotivoDeNoEntrega(valores);
    if (motivo.valido) await onConfirmar(motivo.texto);
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
      <CampoFormulario
        etiqueta="Motivo"
        htmlFor="reparto-motivo"
        requerido
        error={errors.clave?.message}
      >
        <Controller
          control={form.control}
          name="clave"
          render={({ field }) => (
            <Select
              items={ITEMS_MOTIVO}
              value={field.value}
              onValueChange={(valor) => valor && field.onChange(valor)}
            >
              <SelectTrigger id="reparto-motivo" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MOTIVOS_DE_NO_ENTREGA.map((m) => (
                  <SelectItem key={m} value={m}>
                    {ETIQUETA_MOTIVO_DE_NO_ENTREGA[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </CampoFormulario>
      {clave === "OTRO" ? (
        <CampoFormulario
          etiqueta="¿Por qué no se entregó?"
          htmlFor="reparto-detalle"
          requerido
          error={errors.detalle?.message}
        >
          <Textarea
            id="reparto-detalle"
            rows={3}
            aria-invalid={errors.detalle ? true : undefined}
            {...form.register("detalle")}
          />
        </CampoFormulario>
      ) : null}
      <AccionesFormulario
        onCancelar={onCancelar}
        pendiente={pendiente}
        textoGuardar="Marcar no entregado"
      />
    </form>
  );
}
