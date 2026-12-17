"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import type { Almacen } from "@/modulos/inventario";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { pendientePorRecibir } from "../dominio/compras";
import type { OrdenCompra } from "../dominio/tipos";
import { recibirOrden } from "../datos/servicios";
import {
  entradaDeRecepcion,
  esquemaRecepcion,
  recepcionPropuesta,
  type RecepcionFormulario,
  type RecepcionValidada,
} from "./esquemas";

/**
 * Recepción de una orden: propone lo pendiente de cada partida y valida
 * contra ello. Lo inventariable entra al almacén al costo de la orden.
 */
export function DialogoRecepcion({
  abierto,
  onAbiertoChange,
  orden,
  almacen,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  orden: OrdenCompra;
  almacen: Almacen | undefined;
}) {
  const pendientes = useMemo(() => pendientePorRecibir(orden), [orden]);
  const esquema = useMemo(() => esquemaRecepcion(pendientes), [pendientes]);
  const form = useForm<RecepcionFormulario, unknown, RecepcionValidada>({
    resolver: zodResolver(esquema),
    defaultValues: recepcionPropuesta(pendientes),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(recepcionPropuesta(pendientes));
    }
  }, [abierto, pendientes, form]);

  const recibir = useMutacion({
    ejecutar: (valores: RecepcionValidada) =>
      recibirOrden(orden.id, entradaDeRecepcion(orden, valores)),
    exito: (salida) => `Recepción registrada en la orden ${salida.orden.folio}.`,
  });

  async function enviar(valores: RecepcionValidada) {
    const resultado = await recibir.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const errorGeneral = errors.cantidades?.message ?? errors.cantidades?.root?.message;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !recibir.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Recibir la orden {orden.folio}</DialogTitle>
          <DialogDescription>
            {almacen
              ? `Entra con la fecha de hoy al almacén ${almacen.clave} · ${almacen.nombre}. Deja en cero lo que no llegó.`
              : "Entra con la fecha de hoy al almacén de la orden. Deja en cero lo que no llegó."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
            {orden.partidas.map((partida, i) => {
              const pendiente = pendientes[i]?.pendiente ?? 0;
              const error = errors.cantidades?.[i]?.message;
              return (
                <div
                  key={partida.id}
                  className="grid items-center gap-2 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_128px]"
                >
                  <label htmlFor={`rec-cantidad-${i}`} className="min-w-0 text-sm">
                    <span className="block truncate font-medium text-texto">
                      {partida.descripcion}
                    </span>
                    <span className="text-xs text-texto-secundario tabular-nums">
                      Pedido {formatNumero(partida.cantidad)} · recibido{" "}
                      {formatNumero(partida.cantidadRecibida)} · faltan{" "}
                      {formatNumero(pendiente)} {ETIQUETA_UNIDAD[partida.unidad]}
                    </span>
                    {error ? (
                      <span className="block text-xs text-peligro">{error}</span>
                    ) : null}
                  </label>
                  <Input
                    id={`rec-cantidad-${i}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={pendiente}
                    step="any"
                    readOnly={pendiente === 0}
                    className="tabular-nums"
                    aria-invalid={error ? true : undefined}
                    {...form.register(`cantidades.${i}`, {
                      valueAsNumber: true,
                      /* La regla «al menos una partida con cantidad» vive en el arreglo:
                         sin revalidarlo, su aviso seguiría visible tras capturarla. */
                      deps: "cantidades",
                    })}
                  />
                </div>
              );
            })}
          </div>
          {errorGeneral ? <p className="text-xs text-peligro">{errorGeneral}</p> : null}
          <CampoFormulario
            etiqueta="Notas"
            htmlFor="rec-notas"
            error={errors.notas?.message}
          >
            <Textarea id="rec-notas" {...form.register("notas")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={recibir.pendiente}
            textoGuardar="Registrar recepción"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
