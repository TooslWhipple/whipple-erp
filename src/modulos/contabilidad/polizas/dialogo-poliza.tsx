"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { CampoFormulario, SegmentedControl } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { guardarPoliza } from "../datos/servicios";
import { ETIQUETA_TIPO_POLIZA, TIPOS_POLIZA, erroresDePoliza } from "../dominio/polizas";
import type { CuentaContable, Poliza, TipoPoliza } from "../dominio/tipos";
import { EditorMovimientos } from "./editor-movimientos";
import {
  esquemaPoliza,
  formularioDePoliza,
  movimientosCapturados,
  polizaVacia,
  type PolizaFormulario,
  type PolizaValidada,
} from "./esquemas";

const OPCIONES_TIPO = TIPOS_POLIZA.map((valor) => ({
  valor,
  etiqueta: ETIQUETA_TIPO_POLIZA[valor],
}));

/**
 * Captura de una póliza manual. Se guarda como borrador aunque no cuadre;
 * "Guardar y aplicar" queda deshabilitado mientras no cuadre y dice por qué.
 * `poliza` es el borrador que se edita; sin ella es una póliza nueva.
 */
export function DialogoPoliza({
  abierto,
  onAbiertoChange,
  poliza,
  cuentas,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  poliza?: Poliza;
  cuentas: readonly CuentaContable[];
}) {
  const puedeAplicar = usePermiso("contabilidad.polizas.aplicar");
  const esquema = useMemo(() => esquemaPoliza(cuentas), [cuentas]);
  const form = useForm<PolizaFormulario, unknown, PolizaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: poliza ? formularioDePoliza(poliza) : polizaVacia(hoy()),
  });
  const { errors } = form.formState;
  const renglones = useWatch({ control: form.control, name: "movimientos" });

  useEffect(() => {
    if (abierto) {
      form.reset(poliza ? formularioDePoliza(poliza) : polizaVacia(hoy()));
    }
  }, [abierto, poliza, form]);

  const motivoSinAplicar =
    erroresDePoliza(
      { movimientos: movimientosCapturados(renglones ?? []) },
      cuentas,
    )[0] ?? null;

  const guardar = useMutacion({
    ejecutar: ({ valores, aplicar }: { valores: PolizaValidada; aplicar: boolean }) =>
      guardarPoliza({ ...valores, id: poliza?.id }, { aplicar }),
    exito: (salida) =>
      salida.estado === "APLICADA"
        ? `Póliza ${salida.folio} aplicada.`
        : `Borrador ${salida.folio} guardado.`,
  });

  function enviar(aplicar: boolean) {
    return form.handleSubmit(async (valores) => {
      const resultado = await guardar.ejecutar({ valores, aplicar });
      if (resultado.ok) {
        onAbiertoChange(false);
      }
    });
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {poliza ? `Editar borrador ${poliza.folio}` : "Nueva póliza"}
          </DialogTitle>
          <DialogDescription>
            Partida doble: la suma de cargos debe ser igual a la de abonos para aplicarla.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar(false)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[auto_11rem]">
            <CampoFormulario etiqueta="Tipo" htmlFor="poliza-tipo" requerido>
              <div id="poliza-tipo">
                <Controller
                  control={form.control}
                  name="tipo"
                  render={({ field }) => (
                    <SegmentedControl<TipoPoliza>
                      etiqueta="Tipo de póliza"
                      opciones={OPCIONES_TIPO}
                      valor={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              </div>
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="poliza-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="poliza-fecha"
                type="date"
                aria-invalid={errors.fecha ? true : undefined}
                {...form.register("fecha")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Concepto"
            htmlFor="poliza-concepto"
            requerido
            error={errors.concepto?.message}
          >
            <Input
              id="poliza-concepto"
              aria-invalid={errors.concepto ? true : undefined}
              {...form.register("concepto")}
            />
          </CampoFormulario>

          <EditorMovimientos
            control={form.control}
            setValue={form.setValue}
            cuentas={cuentas}
            error={errors.movimientos?.message}
          />

          <DialogFooter className="sm:items-center">
            {puedeAplicar && motivoSinAplicar ? (
              <p className="text-xs text-texto-secundario sm:mr-auto">
                Para aplicarla: {motivoSinAplicar.toLowerCase()}
              </p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={guardar.pendiente}
              onClick={() => onAbiertoChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant={puedeAplicar ? "outline" : "default"}
              disabled={guardar.pendiente}
            >
              {guardar.pendiente ? "Guardando…" : "Guardar borrador"}
            </Button>
            {puedeAplicar ? (
              <Button
                type="button"
                disabled={guardar.pendiente || motivoSinAplicar !== null}
                onClick={enviar(true)}
              >
                Guardar y aplicar
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
