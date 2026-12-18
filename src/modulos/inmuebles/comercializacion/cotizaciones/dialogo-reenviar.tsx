"use client";

import { useState } from "react";

import {
  AccionesFormulario,
  InsigniaDemostracion,
  SegmentedControl,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMutacion } from "@/nucleo/datos/hooks";

import { reenviarCotizacion } from "../datos/servicios";
import {
  ETIQUETA_CANAL_REENVIO,
  mensajeDeReenvio,
  type CanalReenvio,
  type DatosDeReenvio,
} from "../dominio/cotizacion";

const CANALES: readonly { valor: CanalReenvio; etiqueta: string }[] = [
  { valor: "WHATSAPP", etiqueta: ETIQUETA_CANAL_REENVIO.WHATSAPP },
  { valor: "CORREO", etiqueta: ETIQUETA_CANAL_REENVIO.CORREO },
];

/**
 * Reenviar una cotización enviada con su apartado vigente (simulado): se elige
 * WhatsApp o correo y se ve el mensaje antes de mandarlo. No cambia el estado,
 * la vigencia ni el apartado; el reenvío queda en la bitácora.
 */
export function DialogoReenviar({
  cotizacionId,
  datos,
  abierto,
  onAbiertoChange,
}: {
  cotizacionId: string;
  datos: DatosDeReenvio;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const [canal, setCanal] = useState<CanalReenvio>("WHATSAPP");
  const reenviar = useMutacion({
    ejecutar: (elegido: CanalReenvio) => reenviarCotizacion(cotizacionId, elegido),
    exito: (cotizacion) =>
      `${cotizacion.folio} reenviada por ${ETIQUETA_CANAL_REENVIO[canal]} (simulado).`,
  });

  async function enviar() {
    if ((await reenviar.ejecutar(canal)).ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !reenviar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Reenviar cotización {datos.cotizacion.folio}</DialogTitle>
          <DialogDescription>
            Le recuerda la oferta a {datos.destinatario}. La cotización sigue enviada, con
            la misma vigencia y el mismo apartado.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            void enviar();
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl<CanalReenvio>
              etiqueta="Canal del reenvío"
              opciones={CANALES}
              valor={canal}
              onChange={setCanal}
            />
            <InsigniaDemostracion />
          </div>
          <div className="flex flex-col gap-1.5">
            <span id="mensaje-reenvio" className="text-sm font-medium text-texto">
              Mensaje
            </span>
            <p
              aria-labelledby="mensaje-reenvio"
              className="rounded-md border border-borde bg-superficie-hundida p-3 text-sm whitespace-pre-line text-texto"
            >
              {mensajeDeReenvio(datos, canal)}
            </p>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={reenviar.pendiente}
            textoGuardar={`Reenviar por ${ETIQUETA_CANAL_REENVIO[canal]}`}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
