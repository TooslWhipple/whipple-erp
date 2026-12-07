"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { CampoFormulario } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

import { esquemaRechazo, type RechazoFormulario } from "./esquemas-cortes";

/**
 * Rechazo con motivo obligatorio; sirve a cortes y a estimaciones. Quien lo
 * usa ejecuta la escritura en `onRechazar` y devuelve si salió bien, para
 * cerrar el diálogo solo en ese caso.
 */
export function DialogoRechazo({
  abierto,
  onAbiertoChange,
  titulo,
  descripcion,
  textoConfirmar = "Rechazar",
  etiquetaMotivo = "Motivo del rechazo",
  pendiente,
  onRechazar,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  titulo: string;
  descripcion: string;
  textoConfirmar?: string;
  etiquetaMotivo?: string;
  pendiente: boolean;
  onRechazar: (comentario: string) => Promise<boolean>;
}) {
  const form = useForm<RechazoFormulario>({
    resolver: zodResolver(esquemaRechazo),
    defaultValues: { comentario: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset({ comentario: "" });
  }, [abierto, form]);

  async function enviar(valores: RechazoFormulario) {
    if (await onRechazar(valores.comentario.trim())) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !pendiente && onAbiertoChange(abrir)}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta={etiquetaMotivo}
            htmlFor="rechazo-comentario"
            requerido
            error={errors.comentario?.message}
          >
            <Textarea
              id="rechazo-comentario"
              rows={3}
              aria-invalid={errors.comentario ? true : undefined}
              {...form.register("comentario")}
            />
          </CampoFormulario>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onAbiertoChange(false)}
              disabled={pendiente}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={pendiente}>
              {textoConfirmar}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
