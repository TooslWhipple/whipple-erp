"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  MotivoDeshabilitado,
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
import { repoProveedores } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTADO_ORDEN,
  estadoDeOrden,
  pedidoAbierto,
  repoOrdenesCompra,
} from "@/modulos/compras";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";

import { crearEmbarque, editarEmbarque } from "../datos/servicios";
import {
  ETIQUETA_TIPO_CONTENEDOR,
  NAVIERAS,
  PUERTOS_DE_DESTINO,
  PUERTOS_DE_ORIGEN,
  TIPOS_DE_CONTENEDOR,
} from "../dominio/catalogos";
import type { Embarque } from "../dominio/tipos";
import {
  CONTENEDOR_VACIO,
  SIN_ORDEN,
  entradaDeFormulario,
  esquemaEmbarque,
  formularioDeEmbarque,
  type EmbarqueFormulario,
} from "./esquemas";

const ID_MOTIVO_ORDEN = "embarque-orden-motivo";

const ITEMS_NAVIERA = Object.fromEntries(NAVIERAS.map((n) => [n.nombre, n.nombre]));
const ITEMS_ORIGEN = Object.fromEntries(PUERTOS_DE_ORIGEN.map((p) => [p, p]));
const ITEMS_DESTINO = Object.fromEntries(PUERTOS_DE_DESTINO.map((p) => [p, p]));
const ITEMS_TIPO = Object.fromEntries(
  TIPOS_DE_CONTENEDOR.map((t) => [t, ETIQUETA_TIPO_CONTENEDOR[t]]),
);

/** Lista desplegable de un campo del formulario con valores fijos. */
function SelectorDeLista({
  id,
  items,
  valores,
  valor,
  onChange,
  marcador,
  invalido,
}: {
  id: string;
  items: Record<string, string>;
  valores: readonly string[];
  valor: string;
  onChange: (valor: string) => void;
  marcador: string;
  invalido: boolean;
}) {
  return (
    <Select items={items} value={valor || null} onValueChange={(v) => onChange(v ?? "")}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalido || undefined}>
        <SelectValue placeholder={marcador} />
      </SelectTrigger>
      <SelectContent>
        {valores.map((v) => (
          <SelectItem key={v} value={v}>
            {items[v]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Alta y edición de un embarque (decisiones 4 y 5). El selector de orden
 * solo aparece con Compras prendida y ofrece las órdenes abiertas de la
 * sucursal; al ligar una, propone su proveedor.
 */
export function DialogoEmbarque({
  abierto,
  onAbiertoChange,
  embarque,
  onGuardado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Con embarque, edita; sin él, da de alta. */
  embarque?: Embarque;
  onGuardado?: (embarque: Embarque) => void;
}) {
  const conCompras = useSolucionActiva("compras");
  const ordenes = useLista(repoOrdenesCompra);
  const proveedores = useLista(repoProveedores);

  const form = useForm<EmbarqueFormulario>({
    resolver: zodResolver(esquemaEmbarque),
    defaultValues: formularioDeEmbarque(embarque, hoy()),
  });
  const { errors } = form.formState;
  const contenedores = useFieldArray({ control: form.control, name: "contenedores" });

  useEffect(() => {
    if (abierto) form.reset(formularioDeEmbarque(embarque, hoy()));
  }, [abierto, embarque, form]);

  const mutacion = useMutacion({
    ejecutar: (valores: EmbarqueFormulario) => {
      const entrada = entradaDeFormulario(valores);
      return embarque ? editarEmbarque(embarque.id, entrada) : crearEmbarque(entrada);
    },
    exito: (guardado) =>
      embarque
        ? `Se guardó el embarque ${guardado.referencia}.`
        : `Se registró el embarque ${guardado.referencia} en fabricación.`,
  });

  async function enviar(valores: EmbarqueFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onGuardado?.(resultado.salida);
    }
  }

  const errorDeOrdenes = ordenes.error ?? proveedores.error;
  const ordenesListas = !ordenes.cargando && !proveedores.cargando && !errorDeOrdenes;
  const nombreDeProveedor = new Map(proveedores.datos.map((p) => [p.id, p.nombre]));
  const opcionesDeOrden = ordenesListas
    ? [
        { valor: SIN_ORDEN, etiqueta: "Sin orden de compra" },
        ...ordenes.datos
          .filter((o) => pedidoAbierto(o) || o.id === embarque?.ordenCompraId)
          .map((o) => ({
            valor: o.id,
            etiqueta: pedidoAbierto(o)
              ? o.folio
              : `${o.folio} (${ETIQUETA_ESTADO_ORDEN[estadoDeOrden(o)].toLowerCase()})`,
            descripcion: nombreDeProveedor.get(o.proveedorId),
          })),
      ]
    : [];
  const motivoOrden = errorDeOrdenes
    ? "No se pudieron cargar las órdenes de compra."
    : ordenesListas
      ? undefined
      : "Cargando las órdenes de compra…";
  const errorDeContenedores =
    errors.contenedores?.message ?? errors.contenedores?.root?.message;

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {embarque ? `Editar el embarque ${embarque.referencia}` : "Nuevo embarque"}
          </DialogTitle>
          <DialogDescription>
            Del proveedor al almacén: naviera, ruta, fechas y contenedores. El embarque
            nace en fabricación.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          {conCompras ? (
            <CampoFormulario
              etiqueta="Orden de compra"
              htmlFor="embarque-orden"
              ayuda={
                motivoOrden ? (
                  <MotivoDeshabilitado id={ID_MOTIVO_ORDEN} motivo={motivoOrden} />
                ) : (
                  "Opcional: las órdenes abiertas de la sucursal. Al ligarla se propone su proveedor."
                )
              }
            >
              <Controller
                control={form.control}
                name="ordenCompraId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="embarque-orden"
                    opciones={opcionesDeOrden}
                    valor={field.value}
                    marcador="Sin orden de compra"
                    disabled={motivoOrden !== undefined}
                    onChange={(valor) => {
                      field.onChange(valor);
                      const orden = ordenes.datos.find((o) => o.id === valor);
                      const proveedor = orden && nombreDeProveedor.get(orden.proveedorId);
                      if (proveedor) form.setValue("proveedor", proveedor);
                    }}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Proveedor"
              htmlFor="embarque-proveedor"
              requerido
              error={errors.proveedor?.message}
            >
              <Input
                id="embarque-proveedor"
                autoComplete="off"
                aria-invalid={errors.proveedor ? true : undefined}
                {...form.register("proveedor")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Mercancía"
              htmlFor="embarque-mercancia"
              requerido
              error={errors.mercancia?.message}
            >
              <Input
                id="embarque-mercancia"
                autoComplete="off"
                aria-invalid={errors.mercancia ? true : undefined}
                {...form.register("mercancia")}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoFormulario
              etiqueta="Naviera"
              htmlFor="embarque-naviera"
              requerido
              error={errors.naviera?.message}
            >
              <Controller
                control={form.control}
                name="naviera"
                render={({ field }) => (
                  <SelectorDeLista
                    id="embarque-naviera"
                    items={ITEMS_NAVIERA}
                    valores={NAVIERAS.map((n) => n.nombre)}
                    valor={field.value}
                    onChange={field.onChange}
                    marcador="Elige la naviera"
                    invalido={errors.naviera !== undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Puerto de origen"
              htmlFor="embarque-origen"
              requerido
              error={errors.puertoOrigen?.message}
            >
              <Controller
                control={form.control}
                name="puertoOrigen"
                render={({ field }) => (
                  <SelectorDeLista
                    id="embarque-origen"
                    items={ITEMS_ORIGEN}
                    valores={PUERTOS_DE_ORIGEN}
                    valor={field.value}
                    onChange={field.onChange}
                    marcador="Elige el puerto"
                    invalido={errors.puertoOrigen !== undefined}
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Puerto de destino"
              htmlFor="embarque-destino"
              requerido
              error={errors.puertoDestino?.message}
            >
              <Controller
                control={form.control}
                name="puertoDestino"
                render={({ field }) => (
                  <SelectorDeLista
                    id="embarque-destino"
                    items={ITEMS_DESTINO}
                    valores={PUERTOS_DE_DESTINO}
                    valor={field.value}
                    onChange={field.onChange}
                    marcador="Elige el puerto"
                    invalido={errors.puertoDestino !== undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Booking"
              htmlFor="embarque-booking"
              requerido
              error={errors.booking?.message}
            >
              <Input
                id="embarque-booking"
                autoComplete="off"
                aria-invalid={errors.booking ? true : undefined}
                {...form.register("booking")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="BL (conocimiento de embarque)"
              htmlFor="embarque-bl"
              requerido
              error={errors.bl?.message}
            >
              <Input
                id="embarque-bl"
                autoComplete="off"
                aria-invalid={errors.bl ? true : undefined}
                {...form.register("bl")}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="ETD (zarpe)"
              htmlFor="embarque-etd"
              requerido
              error={errors.etd?.message}
            >
              <Input
                id="embarque-etd"
                type="date"
                aria-invalid={errors.etd ? true : undefined}
                {...form.register("etd", { deps: ["eta"] })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="ETA (llegada a puerto)"
              htmlFor="embarque-eta"
              requerido
              error={errors.eta?.message}
            >
              <Input
                id="embarque-eta"
                type="date"
                aria-invalid={errors.eta ? true : undefined}
                {...form.register("eta")}
              />
            </CampoFormulario>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium text-texto">
              Contenedores
            </legend>
            {contenedores.fields.map((campo, i) => (
              <div
                key={campo.id}
                className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-start gap-2"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Input
                    aria-label={`Número del contenedor ${i + 1}`}
                    autoComplete="off"
                    placeholder="Ej. MAEU1234567"
                    aria-invalid={errors.contenedores?.[i]?.numero ? true : undefined}
                    {...form.register(`contenedores.${i}.numero`, {
                      deps: "contenedores",
                    })}
                  />
                  {errors.contenedores?.[i]?.numero?.message ? (
                    <p role="alert" className="text-xs text-peligro">
                      {errors.contenedores[i]?.numero?.message}
                    </p>
                  ) : null}
                </div>
                <Controller
                  control={form.control}
                  name={`contenedores.${i}.tipo`}
                  render={({ field }) => (
                    <Select
                      items={ITEMS_TIPO}
                      value={field.value}
                      onValueChange={(valor) =>
                        field.onChange(
                          TIPOS_DE_CONTENEDOR.find((t) => t === valor) ?? field.value,
                        )
                      }
                    >
                      <SelectTrigger
                        className="w-full"
                        aria-label={`Tipo del contenedor ${i + 1}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_DE_CONTENEDOR.map((t) => (
                          <SelectItem key={t} value={t}>
                            {ETIQUETA_TIPO_CONTENEDOR[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar el contenedor ${i + 1}`}
                  onClick={() => contenedores.remove(i)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            {errorDeContenedores ? (
              <p role="alert" className="text-xs text-peligro">
                {errorDeContenedores}
              </p>
            ) : null}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => contenedores.append({ ...CONTENEDOR_VACIO })}
              >
                <Plus aria-hidden />
                Agregar contenedor
              </Button>
            </div>
          </fieldset>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar={embarque ? "Guardar" : "Registrar embarque"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
