"use client";

import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ContratoRenta } from "@/modulos/inmuebles";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";

import { describirRegla } from "../../dominio/precios";
import { editarRenovacion, renovarContrato } from "../datos/servicios";
import { proponerRenovacion } from "../dominio/contratos";
import { Dato } from "../piezas";
import {
  esquemaRenovacion,
  formularioDeRenovacion,
  type RenovacionFormulario,
} from "./esquemas";

/** Crea la renovación en borrador de un contrato vigente o por vencer (decisión 12). */
export function DialogoRenovar({
  contrato,
  abierto,
  onAbiertoChange,
}: {
  contrato: ContratoRenta;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const router = useRouter();
  const propuesta = proponerRenovacion(contrato);
  const renovar = useMutacion({
    ejecutar: (id: string) => renovarContrato(id),
    exito: (renovacion) => `Se creó la renovación ${renovacion.folio} en borrador.`,
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Renovar {contrato.folio}</DialogTitle>
          <DialogDescription>
            Nace en borrador, ligada a este contrato; renta y plazo se pueden ajustar
            antes de enviarla a firma.
          </DialogDescription>
        </DialogHeader>
        <dl>
          <Dato etiqueta="Inicio">{formatFecha(propuesta.inicio)}</Dato>
          <Dato etiqueta="Fin">{formatFecha(propuesta.fin)}</Dato>
          <Dato etiqueta="Plazo">{formatNumero(propuesta.plazoMeses)} meses</Dato>
          <Dato etiqueta="Renta actual">
            <MoneyAmount valor={contrato.rentaMensual} />
          </Dato>
          <Dato etiqueta="Renta propuesta">
            <MoneyAmount valor={propuesta.rentaMensual} />
          </Dato>
          <Dato etiqueta="Regla pactada">{describirRegla(contrato.reglaPactada)}</Dato>
        </dl>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={renovar.pendiente}
            onClick={async () => {
              const resultado = await renovar.ejecutar(contrato.id);
              if (resultado.ok) {
                onAbiertoChange(false);
                router.push(`/inmuebles/contratos/${resultado.salida.folio}`);
              }
            }}
          >
            Crear renovación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Edita renta y plazo (de 1 a 60 meses) de una renovación en borrador. */
export function DialogoEditarRenovacion({
  renovacion,
  abierto,
  onAbiertoChange,
}: {
  renovacion: ContratoRenta;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<RenovacionFormulario>({
    resolver: zodResolver(esquemaRenovacion),
    values: formularioDeRenovacion(renovacion),
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: RenovacionFormulario) => editarRenovacion(renovacion.id, valores),
    exito: (editada) => `Se guardó la renovación ${editada.folio}.`,
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar la renovación {renovacion.folio}</DialogTitle>
          <DialogDescription>
            Empieza el {formatFecha(renovacion.inicio)}.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (valores) => {
            const resultado = await guardar.ejecutar(valores);
            if (resultado.ok) onAbiertoChange(false);
          })}
        >
          <CampoFormulario
            etiqueta="Renta mensual"
            htmlFor="renovacion-renta"
            requerido
            error={errors.rentaMensual?.message}
          >
            <Controller
              control={form.control}
              name="rentaMensual"
              render={({ field }) => (
                <CampoMoneda
                  id="renovacion-renta"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.rentaMensual ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Plazo (meses)"
            htmlFor="renovacion-plazo"
            requerido
            error={errors.plazoMeses?.message}
            ayuda="De 1 a 60 meses."
          >
            <Input
              id="renovacion-plazo"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              aria-invalid={errors.plazoMeses ? true : undefined}
              {...form.register("plazoMeses", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
