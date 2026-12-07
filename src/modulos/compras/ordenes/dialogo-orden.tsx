"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SelectorBuscable,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import {
  ETIQUETA_UNIDAD,
  UNIDADES,
  repoProductos,
  repoProveedores,
  type Unidad,
} from "@/modulos/catalogos";
import { repoAlmacenes } from "@/modulos/inventario";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { TASA_IVA, sumar } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { RenglonImporte, SelectOpcional } from "../comun/piezas";
import { ivaDeSubtotal, totalesDeOrden } from "../dominio/compras";
import { crearOrden } from "../datos/servicios";
import {
  PARTIDA_ORDEN_VACIA,
  datosDeOrden,
  esquemaOrden,
  ordenVacia,
  type OrdenFormulario,
  type OrdenValidada,
} from "./esquemas";

const LIBRE = "__libre";

/**
 * Orden de compra directa (sin requisición): proveedor, almacén de entrega,
 * proyecto opcional y partidas con costo. Al crearla abre su detalle.
 */
export function DialogoOrden({
  abierto,
  onAbiertoChange,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const router = useRouter();
  const proveedores = useLista(repoProveedores);
  const productos = useLista(repoProductos);
  const almacenes = useLista(repoAlmacenes);
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");
  const puedeVer = usePermiso("compras.ordenes.ver");
  const { sucursalActivaId } = useSesion();
  const fechaHoy = hoy();

  const esquema = useMemo(() => esquemaOrden(fechaHoy), [fechaHoy]);
  const form = useForm<OrdenFormulario, unknown, OrdenValidada>({
    resolver: zodResolver(esquema),
    defaultValues: ordenVacia(),
  });
  const { errors } = form.formState;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "partidas",
  });
  const partidas = useWatch({ control: form.control, name: "partidas" });

  const almacenesActivos = useMemo(
    () => almacenes.datos.filter((a) => a.activo && a.sucursalId === sucursalActivaId),
    [almacenes.datos, sucursalActivaId],
  );
  useEffect(() => {
    if (abierto) {
      const general = almacenesActivos.find((a) => a.proyectoId === undefined);
      form.reset(ordenVacia(general?.id ?? ""));
    }
  }, [abierto, almacenesActivos, form]);

  const porProducto = useMemo(
    () => new Map(productos.datos.map((p) => [p.id, p])),
    [productos.datos],
  );
  const opcionesProveedor = proveedores.datos
    .filter((p) => p.activo)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre, descripcion: p.rfc }));
  const opcionesAlmacen = almacenesActivos.map((a) => ({
    valor: a.id,
    etiqueta: `${a.clave} · ${a.nombre}`,
  }));
  const opcionesProyecto = proyectos.datos
    .filter((p) => p.estado === "EN_CURSO" || p.estado === "PLANEACION")
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));
  const opcionesProducto = [
    {
      valor: LIBRE,
      etiqueta: "Descripción libre",
      descripcion: "Algo que no está en el catálogo",
    },
    ...productos.datos
      .filter((p) => p.activo)
      .map((p) => ({ valor: p.id, etiqueta: p.descripcion, descripcion: p.clave })),
  ];

  const valorables = (partidas ?? []).map((partida) =>
    Number.isFinite(partida.cantidad) && Number.isFinite(partida.costoUnitario)
      ? { cantidad: partida.cantidad, costoUnitario: partida.costoUnitario }
      : { cantidad: 0, costoUnitario: 0 },
  );
  const importes = valorables.map((p) => p.cantidad * p.costoUnitario);
  const { subtotal } = totalesDeOrden({ partidas: valorables, iva: 0 });
  const iva = ivaDeSubtotal(subtotal);

  const guardar = useMutacion({
    ejecutar: (valores: OrdenValidada) => crearOrden(datosDeOrden(valores)),
    exito: (salida) => `Orden ${salida.folio} emitida.`,
  });

  async function enviar(valores: OrdenValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      if (puedeVer) {
        router.push(`/compras/ordenes/${resultado.salida.id}`);
      }
    }
  }

  const errorPartidas = errors.partidas?.message ?? errors.partidas?.root?.message;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nueva orden de compra</DialogTitle>
          <DialogDescription>
            Orden directa al proveedor, en pesos y sin IVA por partida. Se emite con la
            fecha de hoy en la sucursal activa.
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
              htmlFor="oc-proveedor"
              requerido
              error={errors.proveedorId?.message}
            >
              <Controller
                control={form.control}
                name="proveedorId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="oc-proveedor"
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
            htmlFor="oc-almacen"
            requerido
            error={errors.almacenId?.message}
          >
            <Controller
              control={form.control}
              name="almacenId"
              render={({ field }) => (
                <SelectorBuscable
                  id="oc-almacen"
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
            htmlFor="oc-entrega"
            error={errors.fechaEntrega?.message}
          >
            <Input
              id="oc-entrega"
              type="date"
              min={fechaHoy}
              aria-invalid={errors.fechaEntrega ? true : undefined}
              {...form.register("fechaEntrega")}
            />
          </CampoFormulario>
          {conProyectos ? (
            <div className="sm:col-span-2">
              <CampoFormulario etiqueta="Proyecto" htmlFor="oc-proyecto">
                <Controller
                  control={form.control}
                  name="proyectoId"
                  render={({ field }) => (
                    <SelectOpcional
                      id="oc-proyecto"
                      valor={field.value}
                      onChange={field.onChange}
                      opciones={opcionesProyecto}
                      ninguna="Sin proyecto"
                    />
                  )}
                />
              </CampoFormulario>
            </div>
          ) : null}

          <fieldset className="flex flex-col gap-3 sm:col-span-2">
            <legend className="mb-1.5 text-xs font-medium text-texto">
              Partidas <span className="text-peligro">*</span>
            </legend>
            {fields.map((campo, i) => {
              const productoId = partidas?.[i]?.productoId ?? "";
              const producto = productoId ? porProducto.get(productoId) : undefined;
              const errorPartida = errors.partidas?.[i];
              const mensajes = [
                errorPartida?.descripcion?.message,
                errorPartida?.cantidad?.message,
                errorPartida?.costoUnitario?.message,
              ].filter(Boolean);
              return (
                <div
                  key={campo.id}
                  className="flex flex-col gap-2 rounded-lg border border-borde p-3"
                >
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <Controller
                      control={form.control}
                      name={`partidas.${i}.productoId`}
                      render={({ field }) => (
                        <SelectorBuscable
                          id={`oc-partida-${i}-producto`}
                          opciones={opcionesProducto}
                          valor={field.value || undefined}
                          onChange={(valor) => {
                            const elegido =
                              valor === LIBRE ? undefined : porProducto.get(valor);
                            field.onChange(elegido ? elegido.id : "");
                            if (elegido) {
                              form.setValue(`partidas.${i}.unidad`, elegido.unidad);
                              form.setValue(`partidas.${i}.descripcion`, "");
                              if (elegido.moneda === "MXN") {
                                form.setValue(
                                  `partidas.${i}.costoUnitario`,
                                  elegido.costo,
                                );
                              }
                              form.clearErrors(`partidas.${i}`);
                            }
                          }}
                          marcador="Busca un producto del catálogo"
                        />
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar la partida ${i + 1}`}
                      disabled={fields.length === 1}
                      onClick={() => remove(i)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {producto ? null : (
                    <Input
                      aria-label={`Descripción de la partida ${i + 1}`}
                      placeholder="Describe lo que compras"
                      aria-invalid={errorPartida?.descripcion ? true : undefined}
                      {...form.register(`partidas.${i}.descripcion`)}
                    />
                  )}
                  <div className="grid gap-2 sm:grid-cols-[104px_120px_160px_minmax(0,1fr)] sm:items-center">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      placeholder="Cantidad"
                      aria-label={`Cantidad de la partida ${i + 1}`}
                      className="tabular-nums"
                      aria-invalid={errorPartida?.cantidad ? true : undefined}
                      {...form.register(`partidas.${i}.cantidad`, {
                        valueAsNumber: true,
                      })}
                    />
                    <Controller
                      control={form.control}
                      name={`partidas.${i}.unidad`}
                      render={({ field }) => (
                        <Select
                          items={ETIQUETA_UNIDAD}
                          value={field.value}
                          disabled={producto !== undefined}
                          onValueChange={(valor) =>
                            valor && field.onChange(valor as Unidad)
                          }
                        >
                          <SelectTrigger
                            className="w-full"
                            aria-label={`Unidad de la partida ${i + 1}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {UNIDADES.map((unidad) => (
                              <SelectItem key={unidad} value={unidad}>
                                {ETIQUETA_UNIDAD[unidad]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <Controller
                      control={form.control}
                      name={`partidas.${i}.costoUnitario`}
                      render={({ field }) => (
                        <CampoMoneda
                          id={`oc-partida-${i}-costo`}
                          valor={Number.isFinite(field.value) ? field.value : undefined}
                          onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                          aria-invalid={errorPartida?.costoUnitario ? true : undefined}
                        />
                      )}
                    />
                    <span className="text-right text-sm tabular-nums">
                      {formatMoneda(importes[i] ?? 0)}
                    </span>
                  </div>
                  {producto && producto.moneda !== "MXN" ? (
                    <p className="text-xs text-texto-terciario">
                      El costo del catálogo está en {producto.moneda}: captúralo en pesos.
                    </p>
                  ) : null}
                  {mensajes.map((mensaje) => (
                    <p key={mensaje} className="text-xs text-peligro">
                      {mensaje}
                    </p>
                  ))}
                </div>
              );
            })}
            {errorPartidas ? (
              <p className="text-xs text-peligro">{errorPartidas}</p>
            ) : null}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => append(PARTIDA_ORDEN_VACIA)}
              >
                <Plus aria-hidden />
                Agregar partida
              </Button>
              <div className="flex w-full max-w-72 flex-col gap-1">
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
            </div>
          </fieldset>

          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="oc-notas"
              error={errors.notas?.message}
            >
              <Textarea id="oc-notas" {...form.register("notas")} />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Emitir orden"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
