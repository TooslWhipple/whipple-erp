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
import { useMutacion } from "@/nucleo/datos/hooks";

import { registrarAvisoDePedido } from "../datos/servicios-pedidos";
import {
  ETAPAS_DE_PEDIDO,
  ETIQUETA_ETAPA_PEDIDO,
  ETIQUETA_FUENTE_AVISO,
  FUENTES_DE_AVISO,
} from "../dominio/pedidos";
import type { OrdenCompra } from "../dominio/tipos";
import {
  AVISO_INICIAL,
  avisoDeFormulario,
  esquemaAviso,
  type AvisoFormulario,
} from "./esquemas";

const SIN_ETAPA = "sin-etapa";

/**
 * «Registrar aviso»: lo que dijo el proveedor o la paquetería. Mueve la etapa
 * (nunca hacia atrás) y la fecha estimada; la fecha comprometida no cambia.
 */
export function DialogoAviso({
  abierto,
  onAbiertoChange,
  orden,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  orden: Pick<OrdenCompra, "id" | "folio">;
}) {
  const form = useForm<AvisoFormulario>({
    resolver: zodResolver(esquemaAviso),
    defaultValues: AVISO_INICIAL,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(AVISO_INICIAL);
  }, [abierto, form]);

  const registrar = useMutacion({
    ejecutar: (valores: AvisoFormulario) =>
      registrarAvisoDePedido(orden.id, avisoDeFormulario(valores)),
    exito: `Aviso registrado en el pedido ${orden.folio}.`,
  });

  async function enviar(valores: AvisoFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const itemsFuente = Object.fromEntries(
    FUENTES_DE_AVISO.map((f) => [f, ETIQUETA_FUENTE_AVISO[f]]),
  );
  const itemsEtapa = {
    [SIN_ETAPA]: "Sin cambio de etapa",
    ...Object.fromEntries(ETAPAS_DE_PEDIDO.map((e) => [e, ETIQUETA_ETAPA_PEDIDO[e]])),
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar aviso de {orden.folio}</DialogTitle>
          <DialogDescription>
            La etapa no retrocede y la fecha estimada no baja de hoy. La fecha
            comprometida solo se cambia aparte, con motivo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario etiqueta="Fuente" htmlFor="aviso-fuente" requerido>
            <Controller
              control={form.control}
              name="fuente"
              render={({ field }) => (
                <Select
                  items={itemsFuente}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="aviso-fuente" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FUENTES_DE_AVISO.map((fuente) => (
                      <SelectItem key={fuente} value={fuente}>
                        {ETIQUETA_FUENTE_AVISO[fuente]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Nueva etapa" htmlFor="aviso-etapa">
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
                    <SelectTrigger id="aviso-etapa" className="w-full">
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
              etiqueta="Nueva fecha estimada"
              htmlFor="aviso-eta"
              error={errors.eta?.message}
            >
              <Input id="aviso-eta" type="date" {...form.register("eta")} />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Qué dice el aviso"
            htmlFor="aviso-texto"
            requerido
            error={errors.texto?.message}
          >
            <Textarea id="aviso-texto" rows={3} {...form.register("texto")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar aviso"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
