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
import { formatKilos } from "@/nucleo/formato";

import { registrarConsumoDeHoy } from "../datos/servicios";
import type { CicloDeEngorda } from "../dominio/tipos";

/** Un consumo vacío se captura como `NaN` (`valueAsNumber`) y se rechaza con su mensaje. */
const esquemaConsumo = z.object({
  kgPorCabeza: z
    .number({ error: "Escribe el consumo por cabeza." })
    .refine((kg) => Number.isFinite(kg) && kg > 0, {
      message: "El consumo por cabeza debe ser mayor a cero.",
    }),
});

type ConsumoFormulario = z.input<typeof esquemaConsumo>;
type ConsumoValidado = z.output<typeof esquemaConsumo>;

/**
 * Registro del consumo de hoy de un ciclo (paso 9 del sub-plan 19): uno por
 * día. Propone como referencia lo normal de la fase. Quien lo usa lo monta al
 * abrirlo.
 */
export function DialogoConsumo({
  ciclo,
  corral,
  normal,
  onCerrar,
}: {
  ciclo: CicloDeEngorda;
  corral: string;
  /** Consumo normal de hoy, en kg por cabeza. */
  normal: number;
  onCerrar: () => void;
}) {
  const form = useForm<ConsumoFormulario, unknown, ConsumoValidado>({
    resolver: zodResolver(esquemaConsumo),
    defaultValues: { kgPorCabeza: Number.NaN },
  });
  const { errors } = form.formState;

  const guardar = useMutacion({
    ejecutar: (valores: ConsumoValidado) =>
      registrarConsumoDeHoy(ciclo.id, valores.kgPorCabeza),
    exito: (consumo) =>
      `Se registró el consumo de hoy del corral ${corral}: ${formatKilos(consumo.kgPorCabeza)} por cabeza.`,
  });

  async function enviar(valores: ConsumoValidado) {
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
          <DialogTitle>Registrar consumo de hoy</DialogTitle>
          <DialogDescription>
            Corral {corral}, ciclo {ciclo.folio}. Lo normal hoy es {formatKilos(normal)}{" "}
            por cabeza.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Consumo (kg por cabeza)"
            htmlFor="consumo-kg"
            requerido
            error={errors.kgPorCabeza?.message}
          >
            <Input
              id="consumo-kg"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.1}
              className="tabular-nums"
              aria-invalid={errors.kgPorCabeza ? true : undefined}
              {...form.register("kgPorCabeza", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={guardar.pendiente}
            textoGuardar="Registrar consumo"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
