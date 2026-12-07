"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Cliente, Producto } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import { EditorPartidas } from "../cotizaciones/editor-partidas";
import { crearPedido, crearPedidoDeCotizacion } from "../datos/servicios";
import type { Cotizacion } from "../dominio/tipos";
import {
  PEDIDO_DE_COTIZACION_VACIO,
  datosDePedidoDirecto,
  esquemaPedidoDeCotizacion,
  esquemaPedidoDirecto,
  extraDePedidoDeCotizacion,
  pedidoDirectoVacio,
  type PedidoDeCotizacionFormulario,
  type PedidoDirectoFormulario,
} from "./esquemas";

type Origen = "directo" | "cotizacion";

/** Alta de un pedido: directo con sus partidas, o desde una cotización aceptada. */
export function DialogoPedido({
  abierto,
  onAbiertoChange,
  clientes,
  productos,
  cotizaciones,
  vendedores,
  vendedorPorOmision,
  puedeElegirVendedor,
  hoy,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Clientes activos. */
  clientes: readonly Cliente[];
  /** Productos vendibles: activos y en MXN. */
  productos: readonly Producto[];
  /** Cotizaciones aceptadas, con cliente y sin pedido. */
  cotizaciones: readonly Cotizacion[];
  vendedores: readonly Usuario[];
  vendedorPorOmision: string;
  puedeElegirVendedor: boolean;
  hoy: FechaISO;
}) {
  const [origen, setOrigen] = useState<Origen>("directo");
  const cerrar = () => onAbiertoChange(false);

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho={origen === "directo" ? "lg" : "md"}>
        <DialogHeader>
          <DialogTitle>Nuevo pedido</DialogTitle>
          <DialogDescription>
            Queda abierto hasta que emitas su factura. Importes en MXN.
          </DialogDescription>
        </DialogHeader>
        <SegmentedControl<Origen>
          etiqueta="Origen del pedido"
          valor={origen}
          onChange={setOrigen}
          opciones={[
            { valor: "directo", etiqueta: "Directo" },
            { valor: "cotizacion", etiqueta: "Desde una cotización" },
          ]}
        />
        {origen === "directo" ? (
          <FormularioDirecto
            abierto={abierto}
            onListo={cerrar}
            clientes={clientes}
            productos={productos}
            vendedores={vendedores}
            vendedorPorOmision={vendedorPorOmision}
            puedeElegirVendedor={puedeElegirVendedor}
            hoy={hoy}
          />
        ) : (
          <FormularioDeCotizacion
            abierto={abierto}
            onListo={cerrar}
            cotizaciones={cotizaciones}
            clientes={clientes}
            hoy={hoy}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormularioDirecto({
  abierto,
  onListo,
  clientes,
  productos,
  vendedores,
  vendedorPorOmision,
  puedeElegirVendedor,
  hoy,
}: {
  abierto: boolean;
  onListo: () => void;
  clientes: readonly Cliente[];
  productos: readonly Producto[];
  vendedores: readonly Usuario[];
  vendedorPorOmision: string;
  puedeElegirVendedor: boolean;
  hoy: FechaISO;
}) {
  const form = useForm<PedidoDirectoFormulario>({
    resolver: zodResolver(esquemaPedidoDirecto),
    defaultValues: pedidoDirectoVacio(hoy, vendedorPorOmision),
  });
  const { errors } = form.formState;
  const tasaIva = useWatch({ control: form.control, name: "tasaIva" });

  useEffect(() => {
    if (abierto) {
      form.reset(pedidoDirectoVacio(hoy, vendedorPorOmision));
    }
  }, [abierto, hoy, vendedorPorOmision, form]);

  const guardar = useMutacion({
    ejecutar: (valores: PedidoDirectoFormulario) =>
      crearPedido(datosDePedidoDirecto(valores)),
    exito: (pedido) => `Pedido ${pedido.folio} creado.`,
  });

  async function enviar(valores: PedidoDirectoFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onListo();
    }
  }

  const activos = vendedores.filter((u) => u.activo);

  return (
    <form
      onSubmit={form.handleSubmit(enviar)}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      <CampoFormulario
        etiqueta="Cliente"
        htmlFor="pedido-cliente"
        requerido
        error={errors.clienteId?.message}
      >
        <Controller
          control={form.control}
          name="clienteId"
          render={({ field }) => (
            <SelectorBuscable
              id="pedido-cliente"
              opciones={clientes.map((c) => ({
                valor: c.id,
                etiqueta: c.nombre,
                descripcion: c.rfc,
              }))}
              valor={field.value || undefined}
              onChange={field.onChange}
              marcador="Buscar cliente"
              aria-invalid={errors.clienteId ? true : undefined}
            />
          )}
        />
      </CampoFormulario>
      {puedeElegirVendedor ? (
        <CampoFormulario
          etiqueta="Vendedor"
          htmlFor="pedido-vendedor"
          requerido
          error={errors.vendedorId?.message}
        >
          <Controller
            control={form.control}
            name="vendedorId"
            render={({ field }) => (
              <Select
                items={Object.fromEntries(activos.map((u) => [u.id, u.nombre]))}
                value={field.value}
                onValueChange={(valor) => valor && field.onChange(valor)}
              >
                <SelectTrigger id="pedido-vendedor" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {activos.map((usuario) => (
                    <SelectItem key={usuario.id} value={usuario.id}>
                      {usuario.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </CampoFormulario>
      ) : (
        <span aria-hidden className="max-sm:hidden" />
      )}
      <CampoFormulario
        etiqueta="Fecha"
        htmlFor="pedido-fecha"
        requerido
        error={errors.fecha?.message}
      >
        <Input
          id="pedido-fecha"
          type="date"
          max={hoy}
          aria-invalid={errors.fecha ? true : undefined}
          {...form.register("fecha")}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Entrega"
        htmlFor="pedido-entrega"
        error={errors.fechaEntrega?.message}
      >
        <Input
          id="pedido-entrega"
          type="date"
          aria-invalid={errors.fechaEntrega ? true : undefined}
          {...form.register("fechaEntrega")}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Referencia del cliente"
        htmlFor="pedido-referencia"
        error={errors.referenciaCliente?.message}
        ayuda="Su orden de compra, si la tiene."
      >
        <Input
          id="pedido-referencia"
          aria-invalid={errors.referenciaCliente ? true : undefined}
          {...form.register("referenciaCliente")}
        />
      </CampoFormulario>
      <div className="sm:col-span-2">
        <Controller
          control={form.control}
          name="partidas"
          render={({ field }) => (
            <EditorPartidas
              partidas={field.value}
              onChange={field.onChange}
              tasaIva={tasaIva}
              onTasaIvaChange={(tasa) => form.setValue("tasaIva", tasa)}
              productos={productos}
              errores={errors.partidas}
            />
          )}
        />
      </div>
      <div className="sm:col-span-2">
        <CampoFormulario
          etiqueta="Notas"
          htmlFor="pedido-notas"
          error={errors.notas?.message}
        >
          <Textarea
            id="pedido-notas"
            aria-invalid={errors.notas ? true : undefined}
            {...form.register("notas")}
          />
        </CampoFormulario>
      </div>
      <div className="sm:col-span-2">
        <AccionesFormulario
          onCancelar={onListo}
          pendiente={guardar.pendiente}
          textoGuardar="Crear pedido"
        />
      </div>
    </form>
  );
}

function FormularioDeCotizacion({
  abierto,
  onListo,
  cotizaciones,
  clientes,
  hoy,
}: {
  abierto: boolean;
  onListo: () => void;
  cotizaciones: readonly Cotizacion[];
  clientes: readonly Cliente[];
  hoy: FechaISO;
}) {
  const esquema = useMemo(() => esquemaPedidoDeCotizacion(hoy), [hoy]);
  const form = useForm<PedidoDeCotizacionFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: PEDIDO_DE_COTIZACION_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(PEDIDO_DE_COTIZACION_VACIO);
    }
  }, [abierto, form]);

  const guardar = useMutacion({
    ejecutar: (valores: PedidoDeCotizacionFormulario) =>
      crearPedidoDeCotizacion(valores.cotizacionId, extraDePedidoDeCotizacion(valores)),
    exito: (pedido) => `Pedido ${pedido.folio} creado.`,
  });

  async function enviar(valores: PedidoDeCotizacionFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onListo();
    }
  }

  const nombreCliente = new Map(clientes.map((c) => [c.id, c.nombre]));

  return (
    <form
      onSubmit={form.handleSubmit(enviar)}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <CampoFormulario
          etiqueta="Cotización aceptada"
          htmlFor="pedido-cotizacion"
          requerido
          error={errors.cotizacionId?.message}
          ayuda={
            cotizaciones.length === 0
              ? "No hay cotizaciones aceptadas con cliente y sin pedido."
              : "Se copian su cliente, sus partidas y su tasa de IVA."
          }
        >
          <Controller
            control={form.control}
            name="cotizacionId"
            render={({ field }) => (
              <SelectorBuscable
                id="pedido-cotizacion"
                opciones={cotizaciones.map((c) => ({
                  valor: c.id,
                  etiqueta: `${c.folio} · ${nombreCliente.get(c.clienteId ?? "") ?? "Sin cliente"}`,
                  descripcion: `${formatMoneda(c.total)} · ${formatFecha(c.fecha)}`,
                }))}
                valor={field.value || undefined}
                onChange={field.onChange}
                marcador="Buscar cotización"
                aria-invalid={errors.cotizacionId ? true : undefined}
              />
            )}
          />
        </CampoFormulario>
      </div>
      <CampoFormulario
        etiqueta="Entrega"
        htmlFor="pedido-cot-entrega"
        error={errors.fechaEntrega?.message}
      >
        <Input
          id="pedido-cot-entrega"
          type="date"
          aria-invalid={errors.fechaEntrega ? true : undefined}
          {...form.register("fechaEntrega")}
        />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Referencia del cliente"
        htmlFor="pedido-cot-referencia"
        error={errors.referenciaCliente?.message}
      >
        <Input
          id="pedido-cot-referencia"
          aria-invalid={errors.referenciaCliente ? true : undefined}
          {...form.register("referenciaCliente")}
        />
      </CampoFormulario>
      <div className="sm:col-span-2">
        <AccionesFormulario
          onCancelar={onListo}
          pendiente={guardar.pendiente}
          textoGuardar="Crear pedido"
        />
      </div>
    </form>
  );
}
