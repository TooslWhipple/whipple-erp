"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import { enviarInvitaciones } from "../datos/servicios";
import { pendientesDeInvitar, rondaAbierta } from "../dominio/licitacion";
import type { CanalInvitacion, Licitacion } from "../dominio/tipos";
import { nombreProveedor } from "./agregados";
import { esquemaInvitaciones, type InvitacionesFormulario } from "./esquemas";

const CANALES: readonly { valor: CanalInvitacion; etiqueta: string }[] = [
  { valor: "WHATSAPP", etiqueta: "WhatsApp" },
  { valor: "CORREO", etiqueta: "Correo" },
];

/** Contacto que el canal necesita del padrón. */
function contactoDe(
  proveedor: Proveedor | undefined,
  canal: CanalInvitacion,
): string | undefined {
  return canal === "WHATSAPP" ? proveedor?.telefono : proveedor?.correo;
}

/**
 * Envío (simulado) del catálogo a los contratistas de la ronda abierta o de la
 * siguiente, que se abre al enviar.
 */
export function DialogoInvitaciones({
  abierto,
  onAbiertoChange,
  licitacion,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
  proveedores: readonly Proveedor[];
}) {
  const pendientes = pendientesDeInvitar(licitacion);
  const abiertaAhora = rondaAbierta(licitacion);
  const numeroRonda = abiertaAhora ? abiertaAhora.numero : licitacion.rondas.length + 1;
  const form = useForm<InvitacionesFormulario>({
    resolver: zodResolver(esquemaInvitaciones),
    defaultValues: { canal: "WHATSAPP", proveedorIds: pendientes },
  });
  const { errors } = form.formState;
  const canal = useWatch({ control: form.control, name: "canal" });

  useEffect(() => {
    if (abierto)
      form.reset({ canal: "WHATSAPP", proveedorIds: pendientesDeInvitar(licitacion) });
  }, [abierto, licitacion, form]);

  const enviar = useMutacion({
    ejecutar: (valores: InvitacionesFormulario) =>
      enviarInvitaciones(licitacion.id, valores.proveedorIds, valores.canal),
    exito: "Invitaciones enviadas (envío simulado).",
  });

  async function alEnviar(valores: InvitacionesFormulario) {
    const resultado = await enviar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !enviar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Enviar invitaciones a la ronda {numeroRonda}</DialogTitle>
            <StatusChip tono="morado" etiqueta="Envío simulado" />
          </div>
          <DialogDescription>
            {abiertaAhora
              ? "La ronda ya está abierta: se invita a los participantes que aún no tienen su invitación."
              : `Al enviar se abre la ronda ${numeroRonda} con los contratistas que siguen compitiendo.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(alEnviar)} noValidate className="grid gap-4">
          <CampoFormulario etiqueta="Canal" htmlFor="invitaciones-canal" requerido>
            <div id="invitaciones-canal">
              <Controller
                control={form.control}
                name="canal"
                render={({ field }) => (
                  <SegmentedControl<CanalInvitacion>
                    etiqueta="Canal de envío"
                    opciones={CANALES}
                    valor={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </CampoFormulario>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-xs font-medium text-texto">
              Contratistas <span className="text-peligro">*</span>
            </legend>
            <Controller
              control={form.control}
              name="proveedorIds"
              render={({ field }) => (
                <ul className="flex flex-col gap-2 rounded-lg border border-borde p-3">
                  {pendientes.map((id) => {
                    const proveedor = proveedores.find((p) => p.id === id);
                    const contacto = contactoDe(proveedor, canal);
                    return (
                      <li key={id}>
                        <Label className="text-sm font-normal">
                          <Checkbox
                            checked={field.value.includes(id)}
                            onCheckedChange={(marcado) =>
                              field.onChange(
                                marcado
                                  ? [...field.value, id]
                                  : field.value.filter((x) => x !== id),
                              )
                            }
                          />
                          <span className="flex min-w-0 flex-col">
                            <span>{nombreProveedor(proveedores, id)}</span>
                            <span className="text-xs text-texto-secundario">
                              {contacto ?? "Sin dato de contacto en el padrón"}
                            </span>
                          </span>
                        </Label>
                      </li>
                    );
                  })}
                </ul>
              )}
            />
            {errors.proveedorIds?.message ? (
              <p className="text-xs text-peligro">{errors.proveedorIds.message}</p>
            ) : null}
          </fieldset>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={enviar.pendiente}
            textoGuardar="Enviar invitaciones"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
