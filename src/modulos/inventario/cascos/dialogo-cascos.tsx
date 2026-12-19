"use client";

import { useEffect, useMemo } from "react";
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
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { registrarMovimientoDeCascos } from "../datos/servicios-abasto";
import {
  ETIQUETA_SENTIDO_CASCO,
  ETIQUETA_TIPO_CASCO,
  TIPOS_DE_CASCO,
  errorDeMovimientoDeCascos,
  saldoPorDevolver,
} from "../dominio/cascos";
import type { MovimientoDeCascos, SentidoCasco } from "../dominio/tipos";
import {
  entradaDeCascos,
  esquemaMovimientoCascos,
  movimientoCascosVacio,
  type MovimientoCascosFormulario,
} from "./esquemas";

const OPCIONES_SENTIDO: readonly { valor: SentidoCasco; etiqueta: string }[] = (
  ["SALIDA", "ENTRADA"] as const
).map((valor) => ({ valor, etiqueta: ETIQUETA_SENTIDO_CASCO[valor] }));

/**
 * Registra la entrega de cascos con una batería nueva o su devolución. Muestra
 * lo que el cliente debe de ese tipo y no deja devolver más (decisión 14).
 */
export function DialogoCascos({
  abierto,
  onAbiertoChange,
  sucursalId,
  clientes,
  movimientos,
  hoy,
  clienteInicial,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** La sucursal activa: el saldo es por sucursal. */
  sucursalId: string;
  clientes: readonly Cliente[];
  /** Movimientos de la sucursal, para el saldo vigente. */
  movimientos: readonly MovimientoDeCascos[];
  hoy: FechaISO;
  /** El cliente que se está viendo, propuesto por defecto. */
  clienteInicial?: string;
}) {
  const esquema = useMemo(() => esquemaMovimientoCascos(hoy), [hoy]);
  const form = useForm<MovimientoCascosFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: movimientoCascosVacio(hoy),
  });
  const { errors } = form.formState;
  const [clienteId, tipo, sentido] = useWatch({
    control: form.control,
    name: ["clienteId", "tipo", "sentido"],
  });
  const saldo = clienteId
    ? saldoPorDevolver(movimientos, sucursalId, clienteId, tipo)
    : 0;

  useEffect(() => {
    if (abierto) {
      form.reset({ ...movimientoCascosVacio(hoy), clienteId: clienteInicial ?? "" });
    }
  }, [abierto, clienteInicial, form, hoy]);

  const registrar = useMutacion({
    ejecutar: (valores: MovimientoCascosFormulario) =>
      registrarMovimientoDeCascos(entradaDeCascos(valores)),
    exito: (m) =>
      `${m.sentido === "SALIDA" ? "Entrega" : "Devolución"} de ${formatNumero(m.cantidad)} cascos registrada.`,
  });

  async function enviar(valores: MovimientoCascosFormulario) {
    // La misma regla que el servicio, para decirlo junto al campo antes de enviar.
    const error = errorDeMovimientoDeCascos(movimientos, { ...valores, sucursalId });
    if (error) {
      form.setError("cantidad", { message: error });
      return;
    }
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const opcionesCliente = clientes
    .filter((c) => c.activo)
    .map((c) => ({ valor: c.id, etiqueta: c.nombre, descripcion: c.rfc }));

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar movimiento de cascos</DialogTitle>
          <DialogDescription>
            La entrega va con una batería nueva y el cliente debe devolver el casco.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <Controller
            control={form.control}
            name="sentido"
            render={({ field }) => (
              <SegmentedControl
                etiqueta="Entrega o devolución"
                opciones={OPCIONES_SENTIDO}
                valor={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <CampoFormulario
            etiqueta="Cliente"
            htmlFor="cascos-cliente"
            requerido
            error={errors.clienteId?.message}
          >
            <Controller
              control={form.control}
              name="clienteId"
              render={({ field }) => (
                <SelectorBuscable
                  id="cascos-cliente"
                  opciones={opcionesCliente}
                  valor={field.value || undefined}
                  marcador="Buscar cliente"
                  onChange={field.onChange}
                  aria-invalid={errors.clienteId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario etiqueta="Tipo de casco" htmlFor="cascos-tipo" requerido>
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_TIPO_CASCO}
                    value={field.value}
                    onValueChange={(valor) => {
                      if (valor) field.onChange(valor);
                    }}
                  >
                    <SelectTrigger id="cascos-tipo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_DE_CASCO.map((t) => (
                        <SelectItem key={t} value={t}>
                          {ETIQUETA_TIPO_CASCO[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Cantidad"
              htmlFor="cascos-cantidad"
              requerido
              error={errors.cantidad?.message}
              ayuda={
                clienteId
                  ? `Debe ${formatNumero(saldo)} ${ETIQUETA_TIPO_CASCO[tipo]} en esta sucursal.`
                  : undefined
              }
            >
              <Input
                id="cascos-cantidad"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                aria-invalid={errors.cantidad ? true : undefined}
                {...form.register("cantidad", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Fecha"
              htmlFor="cascos-fecha"
              requerido
              error={errors.fecha?.message}
            >
              <Input
                id="cascos-fecha"
                type="date"
                max={hoy}
                {...form.register("fecha")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Referencia"
              htmlFor="cascos-referencia"
              requerido
              error={errors.referencia?.message}
              ayuda="Pedido, nota o ticket."
            >
              <Input id="cascos-referencia" {...form.register("referencia")} />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar={`Registrar ${ETIQUETA_SENTIDO_CASCO[sentido].toLowerCase()}`}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
