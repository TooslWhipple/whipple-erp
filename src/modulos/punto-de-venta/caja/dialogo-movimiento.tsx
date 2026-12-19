"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, CampoMoneda } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import { efectivoDisponible, puedeRetirar } from "../dominio/caja";
import type { MovimientoDeCaja, SesionDeCaja } from "../dominio/tipos";
import { registrarCorteParcial, registrarRetiro } from "../datos/servicios-caja";
import {
  esquemaCorteParcial,
  esquemaRetiro,
  type CorteParcialFormulario,
  type RetiroFormulario,
} from "./esquemas";

interface PropsDialogo {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sesion: SesionDeCaja;
  /** Los movimientos de la sesión, para el efectivo disponible. */
  movimientos: readonly MovimientoDeCaja[];
}

/** El tope a la vista y la regla del dominio antes de enviar. */
function errorDeTope(
  sesion: SesionDeCaja,
  movimientos: readonly MovimientoDeCaja[],
  monto: number,
) {
  const validacion = puedeRetirar(sesion, movimientos, monto);
  return validacion.valido ? undefined : validacion.motivo;
}

/** Retiro de efectivo con motivo; el monto no pasa del efectivo disponible. */
export function DialogoRetiro({
  abierto,
  onAbiertoChange,
  sesion,
  movimientos,
}: PropsDialogo) {
  const disponible = efectivoDisponible(sesion, movimientos);
  const form = useForm<RetiroFormulario>({
    resolver: zodResolver(esquemaRetiro),
    defaultValues: { monto: Number.NaN, motivo: "" },
  });
  const { errors } = form.formState;

  const retirar = useMutacion({
    ejecutar: (valores: RetiroFormulario) =>
      registrarRetiro({
        sesionId: sesion.id,
        monto: valores.monto,
        motivo: valores.motivo,
      }),
    exito: (movimiento) => `Retiro de ${formatMoneda(movimiento.monto)} registrado.`,
  });

  async function enviar(valores: RetiroFormulario) {
    const error = errorDeTope(sesion, movimientos, valores.monto);
    if (error) {
      form.setError("monto", { message: error });
      return;
    }
    const resultado = await retirar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar retiro</DialogTitle>
          <DialogDescription>
            Efectivo que sale de la caja durante el turno.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Monto"
            htmlFor="retiro-monto"
            requerido
            error={errors.monto?.message}
            ayuda={`Hasta ${formatMoneda(disponible)} de efectivo disponible.`}
          >
            <Controller
              control={form.control}
              name="monto"
              render={({ field }) => (
                <CampoMoneda
                  id="retiro-monto"
                  valor={Number.isNaN(field.value) ? undefined : field.value}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="retiro-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Input id="retiro-motivo" {...form.register("motivo")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={retirar.pendiente}
            textoGuardar="Registrar retiro"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Corte parcial: se lleva efectivo sin cerrar el turno, hasta lo disponible. */
export function DialogoCorteParcial({
  abierto,
  onAbiertoChange,
  sesion,
  movimientos,
}: PropsDialogo) {
  const disponible = efectivoDisponible(sesion, movimientos);
  const form = useForm<CorteParcialFormulario>({
    resolver: zodResolver(esquemaCorteParcial),
    defaultValues: { monto: Number.NaN },
  });
  const { errors } = form.formState;

  const cortar = useMutacion({
    ejecutar: (valores: CorteParcialFormulario) =>
      registrarCorteParcial({ sesionId: sesion.id, monto: valores.monto }),
    exito: (movimiento) =>
      `Corte parcial de ${formatMoneda(movimiento.monto)} registrado.`,
  });

  async function enviar(valores: CorteParcialFormulario) {
    const error = errorDeTope(sesion, movimientos, valores.monto);
    if (error) {
      form.setError("monto", { message: error });
      return;
    }
    const resultado = await cortar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corte parcial</DialogTitle>
          <DialogDescription>
            Se lleva efectivo de la caja sin cerrar el turno.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Monto"
            htmlFor="corte-parcial-monto"
            requerido
            error={errors.monto?.message}
            ayuda={`Tope: ${formatMoneda(disponible)} de efectivo disponible.`}
          >
            <Controller
              control={form.control}
              name="monto"
              render={({ field }) => (
                <CampoMoneda
                  id="corte-parcial-monto"
                  valor={Number.isNaN(field.value) ? undefined : field.value}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={cortar.pendiente}
            textoGuardar="Registrar corte parcial"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
