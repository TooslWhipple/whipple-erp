"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Power, PowerOff } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  DialogoConfirmar,
  SegmentedControl,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { TASA_IVA } from "@/nucleo/dinero";
import { formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { ErrorDeNegocio, type Moneda } from "@/nucleo/tipos";

import { repoProductos } from "../datos/repositorios";
import {
  ETIQUETA_TIPO_PRODUCTO,
  ETIQUETA_UNIDAD,
  TASAS_IVA,
  UNIDADES,
  claveEnUso,
} from "../dominio/reglas";
import type { Producto, TipoProducto, Unidad } from "../dominio/tipos";
import { margenDeProducto } from "./agregados";
import {
  PRODUCTO_VACIO,
  datosDeProducto,
  esquemaProducto,
  formularioDeProducto,
  type ProductoFormulario,
  type ProductoValidado,
} from "./esquemas";

const ETIQUETA_MONEDA: Record<Moneda, string> = {
  MXN: "Pesos (MXN)",
  USD: "Dólares (USD)",
};

const OPCIONES_TIPO = (Object.keys(ETIQUETA_TIPO_PRODUCTO) as TipoProducto[]).map(
  (valor) => ({ valor, etiqueta: ETIQUETA_TIPO_PRODUCTO[valor] }),
);

const ETIQUETA_TASA = Object.fromEntries(
  TASAS_IVA.map((tasa) => [String(tasa), formatPorcentaje(tasa, 0)]),
);

/**
 * Alta y edición de un producto o servicio. Al editar, también lo desactiva o
 * lo reactiva con confirmación. `producto` indefinido es un alta.
 */
export function DialogoProducto({
  abierto,
  onAbiertoChange,
  producto,
  productos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  producto?: Producto;
  /** Catálogo vigente, para validar que la clave no se repita. */
  productos: readonly Producto[];
}) {
  const puedeActivar = usePermiso("catalogos.productos.eliminar");
  const [confirmando, setConfirmando] = useState(false);
  const esquema = useMemo(
    () => esquemaProducto(productos, producto?.id),
    [productos, producto?.id],
  );
  const form = useForm<ProductoFormulario, unknown, ProductoValidado>({
    resolver: zodResolver(esquema),
    defaultValues: producto ? formularioDeProducto(producto) : PRODUCTO_VACIO,
  });
  const { errors } = form.formState;
  const [tipo, moneda, costo, precioVenta] = useWatch({
    control: form.control,
    name: ["tipo", "moneda", "costo", "precioVenta"],
  });

  useEffect(() => {
    if (abierto) {
      form.reset(producto ? formularioDeProducto(producto) : PRODUCTO_VACIO);
    }
  }, [abierto, producto, form]);

  const guardar = useMutacion({
    ejecutar: async (valores: ProductoValidado) => {
      const datos = datosDeProducto(valores);
      // Se revalida contra los datos más recientes, no contra los de la pantalla.
      if (claveEnUso(datos.clave, await repoProductos.listarTodas(), producto?.id)) {
        throw new ErrorDeNegocio("Ya hay un producto con esa clave.");
      }
      return producto
        ? repoProductos.actualizar(producto.id, datos)
        : repoProductos.crear({ ...datos, activo: true });
    },
    exito: producto ? "Producto actualizado." : "Producto creado.",
  });

  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: Producto) =>
      repoProductos.actualizar(objetivo.id, { activo: !objetivo.activo }),
    exito: (salida) => (salida.activo ? "Producto reactivado." : "Producto desactivado."),
  });

  async function enviar(valores: ProductoValidado) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const margen =
    Number.isFinite(costo) && Number.isFinite(precioVenta)
      ? margenDeProducto({ costo, precioVenta })
      : null;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {producto ? "Editar producto o servicio" : "Nuevo producto o servicio"}
          </DialogTitle>
          <DialogDescription>
            Los campos con asterisco son obligatorios.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Clave"
            htmlFor="producto-clave"
            requerido
            error={errors.clave?.message}
          >
            <Input
              id="producto-clave"
              className="font-mono uppercase"
              autoComplete="off"
              aria-invalid={errors.clave ? true : undefined}
              {...form.register("clave")}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Tipo" htmlFor="producto-tipo" requerido>
            <div id="producto-tipo">
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <SegmentedControl<TipoProducto>
                    etiqueta="Tipo"
                    opciones={OPCIONES_TIPO}
                    valor={field.value}
                    onChange={(valor) => {
                      field.onChange(valor);
                      // Un servicio no lleva existencias; se sugiere su unidad
                      // solo si la elegida no tenía sentido para el nuevo tipo.
                      const unidad = form.getValues("unidad");
                      if (valor === "SERVICIO") {
                        form.setValue("inventariable", false);
                        if (unidad === "PZA") form.setValue("unidad", "SERVICIO");
                      } else {
                        form.setValue("inventariable", true);
                        if (unidad === "SERVICIO" || unidad === "HORA") {
                          form.setValue("unidad", "PZA");
                        }
                      }
                    }}
                  />
                )}
              />
            </div>
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="producto-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Input
                id="producto-descripcion"
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Unidad"
            htmlFor="producto-unidad"
            requerido
            error={errors.unidad?.message}
          >
            <Controller
              control={form.control}
              name="unidad"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_UNIDAD}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as Unidad | null) ?? "PZA")
                  }
                >
                  <SelectTrigger id="producto-unidad" className="w-full">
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
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Moneda"
            htmlFor="producto-moneda"
            requerido
            error={errors.moneda?.message}
          >
            <Controller
              control={form.control}
              name="moneda"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_MONEDA}
                  value={field.value}
                  onValueChange={(valor) =>
                    field.onChange((valor as Moneda | null) ?? "MXN")
                  }
                >
                  <SelectTrigger id="producto-moneda" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ETIQUETA_MONEDA) as Moneda[]).map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {ETIQUETA_MONEDA[valor]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Costo"
            htmlFor="producto-costo"
            requerido
            error={errors.costo?.message}
          >
            <Controller
              control={form.control}
              name="costo"
              render={({ field }) => (
                <CampoMoneda
                  id="producto-costo"
                  moneda={moneda}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.costo ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Precio de venta"
            htmlFor="producto-precio"
            requerido
            error={errors.precioVenta?.message}
            ayuda={
              margen === null
                ? "Sin precio no se calcula el margen."
                : `Margen: ${formatPorcentaje(margen)}`
            }
          >
            <Controller
              control={form.control}
              name="precioVenta"
              render={({ field }) => (
                <CampoMoneda
                  id="producto-precio"
                  moneda={moneda}
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.precioVenta ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Tasa de IVA"
            htmlFor="producto-iva"
            requerido
            error={errors.tasaIva?.message}
          >
            <Controller
              control={form.control}
              name="tasaIva"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_TASA}
                  value={String(field.value)}
                  onValueChange={(valor) =>
                    field.onChange(Number(valor ?? String(TASA_IVA)))
                  }
                >
                  <SelectTrigger id="producto-iva" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASAS_IVA.map((tasa) => (
                      <SelectItem key={tasa} value={String(tasa)}>
                        {formatPorcentaje(tasa, 0)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="flex items-end pb-2">
            <Controller
              control={form.control}
              name="inventariable"
              render={({ field }) => (
                <Label className="text-sm font-normal">
                  <Checkbox
                    checked={field.value}
                    disabled={tipo === "SERVICIO"}
                    onCheckedChange={(marcado) => field.onChange(marcado)}
                  />
                  Lleva existencias en inventario
                </Label>
              )}
            />
          </div>
          <CampoFormulario
            etiqueta="Marca"
            htmlFor="producto-marca"
            error={errors.marca?.message}
          >
            <Input
              id="producto-marca"
              aria-invalid={errors.marca ? true : undefined}
              {...form.register("marca")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Modelo"
            htmlFor="producto-modelo"
            error={errors.modelo?.message}
          >
            <Input
              id="producto-modelo"
              aria-invalid={errors.modelo ? true : undefined}
              {...form.register("modelo")}
            />
          </CampoFormulario>

          {producto && puedeActivar ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borde px-4 py-3 sm:col-span-2">
              <p className="text-sm text-texto-secundario">
                {producto.activo
                  ? "Está activo: aparece al cotizar, vender y comprar."
                  : "Está inactivo: no aparece al cotizar, vender ni comprar."}
              </p>
              <Button
                type="button"
                variant={producto.activo ? "destructive" : "outline"}
                onClick={() => setConfirmando(true)}
              >
                {producto.activo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {producto.activo ? "Desactivar" : "Reactivar"}
              </Button>
            </div>
          ) : null}

          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={producto ? "Guardar cambios" : "Crear producto"}
            />
          </div>
        </form>

        {producto ? (
          <DialogoConfirmar
            abierto={confirmando}
            onAbiertoChange={setConfirmando}
            destructivo={producto.activo}
            titulo={
              producto.activo
                ? `¿Desactivar ${producto.clave}?`
                : `¿Reactivar ${producto.clave}?`
            }
            descripcion={
              producto.activo
                ? `«${producto.descripcion}» dejará de aparecer al cotizar, vender y comprar. Su historial se conserva y puedes reactivarlo después.`
                : `«${producto.descripcion}» volverá a aparecer al cotizar, vender y comprar.`
            }
            textoConfirmar={
              producto.activo ? "Desactivar producto" : "Reactivar producto"
            }
            onConfirmar={async () => {
              const resultado = await cambiarEstado.ejecutar(producto);
              if (resultado.ok) {
                setConfirmando(false);
                onAbiertoChange(false);
              }
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
