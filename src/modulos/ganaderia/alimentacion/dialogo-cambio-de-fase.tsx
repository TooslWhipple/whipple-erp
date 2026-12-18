"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad } from "@/nucleo/formato";

import { LARGO_MAXIMO_DE_RESPONSABLE, registrarCambioDeFase } from "../datos/servicios";
import { ETIQUETA_FASE } from "../dominio/parametros";
import type { CicloDeEngorda, FaseDeAlimentacion } from "../dominio/tipos";

const esquemaCambio = z.object({
  responsable: z
    .string()
    .trim()
    .min(1, "Escribe el responsable del cambio.")
    .max(
      LARGO_MAXIMO_DE_RESPONSABLE,
      `Hasta ${formatCantidad(LARGO_MAXIMO_DE_RESPONSABLE, "letra", "letras")}.`,
    ),
});

type CambioFormulario = z.input<typeof esquemaCambio>;
type CambioValidado = z.output<typeof esquemaCambio>;

/**
 * Registro del cambio a la fase que sigue (paso 9 del sub-plan 19), con fecha
 * de hoy. Propone al responsable de turno del corral, editable. Manda la fase
 * que muestra: si alguien ya la cambió, el servicio lo rechaza.
 */
export function DialogoCambioDeFase({
  ciclo,
  corral,
  actual,
  siguiente,
  responsableDeTurno,
  onCerrar,
}: {
  ciclo: CicloDeEngorda;
  corral: string;
  actual: FaseDeAlimentacion;
  siguiente: FaseDeAlimentacion;
  responsableDeTurno: string;
  onCerrar: () => void;
}) {
  const form = useForm<CambioFormulario, unknown, CambioValidado>({
    resolver: zodResolver(esquemaCambio),
    defaultValues: { responsable: responsableDeTurno },
  });
  const { errors } = form.formState;
  const destino = ETIQUETA_FASE[siguiente].toLowerCase();

  const guardar = useMutacion({
    ejecutar: (valores: CambioValidado) =>
      registrarCambioDeFase(ciclo.id, valores.responsable, siguiente),
    exito: () => `El corral ${corral} cambió a ${destino}.`,
  });

  async function enviar(valores: CambioValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar cambio de fase</DialogTitle>
          <DialogDescription>
            Corral {corral}, ciclo {ciclo.folio}: de {ETIQUETA_FASE[actual].toLowerCase()}{" "}
            a {destino}, con fecha de hoy.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Responsable"
            htmlFor="cambio-responsable"
            requerido
            error={errors.responsable?.message}
            ayuda="Quien hizo el cambio de fórmula; se propone el responsable de turno."
          >
            <Input
              id="cambio-responsable"
              autoComplete="off"
              maxLength={LARGO_MAXIMO_DE_RESPONSABLE}
              aria-invalid={errors.responsable ? true : undefined}
              {...form.register("responsable")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Registrar cambio"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
