"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  ETIQUETA_ACTIVIDAD,
  TIPOS_ACTIVIDAD,
  registrarContactoDeCliente,
  type TipoActividad,
} from "@/modulos/ventas";
import { useMutacion } from "@/nucleo/datos/hooks";

import type { Cliente } from "../../dominio/tipos";

/**
 * Un contacto con el cliente es llamada, WhatsApp, visita o correo: los tipos
 * de actividad de ventas salvo la reunión.
 */
export type TipoContacto = Exclude<TipoActividad, "REUNION">;

function esTipoContacto(tipo: TipoActividad): tipo is TipoContacto {
  return tipo !== "REUNION";
}

/** El selector y el esquema usan esta misma lista. */
const TIPOS_CONTACTO = TIPOS_ACTIVIDAD.filter(esTipoContacto);

const esquemaContacto = z.object({
  tipo: z.enum(TIPOS_CONTACTO as [TipoContacto, ...TipoContacto[]]),
  nota: z
    .string()
    .trim()
    .min(1, "Escribe qué se habló en el contacto.")
    .max(500, "Usa una nota de hasta 500 caracteres."),
});

type ContactoFormulario = z.infer<typeof esquemaContacto>;

/**
 * «Llamar» y «Registrar visita»: el mismo diálogo con tipo y nota, que deja
 * un contacto con el cliente. La llamada es simulada.
 */
export function DialogoContacto({
  abierto,
  onAbiertoChange,
  cliente,
  tipoInicial,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cliente: Cliente;
  tipoInicial: TipoContacto;
}) {
  const form = useForm<ContactoFormulario>({
    resolver: zodResolver(esquemaContacto),
    defaultValues: { tipo: tipoInicial, nota: "" },
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) form.reset({ tipo: tipoInicial, nota: "" });
  }, [abierto, tipoInicial, form]);

  const registrar = useMutacion({
    ejecutar: (valores: ContactoFormulario) =>
      registrarContactoDeCliente({ clienteId: cliente.id, ...valores }),
    exito: (contacto) => `${ETIQUETA_ACTIVIDAD[contacto.tipo]} registrada.`,
  });

  async function enviar(valores: ContactoFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Registrar contacto con {cliente.nombre}</DialogTitle>
          <DialogDescription>
            Queda en su actividad y reinicia los días sin contacto.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          <Controller
            control={form.control}
            name="tipo"
            render={({ field }) => (
              <SegmentedControl<TipoContacto>
                etiqueta="Tipo de contacto"
                opciones={TIPOS_CONTACTO.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_ACTIVIDAD[valor],
                }))}
                valor={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {tipo === "LLAMADA" ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-borde bg-superficie-hundida p-3 text-sm">
              <span className="tabular-nums">
                {cliente.telefono ?? "El cliente no tiene teléfono capturado"}
              </span>
              <Badge variant="outline">Conexión de demostración</Badge>
            </div>
          ) : null}
          <CampoFormulario
            etiqueta="Nota"
            htmlFor="contacto-nota"
            requerido
            error={errors.nota?.message}
          >
            <Textarea
              id="contacto-nota"
              placeholder="Qué se habló y qué sigue"
              aria-invalid={errors.nota ? true : undefined}
              {...form.register("nota")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar contacto"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
