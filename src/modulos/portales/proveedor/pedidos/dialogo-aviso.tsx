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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ETIQUETA_ETAPA_PEDIDO, type EtapaDePedido } from "@/modulos/compras";
import { useMutacion } from "@/nucleo/datos/hooks";

import { InsigniaDemostracion } from "../comun/piezas";
import { avisarEtapaDePedido } from "../datos/servicios";
import {
  AVISO_INICIAL,
  avisoDeFormulario,
  esquemaAvisoDelPortal,
  type AvisoDelPortalFormulario,
} from "./esquemas";

const SIN_ETAPA = "sin-etapa";

/**
 * «Avisar estado» (decisión 9): el proveedor elige una etapa posterior a la
 * actual (nunca «Entregado»), una fecha estimada y un texto. La fecha
 * comprometida no se toca: solo la cambia Compras.
 */
export function DialogoAvisoDelPortal({
  abierto,
  onAbiertoChange,
  proveedorId,
  pedido,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  proveedorId: string;
  pedido: { id: string; folio: string; etapasAvisables: readonly EtapaDePedido[] };
}) {
  const form = useForm<AvisoDelPortalFormulario>({
    resolver: zodResolver(esquemaAvisoDelPortal),
    defaultValues: AVISO_INICIAL,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(AVISO_INICIAL);
  }, [abierto, form]);

  const avisar = useMutacion({
    ejecutar: (valores: AvisoDelPortalFormulario) =>
      avisarEtapaDePedido(proveedorId, pedido.id, avisoDeFormulario(valores)),
    exito: `Aviso enviado sobre el pedido ${pedido.folio}.`,
  });

  async function enviar(valores: AvisoDelPortalFormulario) {
    const resultado = await avisar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const itemsEtapa = {
    [SIN_ETAPA]: "Sin cambio de etapa",
    ...Object.fromEntries(
      pedido.etapasAvisables.map((e) => [e, ETIQUETA_ETAPA_PEDIDO[e]]),
    ),
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !avisar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Avisar estado de {pedido.folio}</DialogTitle>
          <DialogDescription>
            Cuéntanos en qué va tu pedido. La fecha comprometida solo la cambia Compras;
            la entrega la confirma el almacén al recibir.
          </DialogDescription>
        </DialogHeader>
        <div>
          <InsigniaDemostracion />
        </div>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Nueva etapa" htmlFor="portal-aviso-etapa">
              <Controller
                control={form.control}
                name="etapa"
                render={({ field }) => (
                  <Select
                    items={itemsEtapa}
                    value={field.value === "" ? SIN_ETAPA : field.value}
                    onValueChange={(valor) =>
                      field.onChange(!valor || valor === SIN_ETAPA ? "" : valor)
                    }
                  >
                    <SelectTrigger id="portal-aviso-etapa" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(itemsEtapa).map(([valor, etiqueta]) => (
                        <SelectItem key={valor} value={valor}>
                          {etiqueta}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fecha estimada de llegada"
              htmlFor="portal-aviso-eta"
              error={errors.eta?.message}
            >
              <Input id="portal-aviso-eta" type="date" {...form.register("eta")} />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Tu aviso"
            htmlFor="portal-aviso-texto"
            requerido
            error={errors.texto?.message}
          >
            <Textarea id="portal-aviso-texto" rows={3} {...form.register("texto")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={avisar.pendiente}
            textoGuardar="Enviar aviso"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
