"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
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
import { ETIQUETA_UNIDAD, repoProductos, repoProveedores } from "@/modulos/catalogos";
import { repoAlmacenes } from "@/modulos/inventario";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { TASA_IVA, sumar } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { RenglonImporte } from "../comun/piezas";
import { ivaDeSubtotal, totalesDeOrden } from "../dominio/compras";
import type { Requisicion } from "../dominio/tipos";
import { generarOrden } from "../datos/servicios";
import {
  datosDeGenerarOrden,
  esquemaGenerarOrden,
  type GenerarOrdenFormulario,
  type GenerarOrdenValidado,
} from "./esquemas";

/**
 * Genera la orden de compra de una requisición aprobada: proveedor, almacén de
 * entrega y costo unitario de cada partida (propone el costo del catálogo).
 */
export function DialogoGenerarOrden({
  abierto,
  onAbiertoChange,
  requisicion,
  onGenerada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  requisicion: Requisicion;
  onGenerada?: (ordenId: string) => void;
}) {
  const proveedores = useLista(repoProveedores);
  const productos = useLista(repoProductos);
  const almacenes = useLista(repoAlmacenes);
  const fechaHoy = hoy();

  const esquema = useMemo(() => esquemaGenerarOrden(fechaHoy), [fechaHoy]);
  const valoresIniciales = useMemo((): GenerarOrdenFormulario => {
    const porProducto = new Map(productos.datos.map((p) => [p.id, p]));
    const activos = almacenes.datos.filter((a) => a.activo);
    const sugerido =
      activos.find(
        (a) => a.proyectoId !== undefined && a.proyectoId === requisicion.proyectoId,
      ) ??
      activos.find(
        (a) => a.proyectoId === undefined && a.sucursalId === requisicion.sucursalId,
      );
    return {
      proveedorId: "",
      almacenId: sugerido?.id ?? "",
      fechaEntrega:
        requisicion.fechaRequerida >= fechaHoy ? requisicion.fechaRequerida : "",
      notas: "",
      costos: requisicion.partidas.map((partida) => {
        const producto = partida.productoId
          ? porProducto.get(partida.productoId)
          : undefined;
        return producto && producto.moneda === "MXN" ? producto.costo : Number.NaN;
      }),
    };
  }, [productos.datos, almacenes.datos, requisicion, fechaHoy]);

  const form = useForm<GenerarOrdenFormulario, unknown, GenerarOrdenValidado>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciales,
  });
  const { errors } = form.formState;
  const costos = useWatch({ control: form.control, name: "costos" });

  useEffect(() => {
    if (abierto) {
      form.reset(valoresIniciales);
    }
  }, [abierto, valoresIniciales, form]);

  const porProducto = new Map(productos.datos.map((p) => [p.id, p]));
  const opcionesProveedor = proveedores.datos
    .filter((p) => p.activo)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre, descripcion: p.rfc }));
  const opcionesAlmacen = almacenes.datos
    .filter((a) => a.activo && a.sucursalId === requisicion.sucursalId)
    .map((a) => ({ valor: a.id, etiqueta: `${a.clave} · ${a.nombre}` }));

  const valorables = requisicion.partidas.map((partida, i) => {
    const costo = costos?.[i];
    return typeof costo === "number" && Number.isFinite(costo)
      ? { cantidad: partida.cantidad, costoUnitario: costo }
      : { cantidad: 0, costoUnitario: 0 };
  });
  const importes = valorables.map((p) => p.cantidad * p.costoUnitario);
  const { subtotal } = totalesDeOrden({ partidas: valorables, iva: 0 });
  const iva = ivaDeSubtotal(subtotal);

  const guardar = useMutacion({
    ejecutar: (valores: GenerarOrdenValidado) =>
      generarOrden(requisicion.id, datosDeGenerarOrden(valores)),
    exito: (salida) => `Orden ${salida.folio} generada.`,
  });

  async function enviar(valores: GenerarOrdenValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGenerada?.(resultado.salida.id);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Generar orden de {requisicion.folio}</DialogTitle>
          <DialogDescription>
            La orden copia las partidas y el proyecto de la requisición, que queda como
            ordenada. Importes en pesos, sin IVA.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Proveedor"
              htmlFor="gen-proveedor"
              requerido
              error={errors.proveedorId?.message}
            >
              <Controller
                control={form.control}
                name="proveedorId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="gen-proveedor"
                    opciones={opcionesProveedor}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Elige el proveedor"
                    vacio="Ningún proveedor activo coincide."
                    aria-invalid={errors.proveedorId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Almacén de entrega"
            htmlFor="gen-almacen"
            requerido
            error={errors.almacenId?.message}
          >
            <Controller
              control={form.control}
              name="almacenId"
              render={({ field }) => (
                <SelectorBuscable
                  id="gen-almacen"
                  opciones={opcionesAlmacen}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Elige el almacén"
                  vacio="No hay almacenes activos en la sucursal."
                  aria-invalid={errors.almacenId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha de entrega"
            htmlFor="gen-entrega"
            error={errors.fechaEntrega?.message}
          >
            <Input
              id="gen-entrega"
              type="date"
              min={fechaHoy}
              aria-invalid={errors.fechaEntrega ? true : undefined}
              {...form.register("fechaEntrega")}
            />
          </CampoFormulario>

          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-1.5 text-xs font-medium text-texto">
              Costo unitario por partida <span className="text-peligro">*</span>
            </legend>
            {requisicion.partidas.map((partida, i) => {
              const producto = partida.productoId
                ? porProducto.get(partida.productoId)
                : undefined;
              const error = errors.costos?.[i]?.message;
              return (
                <div
                  key={`${partida.descripcion}-${i}`}
                  className="grid items-center gap-2 border-b border-borde pb-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_160px_120px]"
                >
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-texto">
                      {partida.descripcion}
                    </p>
                    <p className="text-xs text-texto-secundario">
                      {formatNumero(partida.cantidad)} {ETIQUETA_UNIDAD[partida.unidad]}
                      {producto ? ` · ${producto.clave}` : " · descripción libre"}
                      {producto && producto.moneda !== "MXN"
                        ? ` · costo del catálogo en ${producto.moneda}: captúralo en pesos`
                        : ""}
                    </p>
                    {error ? <p className="text-xs text-peligro">{error}</p> : null}
                  </div>
                  <Controller
                    control={form.control}
                    name={`costos.${i}`}
                    render={({ field }) => (
                      <CampoMoneda
                        id={`gen-costo-${i}`}
                        valor={Number.isFinite(field.value) ? field.value : undefined}
                        onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                        aria-invalid={error ? true : undefined}
                      />
                    )}
                  />
                  <span className="text-right text-sm tabular-nums">
                    {formatMoneda(importes[i])}
                  </span>
                </div>
              );
            })}
            <div className="ml-auto flex w-full max-w-72 flex-col gap-1 pt-1">
              <RenglonImporte etiqueta="Subtotal">
                {formatMoneda(subtotal)}
              </RenglonImporte>
              <RenglonImporte etiqueta={`IVA ${formatPorcentaje(TASA_IVA, 0)}`}>
                {formatMoneda(iva)}
              </RenglonImporte>
              <RenglonImporte etiqueta="Total" fuerte>
                {formatMoneda(sumar([subtotal, iva]))}
              </RenglonImporte>
            </div>
          </fieldset>

          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="gen-notas"
              error={errors.notas?.message}
            >
              <Textarea id="gen-notas" {...form.register("notas")} />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Generar orden"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
