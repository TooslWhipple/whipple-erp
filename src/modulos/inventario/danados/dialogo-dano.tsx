"use client";

import { useEffect, useMemo, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ETIQUETA_UNIDAD, type Producto, type Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import { editarDano, registrarDano } from "../datos/servicios-danos";
import {
  DISPOSICIONES_DANO,
  ETIQUETA_DISPOSICION_DANO,
  ETIQUETA_TIPO_DANO,
  TIPOS_DANO,
  exigeProveedor,
} from "../dominio/danos";
import { existencias } from "../dominio/existencias";
import type { Almacen, DanoDeMercancia, MovimientoInventario } from "../dominio/tipos";
import { SelectOpcional } from "../comun/piezas";
import {
  REGISTRO_INICIAL,
  edicionDeFormulario,
  entradaDeRegistro,
  esquemaEvaluacionDano,
  esquemaRegistroDano,
  formularioDeEvaluacion,
  type EvaluacionDanoFormulario,
  type RegistroDanoFormulario,
} from "./esquemas";

/** Opciones de proveedor: los activos que no son contratistas. */
function opcionesProveedor(proveedores: readonly Proveedor[]) {
  return proveedores
    .filter((p) => p.activo && !p.esContratista)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre }));
}

/**
 * Registro de un daño (decisión 4): no mueve el inventario, pero las piezas no
 * pasan de lo que hay del producto en el almacén. Nace pendiente de evaluar.
 */
export function DialogoRegistroDano({
  abierto,
  onAbiertoChange,
  almacenes,
  movimientos,
  productos,
  proveedores,
  onRegistrado,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Almacenes visibles en la sucursal activa. */
  almacenes: readonly Almacen[];
  /** Movimientos visibles, para saber qué hay en cada almacén. */
  movimientos: readonly MovimientoInventario[];
  productos: readonly Producto[];
  proveedores: readonly Proveedor[];
  onRegistrado: (dano: DanoDeMercancia) => void;
}) {
  // El esquema depende de lo disponible, que depende de lo elegido: se recalcula al cambiar.
  const [disponible, setDisponible] = useState<number | undefined>(undefined);
  const esquema = useMemo(() => esquemaRegistroDano(disponible), [disponible]);
  const form = useForm<RegistroDanoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: REGISTRO_INICIAL,
  });
  const { errors } = form.formState;
  const [almacenId, productoId] = useWatch({
    control: form.control,
    name: ["almacenId", "productoId"],
  });

  const enAlmacen = useMemo(
    () =>
      new Map(
        existencias(movimientos)
          .filter((e) => e.almacenId === almacenId && e.cantidad > 0)
          .map((e) => [e.productoId, e.cantidad]),
      ),
    [movimientos, almacenId],
  );
  const disponibleActual = productoId ? (enAlmacen.get(productoId) ?? 0) : undefined;
  if (disponibleActual !== disponible) {
    setDisponible(disponibleActual);
  }

  useEffect(() => {
    if (abierto) {
      const activos = almacenes.filter((a) => a.activo);
      form.reset({
        ...REGISTRO_INICIAL,
        almacenId: activos.length === 1 ? activos[0].id : "",
      });
    }
  }, [abierto, almacenes, form]);

  const registrar = useMutacion({
    ejecutar: (valores: RegistroDanoFormulario) =>
      registrarDano(entradaDeRegistro(valores)),
    exito: (dano) => `Daño ${dano.folio} registrado.`,
  });

  async function enviar(valores: RegistroDanoFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onRegistrado(resultado.salida);
    }
  }

  const itemsAlmacen = Object.fromEntries(
    almacenes.filter((a) => a.activo).map((a) => [a.id, `${a.clave} · ${a.nombre}`]),
  );
  const opcionesProducto = productos
    .filter((p) => enAlmacen.has(p.id))
    .map((p) => ({
      valor: p.id,
      etiqueta: p.descripcion,
      descripcion: `${p.clave} · hay ${formatNumero(enAlmacen.get(p.id) ?? 0)} ${ETIQUETA_UNIDAD[p.unidad]}`,
    }));

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar daño</DialogTitle>
          <DialogDescription>
            Queda por realizar y pendiente de evaluar; el inventario no se mueve hasta
            finalizarlo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Almacén"
            htmlFor="dano-almacen"
            requerido
            error={errors.almacenId?.message}
          >
            <Controller
              control={form.control}
              name="almacenId"
              render={({ field }) => (
                <Select
                  items={itemsAlmacen}
                  value={field.value || null}
                  onValueChange={(valor) => {
                    field.onChange(valor ?? "");
                    form.setValue("productoId", "");
                  }}
                >
                  <SelectTrigger id="dano-almacen" className="w-full">
                    <SelectValue placeholder="Elige el almacén" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(itemsAlmacen).map(([id, etiqueta]) => (
                      <SelectItem key={id} value={id}>
                        {etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Producto"
            htmlFor="dano-producto"
            requerido
            error={errors.productoId?.message}
            ayuda={almacenId ? undefined : "Elige primero el almacén."}
          >
            <Controller
              control={form.control}
              name="productoId"
              render={({ field }) => (
                <SelectorBuscable
                  id="dano-producto"
                  opciones={opcionesProducto}
                  valor={field.value || undefined}
                  marcador="Buscar producto con existencia"
                  onChange={field.onChange}
                  disabled={!almacenId}
                  aria-invalid={errors.productoId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Piezas dañadas"
              htmlFor="dano-piezas"
              requerido
              error={errors.cantidad?.message}
            >
              <Input
                id="dano-piezas"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                aria-invalid={errors.cantidad ? true : undefined}
                {...form.register("cantidad", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Tipo de daño" htmlFor="dano-tipo" requerido>
              <Controller
                control={form.control}
                name="tipoDano"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_TIPO_DANO}
                    value={field.value}
                    onValueChange={(valor) => {
                      if (valor) field.onChange(valor);
                    }}
                  >
                    <SelectTrigger id="dano-tipo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_DANO.map((tipo) => (
                        <SelectItem key={tipo} value={tipo}>
                          {ETIQUETA_TIPO_DANO[tipo]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Descripción"
            htmlFor="dano-descripcion"
            requerido
            error={errors.descripcion?.message}
          >
            <Textarea id="dano-descripcion" rows={3} {...form.register("descripcion")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Proveedor"
            htmlFor="dano-proveedor"
            ayuda="Quien surtió la pieza, si se sabe."
          >
            <Controller
              control={form.control}
              name="proveedorId"
              render={({ field }) => (
                <SelectOpcional
                  id="dano-proveedor"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={opcionesProveedor(proveedores)}
                  ninguna="Sin proveedor"
                />
              )}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Evaluación o edición de un daño abierto: la disposición, el proveedor, el
 * costo de reparación, las piezas y la descripción (decisión 3).
 */
export function DialogoEvaluacionDano({
  abierto,
  onAbiertoChange,
  dano,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  dano: DanoDeMercancia;
  proveedores: readonly Proveedor[];
}) {
  const form = useForm<EvaluacionDanoFormulario>({
    resolver: zodResolver(esquemaEvaluacionDano),
    defaultValues: formularioDeEvaluacion(dano),
  });
  const { errors } = form.formState;
  const disposicion = useWatch({ control: form.control, name: "disposicion" });
  const descontado = Boolean(dano.cargoDescontadoEn);

  useEffect(() => {
    if (abierto) form.reset(formularioDeEvaluacion(dano));
  }, [abierto, dano, form]);

  const editar = useMutacion({
    ejecutar: (valores: EvaluacionDanoFormulario) =>
      editarDano(dano.id, edicionDeFormulario(valores)),
    exito: (editado) => `Daño ${editado.folio} actualizado.`,
  });

  async function enviar(valores: EvaluacionDanoFormulario) {
    const resultado = await editar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const disposiciones = DISPOSICIONES_DANO.filter(
    (d) => dano.estatus === "POR_REALIZAR" || d !== "PENDIENTE_DE_EVALUAR",
  );

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Evaluar {dano.folio}</DialogTitle>
          <DialogDescription>
            {descontado
              ? "El cargo ya se descontó al proveedor: la disposición, las piezas y el costo de reparación no cambian."
              : "Elige qué se hace con la pieza. La devolución y la reparación con proveedor necesitan al proveedor."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Disposición"
            htmlFor="evaluacion-disposicion"
            requerido
          >
            <Controller
              control={form.control}
              name="disposicion"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_DISPOSICION_DANO}
                  value={field.value}
                  disabled={descontado}
                  onValueChange={(valor) => {
                    if (valor) field.onChange(valor);
                  }}
                >
                  <SelectTrigger id="evaluacion-disposicion" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {disposiciones.map((d) => (
                      <SelectItem key={d} value={d}>
                        {ETIQUETA_DISPOSICION_DANO[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Proveedor"
            htmlFor="evaluacion-proveedor"
            requerido={exigeProveedor(disposicion)}
            error={errors.proveedorId?.message}
          >
            <Controller
              control={form.control}
              name="proveedorId"
              render={({ field }) => (
                <SelectOpcional
                  id="evaluacion-proveedor"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={opcionesProveedor(proveedores)}
                  ninguna="Sin proveedor"
                  invalido={Boolean(errors.proveedorId)}
                />
              )}
            />
          </CampoFormulario>
          {disposicion === "REPARACION_PROVEEDOR" ? (
            <CampoFormulario
              etiqueta="Costo de reparación"
              htmlFor="evaluacion-costo"
              error={errors.costoReparacion?.message}
              ayuda="Es el cargo al proveedor."
            >
              <Controller
                control={form.control}
                name="costoReparacion"
                render={({ field }) => (
                  <CampoMoneda
                    id="evaluacion-costo"
                    valor={field.value}
                    onChange={field.onChange}
                    disabled={descontado}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <CampoFormulario
            etiqueta="Piezas dañadas"
            htmlFor="evaluacion-piezas"
            requerido
            error={errors.cantidad?.message}
          >
            <Input
              id="evaluacion-piezas"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              // `readOnly` y no `disabled`: un campo deshabilitado no entrega su valor al formulario.
              readOnly={descontado}
              aria-invalid={errors.cantidad ? true : undefined}
              {...form.register("cantidad", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Descripción"
            htmlFor="evaluacion-descripcion"
            requerido
            error={errors.descripcion?.message}
          >
            <Textarea
              id="evaluacion-descripcion"
              rows={3}
              {...form.register("descripcion")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={editar.pendiente}
            textoGuardar="Guardar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
