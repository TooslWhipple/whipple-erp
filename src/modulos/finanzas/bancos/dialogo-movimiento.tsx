"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SegmentedControl,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";

import { nombreDeBanco } from "../comun/dialogo-pago";
import type { CuentaBancaria, TipoMovimiento } from "../dominio/tipos";
import { registrarMovimientoManual } from "../datos/servicios";
import {
  entradaDeMovimiento,
  esquemaMovimiento,
  movimientoVacio,
  type MovimientoFormulario,
} from "./esquemas";

/**
 * Movimiento manual de ingreso o egreso (comisiones, intereses, traspasos).
 * Los movimientos no se borran: uno equivocado se corrige con su inverso, que
 * llega aquí con `inicial`.
 */
export function DialogoMovimiento({
  abierto,
  onAbiertoChange,
  cuenta,
  inicial,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta: CuentaBancaria;
  inicial?: MovimientoFormulario;
}) {
  const fechaHoy = hoy();
  const esquema = useMemo(
    () =>
      esquemaMovimiento({ hoy: fechaHoy, fechaSaldoInicial: cuenta.fechaSaldoInicial }),
    [fechaHoy, cuenta.fechaSaldoInicial],
  );
  const form = useForm<MovimientoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: inicial ?? movimientoVacio(fechaHoy),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(inicial ?? movimientoVacio(fechaHoy));
    }
  }, [abierto, inicial, fechaHoy, form]);

  const guardar = useMutacion({
    ejecutar: (valores: MovimientoFormulario) =>
      registrarMovimientoManual(entradaDeMovimiento(cuenta.id, valores)),
    exito: "Movimiento registrado.",
  });

  async function enviar(valores: MovimientoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {inicial ? "Registrar movimiento inverso" : "Registrar movimiento"}
          </DialogTitle>
          <DialogDescription>{nombreDeBanco(cuenta)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <Controller
            control={form.control}
            name="tipo"
            render={({ field }) => (
              <SegmentedControl<TipoMovimiento>
                etiqueta="Tipo de movimiento"
                valor={field.value}
                onChange={field.onChange}
                opciones={[
                  { valor: "EGRESO", etiqueta: "Egreso" },
                  { valor: "INGRESO", etiqueta: "Ingreso" },
                ]}
              />
            )}
          />
          <CampoFormulario
            etiqueta="Concepto"
            htmlFor="movimiento-concepto"
            requerido
            error={errors.concepto?.message}
          >
            <Input
              id="movimiento-concepto"
              aria-invalid={errors.concepto ? true : undefined}
              {...form.register("concepto")}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Monto"
              htmlFor="movimiento-monto"
              requerido
              error={errors.monto?.message}
            >
              <Controller
                control={form.control}
                name="monto"
                render={({ field, fieldState }) => (
                  <CampoMoneda
                    id="movimiento-monto"
                    moneda={cuenta.moneda}
                    valor={Number.isFinite(field.value) ? field.value : undefined}
                    onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    aria-invalid={fieldState.error ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="movimiento-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="movimiento-fecha"
                type="date"
                max={fechaHoy}
                aria-invalid={errors.fecha ? true : undefined}
                {...form.register("fecha")}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Registrar movimiento"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
