"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Confirmación de una acción. Dice qué va a pasar; si es destructiva usa el
 * tono de peligro. Mientras `onConfirmar` corre, los botones se deshabilitan;
 * cerrar el diálogo lo decide quien llama (con `onAbiertoChange`).
 */
export function DialogoConfirmar({
  abierto,
  onAbiertoChange,
  titulo,
  descripcion,
  textoConfirmar = "Confirmar",
  destructivo,
  onConfirmar,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  titulo: string;
  descripcion: string;
  textoConfirmar?: string;
  destructivo?: boolean;
  onConfirmar: () => void | Promise<unknown>;
}) {
  const [pendiente, setPendiente] = useState(false);

  async function confirmar() {
    setPendiente(true);
    try {
      await onConfirmar();
    } finally {
      setPendiente(false);
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !pendiente && onAbiertoChange(abrir)}>
      <DialogContent ancho="sm" role="alertdialog">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={pendiente}
            onClick={() => onAbiertoChange(false)}
          >
            Cancelar
          </Button>
          <Button
            variant={destructivo ? "destructive" : "default"}
            disabled={pendiente}
            onClick={confirmar}
          >
            {pendiente ? "Procesando…" : textoConfirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
