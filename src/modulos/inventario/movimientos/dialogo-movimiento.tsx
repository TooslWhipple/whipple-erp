"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  SegmentedControl,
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
import { ETIQUETA_UNIDAD, repoProductos } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";

import { SelectOpcional } from "../comun/piezas";
import { existenciaDe } from "../dominio/existencias";
import type { Almacen, MovimientoInventario, SentidoAjuste } from "../dominio/tipos";
import { registrarAjuste, registrarEntrada, registrarSalida } from "../datos/servicios";
import {
  capturaDeMovimiento,
  esquemaMovimiento,
  movimientoVacio,
  type CapturaMovimiento,
  type MovimientoFormulario,
  type MovimientoValidado,
  type TipoCaptura,
} from "./esquemas";

const OPCIONES_TIPO: readonly { valor: TipoCaptura; etiqueta: string }[] = [
  { valor: "ENTRADA", etiqueta: "Entrada" },
  { valor: "SALIDA", etiqueta: "Salida" },
  { valor: "AJUSTE", etiqueta: "Ajuste" },
];

const OPCIONES_SENTIDO: readonly { valor: SentidoAjuste; etiqueta: string }[] = [
  { valor: "AUMENTO", etiqueta: "Aumento" },
  { valor: "DISMINUCION", etiqueta: "Disminución" },
];

function ejecutarCaptura(captura: CapturaMovimiento): Promise<MovimientoInventario> {
  switch (captura.tipo) {
    case "ENTRADA":
      return registrarEntrada(captura.datos);
    case "SALIDA":
      return registrarSalida(captura.datos);
    case "AJUSTE":
      return registrarAjuste(captura.datos);
  }
}

/**
 * Registro de una entrada, una salida (con proyecto opcional) o un ajuste. La
 * fecha es la de hoy. Muestra lo disponible y valida contra ello.
 */
export function DialogoMovimiento({
  abierto,
  onAbiertoChange,
  almacenes,
  movimientos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Almacenes visibles en la sucursal activa. */
  almacenes: readonly Almacen[];
  /** Movimientos visibles, para calcular lo disponible. */
  movimientos: readonly MovimientoInventario[];
}) {
  const productos = useLista(repoProductos);
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");

  // El esquema depende de lo disponible, que depende de lo elegido: se recalcula al cambiar.
  const [disponible, setDisponible] = useState<number | undefined>(undefined);
  const esquema = useMemo(() => esquemaMovimiento(disponible), [disponible]);
  const form = useForm<MovimientoFormulario, unknown, MovimientoValidado>({
    resolver: zodResolver(esquema),
    defaultValues: movimientoVacio("ENTRADA"),
  });
  const [tipo, sentido, almacenId, productoId] = useWatch({
    control: form.control,
    name: ["tipo", "sentido", "almacenId", "productoId"],
  });
  const existencia =
    productoId && almacenId
      ? existenciaDe(movimientos, productoId, almacenId)
      : undefined;
  const resta = tipo === "SALIDA" || (tipo === "AJUSTE" && sentido === "DISMINUCION");
  const disponibleActual = resta ? existencia?.cantidad : undefined;
  if (disponibleActual !== disponible) {
    setDisponible(disponibleActual);
  }

  useEffect(() => {
    if (abierto) {
      const unico = almacenes.filter((a) => a.activo);
      form.reset(movimientoVacio("ENTRADA", unico.length === 1 ? unico[0].id : ""));
    }
  }, [abierto, almacenes, form]);

  const producto = productos.datos.find((p) => p.id === productoId);
  const unidad = producto ? ETIQUETA_UNIDAD[producto.unidad] : "";
  const opcionesAlmacen = almacenes
    .filter((a) => a.activo || resta)
    .map((a) => ({ valor: a.id, etiqueta: `${a.clave} · ${a.nombre}` }));
  const opcionesProducto = productos.datos
    .filter((p) => p.inventariable && p.activo)
    .map((p) => ({ valor: p.id, etiqueta: p.descripcion, descripcion: p.clave }));
  const opcionesProyecto = proyectos.datos
    .filter((p) => p.estado === "EN_CURSO" || p.estado === "PLANEACION")
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));

  const guardar = useMutacion({
    ejecutar: ejecutarCaptura,
    exito: (salida) => `Movimiento ${salida.referencia} registrado.`,
  });

  async function enviar(valores: MovimientoValidado) {
    const resultado = await guardar.ejecutar(capturaDeMovimiento(valores));
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const { errors } = form.formState;

  function proponerCosto(nuevoProductoId: string) {
    const elegido = productos.datos.find((p) => p.id === nuevoProductoId);
    if (elegido && !form.getFieldState("costoUnitario").isDirty) {
      form.setValue("costoUnitario", elegido.costo);
    }
  }

  function ayudaCantidad(): string | undefined {
    if (!existencia) return undefined;
    const texto = `${formatNumero(existencia.cantidad)} ${unidad}`.trim();
    return resta ? `Disponible: ${texto}.` : `Existencia actual: ${texto}.`;
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar movimiento</DialogTitle>
          <DialogDescription>
            Se registra con la fecha de hoy en la sucursal del almacén. Los campos con
            asterisco son obligatorios.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <SegmentedControl<TipoCaptura>
                  etiqueta="Tipo de movimiento"
                  opciones={OPCIONES_TIPO}
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    form.clearErrors();
                  }}
                />
              )}
            />
          </div>
          {tipo === "AJUSTE" ? (
            <div className="sm:col-span-2">
              <Controller
                control={form.control}
                name="sentido"
                render={({ field }) => (
                  <SegmentedControl<SentidoAjuste>
                    etiqueta="Sentido del ajuste"
                    opciones={OPCIONES_SENTIDO}
                    valor={field.value}
                    onChange={(valor) => {
                      field.onChange(valor);
                      form.clearErrors("cantidad");
                    }}
                  />
                )}
              />
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Almacén"
              htmlFor="mov-almacen"
              requerido
              error={errors.almacenId?.message}
            >
              <Controller
                control={form.control}
                name="almacenId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="mov-almacen"
                    opciones={opcionesAlmacen}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Elige el almacén"
                    vacio="Ningún almacén coincide."
                    aria-invalid={errors.almacenId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Producto"
              htmlFor="mov-producto"
              requerido
              error={errors.productoId?.message}
            >
              <Controller
                control={form.control}
                name="productoId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="mov-producto"
                    opciones={opcionesProducto}
                    valor={field.value || undefined}
                    onChange={(valor) => {
                      field.onChange(valor);
                      proponerCosto(valor);
                    }}
                    marcador="Busca por clave o descripción"
                    vacio="Ningún producto inventariable coincide."
                    aria-invalid={errors.productoId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta={unidad ? `Cantidad (${unidad})` : "Cantidad"}
            htmlFor="mov-cantidad"
            requerido
            error={errors.cantidad?.message}
            ayuda={ayudaCantidad()}
          >
            <Input
              id="mov-cantidad"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="tabular-nums"
              aria-invalid={errors.cantidad ? true : undefined}
              {...form.register("cantidad", { valueAsNumber: true })}
            />
          </CampoFormulario>
          {tipo === "ENTRADA" ? (
            <CampoFormulario
              etiqueta="Costo unitario"
              htmlFor="mov-costo"
              requerido
              error={errors.costoUnitario?.message}
              ayuda={
                producto && producto.moneda !== "MXN"
                  ? `El costo del catálogo está en ${producto.moneda}: captúralo en pesos.`
                  : "Sin IVA. Se propone el costo del catálogo."
              }
            >
              <Controller
                control={form.control}
                name="costoUnitario"
                render={({ field }) => (
                  <CampoMoneda
                    id="mov-costo"
                    valor={field.value}
                    onChange={field.onChange}
                    aria-invalid={errors.costoUnitario ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          ) : (
            <CampoFormulario etiqueta="Costo" htmlFor="mov-costo-promedio">
              <p
                id="mov-costo-promedio"
                className="flex h-control items-center text-sm text-texto-secundario tabular-nums"
              >
                {existencia && existencia.cantidad > 0
                  ? `Promedio vigente: ${formatMoneda(existencia.costoPromedio)}`
                  : tipo === "AJUSTE" && sentido === "AUMENTO" && producto
                    ? `Costo del catálogo: ${formatMoneda(producto.costo)}`
                    : "Al costo promedio vigente"}
              </p>
            </CampoFormulario>
          )}
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Referencia"
              htmlFor="mov-referencia"
              requerido={tipo === "ENTRADA"}
              error={errors.referencia?.message}
              ayuda={
                tipo === "ENTRADA"
                  ? "Factura, remisión o vale que ampara la entrada."
                  : "Vacía: se asigna un folio."
              }
            >
              <Input
                id="mov-referencia"
                className="font-mono"
                autoComplete="off"
                aria-invalid={errors.referencia ? true : undefined}
                {...form.register("referencia")}
              />
            </CampoFormulario>
          </div>
          {tipo === "SALIDA" && conProyectos ? (
            <div className="sm:col-span-2">
              <CampoFormulario
                etiqueta="Proyecto"
                htmlFor="mov-proyecto"
                ayuda="Con proyecto, la salida es consumo de material en obra."
              >
                <Controller
                  control={form.control}
                  name="proyectoId"
                  render={({ field }) => (
                    <SelectOpcional
                      id="mov-proyecto"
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
          {tipo !== "ENTRADA" ? (
            <div className="sm:col-span-2">
              <CampoFormulario
                etiqueta="Motivo"
                htmlFor="mov-motivo"
                requerido={tipo === "AJUSTE"}
                error={errors.motivo?.message}
              >
                <Textarea
                  id="mov-motivo"
                  aria-invalid={errors.motivo ? true : undefined}
                  {...form.register("motivo")}
                />
              </CampoFormulario>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar="Registrar movimiento"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
