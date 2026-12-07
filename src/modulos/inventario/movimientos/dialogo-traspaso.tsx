"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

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
import { ETIQUETA_UNIDAD, repoProductos } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero } from "@/nucleo/formato";

import { existenciaDe, existencias } from "../dominio/existencias";
import type { Almacen, MovimientoInventario } from "../dominio/tipos";
import { traspasar } from "../datos/servicios";
import {
  TRASPASO_VACIO,
  datosDeTraspaso,
  esquemaTraspaso,
  type TraspasoFormulario,
  type TraspasoValidado,
} from "./esquemas";

/**
 * Traspaso de un producto entre dos almacenes de la misma sucursal, al costo
 * promedio del origen. El origen solo ofrece productos con existencia.
 */
export function DialogoTraspaso({
  abierto,
  onAbiertoChange,
  almacenes,
  movimientos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  almacenes: readonly Almacen[];
  movimientos: readonly MovimientoInventario[];
}) {
  const productos = useLista(repoProductos);
  const [disponible, setDisponible] = useState<number | undefined>(undefined);
  const esquema = useMemo(() => esquemaTraspaso(disponible), [disponible]);
  const form = useForm<TraspasoFormulario, unknown, TraspasoValidado>({
    resolver: zodResolver(esquema),
    defaultValues: TRASPASO_VACIO,
  });
  const { errors } = form.formState;
  const [origenId, destinoId, productoId] = useWatch({
    control: form.control,
    name: ["almacenOrigenId", "almacenDestinoId", "productoId"],
  });

  const existencia =
    origenId && productoId ? existenciaDe(movimientos, productoId, origenId) : undefined;
  if (existencia?.cantidad !== disponible) {
    setDisponible(existencia?.cantidad);
  }

  useEffect(() => {
    if (abierto) {
      form.reset(TRASPASO_VACIO);
    }
  }, [abierto, form]);

  const origen = almacenes.find((a) => a.id === origenId);
  const producto = productos.datos.find((p) => p.id === productoId);
  const unidad = producto ? ETIQUETA_UNIDAD[producto.unidad] : "";
  const porProducto = new Map(productos.datos.map((p) => [p.id, p]));

  const opcionesOrigen = almacenes.map((a) => ({
    valor: a.id,
    etiqueta: `${a.clave} · ${a.nombre}`,
  }));
  const opcionesDestino = almacenes
    .filter(
      (a) =>
        a.activo && a.id !== origenId && (!origen || a.sucursalId === origen.sucursalId),
    )
    .map((a) => ({ valor: a.id, etiqueta: `${a.clave} · ${a.nombre}` }));
  const opcionesProducto = origenId
    ? existencias(movimientos.filter((m) => m.almacenId === origenId))
        .filter((e) => e.cantidad > 0)
        .flatMap((e) => {
          const elegido = porProducto.get(e.productoId);
          return elegido
            ? [
                {
                  valor: elegido.id,
                  etiqueta: elegido.descripcion,
                  descripcion: `${elegido.clave} · ${formatNumero(e.cantidad)} ${ETIQUETA_UNIDAD[elegido.unidad]}`,
                },
              ]
            : [];
        })
    : [];

  const guardar = useMutacion({
    ejecutar: (valores: TraspasoValidado) => traspasar(datosDeTraspaso(valores)),
    exito: (salida) => `Traspaso ${salida.salida.referencia} registrado.`,
  });

  async function enviar(valores: TraspasoValidado) {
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
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Traspasar entre almacenes</DialogTitle>
          <DialogDescription>
            Solo entre almacenes de la misma sucursal. Sale del origen y entra al destino
            con la fecha de hoy, al costo promedio del origen.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Almacén de origen"
            htmlFor="tra-origen"
            requerido
            error={errors.almacenOrigenId?.message}
          >
            <Controller
              control={form.control}
              name="almacenOrigenId"
              render={({ field }) => (
                <SelectorBuscable
                  id="tra-origen"
                  opciones={opcionesOrigen}
                  valor={field.value || undefined}
                  onChange={(valor) => {
                    field.onChange(valor);
                    form.setValue("productoId", "");
                    if (destinoId === valor) {
                      form.setValue("almacenDestinoId", "");
                    }
                  }}
                  marcador="Elige el origen"
                  aria-invalid={errors.almacenOrigenId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Almacén de destino"
            htmlFor="tra-destino"
            requerido
            error={errors.almacenDestinoId?.message}
          >
            <Controller
              control={form.control}
              name="almacenDestinoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="tra-destino"
                  opciones={opcionesDestino}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige el destino"
                  vacio="No hay otro almacén activo en la sucursal."
                  aria-invalid={errors.almacenDestinoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Producto"
              htmlFor="tra-producto"
              requerido
              error={errors.productoId?.message}
              ayuda={origenId ? undefined : "Elige primero el almacén de origen."}
            >
              <Controller
                control={form.control}
                name="productoId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="tra-producto"
                    opciones={opcionesProducto}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Busca por clave o descripción"
                    vacio="El almacén de origen no tiene existencias."
                    disabled={!origenId}
                    aria-invalid={errors.productoId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta={unidad ? `Cantidad (${unidad})` : "Cantidad"}
            htmlFor="tra-cantidad"
            requerido
            error={errors.cantidad?.message}
            ayuda={
              existencia
                ? `Disponible: ${formatNumero(existencia.cantidad)} ${unidad} a ${formatMoneda(existencia.costoPromedio)}.`
                : undefined
            }
          >
            <Input
              id="tra-cantidad"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="tabular-nums"
              aria-invalid={errors.cantidad ? true : undefined}
              {...form.register("cantidad", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Referencia"
            htmlFor="tra-referencia"
            error={errors.referencia?.message}
            ayuda="Vacía: se asigna un folio."
          >
            <Input
              id="tra-referencia"
              className="font-mono"
              autoComplete="off"
              {...form.register("referencia")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Traspasar"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
