"use client";

import { useState } from "react";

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
import type { Autorizacion } from "@/nucleo/autorizaciones";
import { useMutacion } from "@/nucleo/datos/hooks";

/**
 * Solicitud de una excepción de precio con su motivo obligatorio (decisión 8):
 * la usan la cotización y la renovación en borrador.
 */
export function DialogoExcepcion({
  descripcion,
  abierto,
  onAbiertoChange,
  solicitar,
}: {
  descripcion: string;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  solicitar: (motivo: string) => Promise<Autorizacion>;
}) {
  const [motivo, setMotivo] = useState("");
  const pedir = useMutacion({
    ejecutar: solicitar,
    exito: (a) => `Se solicitó la excepción ${a.folio}: espera a Dirección.`,
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Solicitar excepción de precio</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <CampoFormulario
          etiqueta="Motivo"
          htmlFor="excepcion-motivo"
          requerido
          ayuda="Dirección la autoriza y Finanzas la aplica; queda quién la pidió y por qué."
        >
          <Textarea
            id="excepcion-motivo"
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={!motivo.trim() || pedir.pendiente}
            onClick={async () => {
              const resultado = await pedir.ejecutar(motivo);
              if (resultado.ok) {
                setMotivo("");
                onAbiertoChange(false);
              }
            }}
          >
            Solicitar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
