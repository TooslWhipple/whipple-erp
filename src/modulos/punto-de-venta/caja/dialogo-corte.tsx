"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { DENOMINACIONES_MXN, corteFinal } from "../dominio/caja";
import type { CorteFinal, MovimientoDeCaja, SesionDeCaja } from "../dominio/tipos";
import { cerrarCaja } from "../datos/servicios-caja";
import {
  conteoDeFormulario,
  conteoVacio,
  esquemaConteo,
  type ConteoFormulario,
} from "./esquemas";

/** Verde en cero, rojo si faltó y ámbar si sobró. */
export function claseDeDiferencia(diferencia: number): string {
  if (diferencia === 0) return "text-exito";
  return diferencia < 0 ? "text-peligro" : "text-atencion";
}

function Resumen({
  corte,
}: {
  corte: Pick<CorteFinal, "esperado" | "contado" | "diferencia">;
}) {
  return (
    <dl className="grid grid-cols-3 gap-3 rounded-lg border border-borde bg-superficie-hundida p-3 text-sm">
      <div>
        <dt className="text-texto-secundario">Esperado</dt>
        <dd>
          <MoneyAmount valor={corte.esperado} className="font-medium" />
        </dd>
      </div>
      <div>
        <dt className="text-texto-secundario">Contado</dt>
        <dd>
          <MoneyAmount valor={corte.contado} className="font-medium" />
        </dd>
      </div>
      <div>
        <dt className="text-texto-secundario">Diferencia</dt>
        <dd
          className={cn(
            "font-semibold tabular-nums",
            claseDeDiferencia(corte.diferencia),
          )}
        >
          {formatMoneda(corte.diferencia)}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Corte final: conteo por denominación y dólares, con lo contado, lo esperado
 * y la diferencia en vivo. Al cerrar muestra el resumen y el turno queda
 * cerrado. Se monta al abrirlo, así cada corte empieza en ceros.
 */
export function DialogoCorte({
  abierto,
  onAbiertoChange,
  sesion,
  movimientos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sesion: SesionDeCaja;
  movimientos: readonly MovimientoDeCaja[];
}) {
  const [cerrada, setCerrada] = useState<CorteFinal | undefined>(undefined);
  const form = useForm<ConteoFormulario>({
    resolver: zodResolver(esquemaConteo),
    defaultValues: conteoVacio(),
  });
  const { errors } = form.formState;
  const [piezas, dolares] = useWatch({
    control: form.control,
    name: ["piezas", "dolares"],
  });
  const enVivo = corteFinal(
    sesion,
    movimientos,
    conteoDeFormulario({
      piezas: piezas.map((cantidad) => (Number.isFinite(cantidad) ? cantidad : 0)),
      dolares: Number.isFinite(dolares) ? dolares : 0,
      notas: "",
    }),
  );

  const cerrar = useMutacion({
    ejecutar: (valores: ConteoFormulario) =>
      cerrarCaja({
        sesionId: sesion.id,
        conteo: conteoDeFormulario(valores),
        notas: valores.notas,
      }),
    exito: "Corte final registrado: el turno quedó cerrado.",
  });

  async function enviar(valores: ConteoFormulario) {
    const resultado = await cerrar.ejecutar(valores);
    if (resultado.ok) setCerrada(resultado.salida.corte);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>{cerrada ? "Resumen del corte" : "Corte final"}</DialogTitle>
          <DialogDescription>
            {cerrada
              ? "El turno quedó cerrado y ya no admite movimientos."
              : `Cuenta el efectivo por denominación. Los dólares se convierten a ${formatMoneda(sesion.tipoCambio)} por dólar.`}
          </DialogDescription>
        </DialogHeader>
        {cerrada ? (
          <div className="grid gap-4">
            <Resumen corte={cerrada} />
            <div className="flex justify-end">
              <Button onClick={() => onAbiertoChange(false)}>Listo</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
            <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <legend className="sr-only">Piezas por denominación</legend>
              {DENOMINACIONES_MXN.map((denominacion, indice) => (
                <CampoFormulario
                  key={denominacion.clave}
                  etiqueta={denominacion.etiqueta}
                  htmlFor={`corte-${indice}`}
                  error={errors.piezas?.[indice]?.message}
                >
                  <Input
                    id={`corte-${indice}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    aria-invalid={errors.piezas?.[indice] ? true : undefined}
                    {...form.register(`piezas.${indice}`, { valueAsNumber: true })}
                  />
                </CampoFormulario>
              ))}
              <CampoFormulario
                etiqueta="Dólares"
                htmlFor="corte-dolares"
                error={errors.dolares?.message}
              >
                <Input
                  id="corte-dolares"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  aria-invalid={errors.dolares ? true : undefined}
                  {...form.register("dolares", { valueAsNumber: true })}
                />
              </CampoFormulario>
            </fieldset>
            <Resumen corte={enVivo} />
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="corte-notas"
              error={errors.notas?.message}
            >
              <Textarea id="corte-notas" rows={2} {...form.register("notas")} />
            </CampoFormulario>
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={cerrar.pendiente}
              textoGuardar="Cerrar caja"
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
