"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";

import { totalesDeOrden } from "../dominio/compras";
import type { OrdenCompra } from "../dominio/tipos";
import { registrarFacturaDeOrden } from "../datos/servicios";
import {
  datosDeFactura,
  esquemaFactura,
  type FacturaFormulario,
  type FacturaValidada,
} from "./esquemas";

/**
 * Registro de la factura del proveedor de una orden recibida por completo:
 * crea su cuenta por pagar por el total de la orden (decisión 6).
 */
export function DialogoFactura({
  abierto,
  onAbiertoChange,
  orden,
  proveedor,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  orden: OrdenCompra;
  proveedor: string;
}) {
  const fechaHoy = hoy();
  const esquema = useMemo(() => esquemaFactura(fechaHoy), [fechaHoy]);
  const form = useForm<FacturaFormulario, unknown, FacturaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: { folio: "", fecha: fechaHoy },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset({ folio: "", fecha: fechaHoy });
    }
  }, [abierto, fechaHoy, form]);

  const registrar = useMutacion({
    ejecutar: (valores: FacturaValidada) =>
      registrarFacturaDeOrden(orden.id, datosDeFactura(valores)),
    exito: (salida) =>
      `Factura ${salida.cuenta.folio} registrada: se creó la cuenta por pagar.`,
  });

  async function enviar(valores: FacturaValidada) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Registrar factura del proveedor</DialogTitle>
          <DialogDescription>
            Se creará una cuenta por pagar a {proveedor} por{" "}
            {formatMoneda(totalesDeOrden(orden).total)} (total de la orden {orden.folio},
            con IVA), con el vencimiento de sus días de crédito.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Folio de la factura"
            htmlFor="fac-folio"
            requerido
            error={errors.folio?.message}
          >
            <Input
              id="fac-folio"
              className="font-mono"
              autoComplete="off"
              aria-invalid={errors.folio ? true : undefined}
              {...form.register("folio")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Fecha de la factura"
            htmlFor="fac-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="fac-fecha"
              type="date"
              max={fechaHoy}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={registrar.pendiente}
            textoGuardar="Registrar factura"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
