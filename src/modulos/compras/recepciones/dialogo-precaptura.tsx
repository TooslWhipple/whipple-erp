"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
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
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { precapturarRecepcion } from "../datos/servicios-recepcion";
import { pendientePorRecibir } from "../dominio/compras";
import type { ExpedienteDeRecepcion } from "../dominio/recepciones";
import type { OrdenCompra } from "../dominio/tipos";
import {
  entradaDeRecepcion,
  esquemaRecepcion,
  recepcionPropuesta,
  type RecepcionFormulario,
  type RecepcionValidada,
} from "../ordenes/esquemas";

/**
 * «Registrar recepción»: el almacén anota lo que llegó de una orden abierta,
 * con las mismas reglas del diálogo de la orden. Queda precapturada: el
 * inventario no se mueve hasta capturarla.
 */
export function DialogoPrecaptura({
  abierto,
  onAbiertoChange,
  ordenes,
  proveedores,
  onPrecapturada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Las órdenes abiertas de la sucursal. */
  ordenes: readonly OrdenCompra[];
  proveedores: ReadonlyMap<string, string>;
  onPrecapturada: (expediente: ExpedienteDeRecepcion) => void;
}) {
  const [ordenId, setOrdenId] = useState<string | undefined>(undefined);
  const orden = ordenes.find((o) => o.id === ordenId);
  const opciones = ordenes.map((o) => ({
    valor: o.id,
    etiqueta: o.folio,
    descripcion: proveedores.get(o.proveedorId) ?? o.proveedorId,
  }));

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (abrir) setOrdenId(undefined);
        onAbiertoChange(abrir);
      }}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar recepción</DialogTitle>
          <DialogDescription>
            Queda precapturada: el inventario no se mueve hasta que se captura.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <CampoFormulario
            etiqueta="Orden de compra"
            htmlFor="precaptura-orden"
            requerido
          >
            <SelectorBuscable
              id="precaptura-orden"
              opciones={opciones}
              valor={ordenId}
              onChange={setOrdenId}
              marcador="Buscar orden abierta"
              vacio="No hay órdenes abiertas en esta sucursal."
            />
          </CampoFormulario>
          {orden ? (
            <FormularioPrecaptura
              key={orden.id}
              orden={orden}
              onCancelar={() => onAbiertoChange(false)}
              onPrecapturada={(expediente) => {
                onAbiertoChange(false);
                onPrecapturada(expediente);
              }}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FormularioPrecaptura({
  orden,
  onCancelar,
  onPrecapturada,
}: {
  orden: OrdenCompra;
  onCancelar: () => void;
  onPrecapturada: (expediente: ExpedienteDeRecepcion) => void;
}) {
  const pendientes = useMemo(() => pendientePorRecibir(orden), [orden]);
  const esquema = useMemo(() => esquemaRecepcion(pendientes), [pendientes]);
  const form = useForm<RecepcionFormulario, unknown, RecepcionValidada>({
    resolver: zodResolver(esquema),
    defaultValues: recepcionPropuesta(pendientes),
  });
  const { errors } = form.formState;

  const precapturar = useMutacion({
    ejecutar: (valores: RecepcionValidada) => {
      const entrada = entradaDeRecepcion(orden, valores);
      return precapturarRecepcion(orden.id, entrada.lineas, entrada.notas);
    },
    exito: `Recepción de ${orden.folio} precapturada.`,
  });

  async function enviar(valores: RecepcionValidada) {
    const resultado = await precapturar.ejecutar(valores);
    if (resultado.ok) onPrecapturada(resultado.salida);
  }

  const errorGeneral = errors.cantidades?.message ?? errors.cantidades?.root?.message;

  return (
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
              <label htmlFor={`precaptura-cantidad-${i}`} className="min-w-0 text-sm">
                <span className="block truncate font-medium text-texto">
                  {partida.descripcion}
                </span>
                <span className="text-xs text-texto-secundario tabular-nums">
                  Faltan {formatNumero(pendiente)} {ETIQUETA_UNIDAD[partida.unidad]}
                </span>
                {error ? (
                  <span className="block text-xs text-peligro">{error}</span>
                ) : null}
              </label>
              <Input
                id={`precaptura-cantidad-${i}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={pendiente}
                step="any"
                readOnly={pendiente === 0}
                className="tabular-nums"
                aria-invalid={error ? true : undefined}
                {...form.register(`cantidades.${i}`, { valueAsNumber: true })}
              />
            </div>
          );
        })}
      </div>
      {errorGeneral ? <p className="text-xs text-peligro">{errorGeneral}</p> : null}
      <CampoFormulario
        etiqueta="Notas"
        htmlFor="precaptura-notas"
        error={errors.notas?.message}
      >
        <Textarea id="precaptura-notas" {...form.register("notas")} />
      </CampoFormulario>
      <AccionesFormulario
        onCancelar={onCancelar}
        pendiente={precapturar.pendiente}
        textoGuardar="Precapturar"
      />
    </form>
  );
}
