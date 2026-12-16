"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import { AccionesFormulario, CampoMoneda, MoneyAmount } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { costearRecepcion } from "../datos/servicios-recepcion";
import {
  CONCEPTOS_DE_GASTO,
  ETIQUETA_CONCEPTO_GASTO,
  costeoDeRecepcion,
} from "../dominio/costeo";
import type { OrdenCompra, Recepcion } from "../dominio/tipos";
import {
  COSTEO_INICIAL,
  esquemaCosteo,
  gastosDeFormulario,
  type CosteoFormulario,
} from "./esquemas";

/**
 * «Costear»: los gastos de la recepción por concepto y, antes de confirmar,
 * el prorrateo por línea y el costo final (decisión 10). No se deshace y no
 * cambia el inventario ni la cuenta por pagar.
 */
export function DialogoCosteo({
  abierto,
  onAbiertoChange,
  orden,
  recepcion,
  folio,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  orden: OrdenCompra;
  recepcion: Recepcion;
  folio: string;
}) {
  const form = useForm<CosteoFormulario>({
    resolver: zodResolver(esquemaCosteo),
    defaultValues: COSTEO_INICIAL,
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "gastos",
  });
  const gastos = useWatch({ control: form.control, name: "gastos" });

  useEffect(() => {
    if (abierto) form.reset(COSTEO_INICIAL);
  }, [abierto, form]);

  const validos = gastosDeFormulario({ gastos: gastos ?? [] }).filter(
    (g) => Number.isFinite(g.importe) && g.importe > 0,
  );
  const vistaPrevia =
    validos.length > 0 ? costeoDeRecepcion(orden, recepcion, validos) : null;

  const costear = useMutacion({
    ejecutar: (valores: CosteoFormulario) =>
      costearRecepcion(recepcion.id, gastosDeFormulario(valores)),
    exito: `Recepción ${folio} costeada.`,
  });

  async function enviar(valores: CosteoFormulario) {
    const resultado = await costear.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const itemsConcepto = Object.fromEntries(
    CONCEPTOS_DE_GASTO.map((c) => [c, ETIQUETA_CONCEPTO_GASTO[c]]),
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !costear.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Costear la recepción {folio}</DialogTitle>
          <DialogDescription>
            Los gastos (en MXN, sin IVA) se reparten entre las líneas en proporción a su
            costo. El costeo no se puede deshacer y no cambia el inventario ni la cuenta
            por pagar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-2">
            {fields.map((campo, i) => (
              <div
                key={campo.id}
                className="grid items-start gap-2 sm:grid-cols-[160px_minmax(0,1fr)_auto]"
              >
                <Controller
                  control={form.control}
                  name={`gastos.${i}.concepto`}
                  render={({ field }) => (
                    <Select
                      items={itemsConcepto}
                      value={field.value}
                      onValueChange={(valor) => valor && field.onChange(valor)}
                    >
                      <SelectTrigger
                        aria-label={`Concepto del gasto ${i + 1}`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CONCEPTOS_DE_GASTO.map((concepto) => (
                          <SelectItem key={concepto} value={concepto}>
                            {ETIQUETA_CONCEPTO_GASTO[concepto]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <div>
                  <Controller
                    control={form.control}
                    name={`gastos.${i}.importe`}
                    render={({ field }) => (
                      <CampoMoneda
                        id={`costeo-importe-${i}`}
                        valor={field.value}
                        onChange={field.onChange}
                        aria-invalid={errors.gastos?.[i]?.importe ? true : undefined}
                      />
                    )}
                  />
                  {errors.gastos?.[i]?.importe?.message ? (
                    <p className="mt-1 text-xs text-peligro">
                      {errors.gastos[i]?.importe?.message}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar el gasto ${i + 1}`}
                  disabled={fields.length === 1}
                  onClick={() => remove(i)}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            {errors.gastos?.message ? (
              <p className="text-xs text-peligro">{errors.gastos.message}</p>
            ) : null}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ concepto: "OTRO", importe: undefined })}
              >
                <Plus /> Agregar gasto
              </Button>
            </div>
          </div>

          {vistaPrevia ? (
            <div className="rounded-lg border border-borde">
              <table className="w-full text-sm">
                <thead className="text-xs text-texto-secundario">
                  <tr className="border-b border-borde">
                    <th className="px-3 py-2 text-left font-medium">Línea</th>
                    <th className="px-3 py-2 text-right font-medium">Piezas</th>
                    <th className="px-3 py-2 text-right font-medium">Gasto</th>
                    <th className="px-3 py-2 text-right font-medium">Costo final</th>
                  </tr>
                </thead>
                <tbody>
                  {vistaPrevia.lineas.map((linea) => (
                    <tr
                      key={linea.partidaId}
                      className="border-b border-borde last:border-0"
                    >
                      <td className="px-3 py-2">{linea.descripcion}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNumero(linea.cantidad)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MoneyAmount valor={linea.gasto} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MoneyAmount valor={linea.costoFinal} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="flex justify-between border-t border-borde px-3 py-2 text-sm font-medium">
                <span>Total con gastos</span>
                <MoneyAmount valor={vistaPrevia.totalFinal} />
              </p>
            </div>
          ) : null}

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={costear.pendiente}
            textoGuardar="Costear"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
