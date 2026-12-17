"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ETIQUETA_METODO_PAGO,
  METODOS_PAGO,
  type CuentaPorCobrar,
} from "@/modulos/finanzas";
import { sumar } from "@/nucleo/dinero";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatCantidad } from "@/nucleo/formato";

import { cobrarRenta } from "../datos/servicios-rentas";
import { cuentasQueSeCobranCon, esRecargo } from "../dominio/rentas";

const esquemaCobro = z.object({
  fecha: z.string().min(1, "Elige la fecha del cobro."),
  metodo: z.enum(METODOS_PAGO),
  referencia: z.string().trim().max(80, "Usa hasta 80 caracteres."),
});

type CobroFormulario = z.infer<typeof esquemaCobro>;

const ITEMS_METODO: Record<string, string> = { ...ETIQUETA_METODO_PAGO };

function cobroVacio(): CobroFormulario {
  return { fecha: hoy(), metodo: "TRANSFERENCIA", referencia: "" };
}

/**
 * «Cobrar»: registra el pago de la renta y, con el mismo método, fecha y
 * referencia, el de cada recargo suyo con saldo (decisión 9). Muestra antes de
 * cobrar cuánto suma todo.
 */
export function DialogoCobro({
  cuenta,
  cuentas,
  locatario,
  onCerrar,
}: {
  /** La renta o el recargo que se cobra; sin ella, el diálogo está cerrado. */
  cuenta: CuentaPorCobrar | undefined;
  /** Las rentas de la sucursal, para encontrar los recargos que se cobran con ella. */
  cuentas: readonly CuentaPorCobrar[];
  locatario: string;
  onCerrar: () => void;
}) {
  const form = useForm<CobroFormulario>({
    resolver: zodResolver(esquemaCobro),
    defaultValues: cobroVacio(),
  });
  const { errors } = form.formState;
  const abierto = cuenta !== undefined;

  useEffect(() => {
    if (abierto) form.reset(cobroVacio());
  }, [abierto, form]);

  const cobrar = useMutacion({
    ejecutar: ({ cuentaId, valores }: { cuentaId: string; valores: CobroFormulario }) =>
      cobrarRenta(cuentaId, {
        fecha: valores.fecha,
        metodo: valores.metodo,
        ...(valores.referencia ? { referencia: valores.referencia } : {}),
      }),
    exito: (pagos) =>
      `${formatCantidad(pagos.length, "cuenta cobrada", "cuentas cobradas")}.`,
  });

  const seCobran = cuenta ? cuentasQueSeCobranCon(cuenta, cuentas) : [];
  const recargos = seCobran.filter(esRecargo).length;

  async function enviar(valores: CobroFormulario) {
    if (!cuenta) return;
    const resultado = await cobrar.ejecutar({ cuentaId: cuenta.id, valores });
    if (resultado.ok) onCerrar();
  }

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => (abrir ? undefined : onCerrar())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cobrar {cuenta?.folio}</DialogTitle>
          <DialogDescription>
            {locatario}.{" "}
            {recargos > 0
              ? `Se cobra junto con ${formatCantidad(recargos, "recargo", "recargos")} con saldo.`
              : "Sin recargos pendientes."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-texto-secundario">Total a cobrar</span>
            <MoneyAmount
              valor={sumar(seCobran.map((porCobrar) => porCobrar.saldo))}
              className="text-base font-semibold"
            />
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="cobro-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="cobro-fecha"
                type="date"
                max={hoy()}
                aria-invalid={errors.fecha ? true : undefined}
                {...form.register("fecha")}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Método" htmlFor="cobro-metodo" requerido>
              <Controller
                control={form.control}
                name="metodo"
                render={({ field }) => (
                  <Select
                    items={ITEMS_METODO}
                    value={field.value}
                    onValueChange={(valor) => {
                      const metodo = METODOS_PAGO.find((m) => m === valor);
                      if (metodo) field.onChange(metodo);
                    }}
                  >
                    <SelectTrigger id="cobro-metodo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METODOS_PAGO.map((metodo) => (
                        <SelectItem key={metodo} value={metodo}>
                          {ETIQUETA_METODO_PAGO[metodo]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Referencia"
            htmlFor="cobro-referencia"
            error={errors.referencia?.message}
            ayuda="Opcional: número de transferencia, cheque o recibo."
          >
            <Input
              id="cobro-referencia"
              autoComplete="off"
              aria-invalid={errors.referencia ? true : undefined}
              {...form.register("referencia")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={onCerrar}
            pendiente={cobrar.pendiente}
            textoGuardar="Cobrar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
