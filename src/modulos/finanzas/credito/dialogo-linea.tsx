"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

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
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import type { LineaDeCredito } from "../dominio/credito";
import { guardarLinea } from "../datos/servicios-solicitudes";
import {
  esquemaLinea,
  formularioDeLinea,
  lineaVacia,
  type LineaFormulario,
} from "./esquemas";

/**
 * Nueva línea o cambio de límite y plazo. El plazo también queda como días
 * de crédito del cliente, para que el candado de ventas lo vea.
 */
export function DialogoLinea({
  abierto,
  onAbiertoChange,
  linea,
  clientes,
  clientesConLinea,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  linea?: LineaDeCredito;
  clientes: readonly Cliente[];
  /** Los que ya tienen línea: no se ofrecen para una nueva. */
  clientesConLinea: ReadonlySet<string>;
}) {
  const form = useForm<LineaFormulario>({
    resolver: zodResolver(esquemaLinea),
    defaultValues: linea ? formularioDeLinea(linea) : lineaVacia(),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(linea ? formularioDeLinea(linea) : lineaVacia());
  }, [abierto, linea, form]);

  const guardar = useMutacion({
    ejecutar: (valores: LineaFormulario) => guardarLinea(valores),
    exito: (guardada) => `Línea de ${formatMoneda(guardada.limite)} guardada.`,
  });

  async function enviar(valores: LineaFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  const opciones = clientes
    .filter((cliente) => cliente.activo && !clientesConLinea.has(cliente.id))
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }));
  const nombre = linea
    ? clientes.find((c) => c.id === linea.clienteId)?.nombre
    : undefined;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>
            {linea
              ? `Editar la línea de ${nombre ?? "cliente"}`
              : "Nueva línea de crédito"}
          </DialogTitle>
          <DialogDescription>
            Una línea por cliente, para toda la empresa. Lo usado es su saldo por cobrar
            en pesos de todas las sucursales.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="flex flex-col gap-4"
        >
          {linea ? null : (
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="linea-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field, fieldState }) => (
                  <SelectorBuscable
                    id="linea-cliente"
                    opciones={opciones}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Busca un cliente sin línea"
                    aria-invalid={fieldState.error ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          )}
          <CampoFormulario
            etiqueta="Límite"
            htmlFor="linea-limite"
            requerido
            error={errors.limite?.message}
          >
            <Controller
              control={form.control}
              name="limite"
              render={({ field, fieldState }) => (
                <CampoMoneda
                  id="linea-limite"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Plazo en días"
            htmlFor="linea-plazo"
            requerido
            error={errors.plazoDias?.message}
          >
            <Input
              id="linea-plazo"
              type="number"
              inputMode="numeric"
              min={1}
              max={180}
              {...form.register("plazoDias", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar={linea ? "Guardar cambios" : "Crear línea"}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
