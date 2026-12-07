"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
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
import { useMutacion } from "@/nucleo/datos/hooks";
import { sumarDias } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { adjudicarLicitacion } from "../datos/servicios";
import { tieneCatalogo } from "../dominio/licitacion";
import type { ContratoObra, Licitacion } from "../dominio/tipos";
import { candidatoMasBajo, candidatosAGanar, type ProveedorNombrado } from "./agregados";
import { esquemaAdjudicacion, type AdjudicacionFormulario } from "./esquemas";

function valoresIniciales(
  licitacion: Licitacion,
  proveedores: readonly ProveedorNombrado[],
  hoy: FechaISO,
): AdjudicacionFormulario {
  return {
    ganadorId: candidatoMasBajo(candidatosAGanar(licitacion, proveedores)),
    motivo: "",
    inicioPlan: sumarDias(hoy, 7),
    finPlan: sumarDias(hoy, 7 + 12 * 7 - 3),
  };
}

/**
 * Adjudicación con motivo. Con catálogo nace un contrato de obra con los
 * precios del ganador y las fechas que se capturan aquí.
 */
export function DialogoAdjudicar({
  abierto,
  onAbiertoChange,
  licitacion,
  proveedores,
  hoy,
  onAdjudicada,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  licitacion: Licitacion;
  proveedores: readonly ProveedorNombrado[];
  hoy: FechaISO;
  onAdjudicada: (contrato: ContratoObra | undefined) => void;
}) {
  const candidatos = candidatosAGanar(licitacion, proveedores);
  const conCatalogo = tieneCatalogo(licitacion);
  const esquema = useMemo(() => esquemaAdjudicacion(licitacion, hoy), [licitacion, hoy]);
  const form = useForm<AdjudicacionFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciales(licitacion, proveedores, hoy),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(valoresIniciales(licitacion, proveedores, hoy));
  }, [abierto, licitacion, proveedores, hoy, form]);

  const adjudicar = useMutacion({
    ejecutar: (valores: AdjudicacionFormulario) =>
      adjudicarLicitacion(licitacion.id, {
        ganadorId: valores.ganadorId,
        motivo: valores.motivo,
        ...(conCatalogo
          ? { fechas: { inicioPlan: valores.inicioPlan, finPlan: valores.finPlan } }
          : {}),
      }),
    exito: ({ contrato }) =>
      contrato
        ? `Licitación adjudicada. Nació el contrato ${contrato.folio}.`
        : "Licitación adjudicada.",
  });

  async function enviar(valores: AdjudicacionFormulario) {
    const resultado = await adjudicar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onAdjudicada(resultado.salida.contrato);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !adjudicar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Adjudicar {licitacion.folio}</DialogTitle>
          <DialogDescription>
            {conCatalogo
              ? "Se adjudica con la propuesta de la última ronda cerrada y nace el contrato de obra con los precios unitarios del ganador."
              : "Se adjudica con el monto de la última ronda cerrada."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Ganador"
            htmlFor="adjudicar-ganador"
            requerido
            error={errors.ganadorId?.message}
            ayuda="Se propone el de la propuesta más baja."
          >
            <Controller
              control={form.control}
              name="ganadorId"
              render={({ field }) => (
                <Select
                  items={Object.fromEntries(
                    candidatos.map((c) => [
                      c.id,
                      `${c.nombre} · ${formatMoneda(c.monto)}`,
                    ]),
                  )}
                  value={field.value === "" ? null : field.value}
                  onValueChange={(valor) =>
                    field.onChange(valor === null ? "" : String(valor))
                  }
                >
                  <SelectTrigger id="adjudicar-ganador" className="w-full">
                    <SelectValue placeholder="Elige al ganador" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidatos.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="flex w-full items-center justify-between gap-3">
                          {c.nombre}
                          <MoneyAmount
                            valor={c.monto}
                            className="text-texto-secundario"
                          />
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo de la selección"
            htmlFor="adjudicar-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea
              id="adjudicar-motivo"
              rows={3}
              aria-invalid={errors.motivo ? true : undefined}
              {...form.register("motivo")}
            />
          </CampoFormulario>
          {conCatalogo ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoFormulario
                etiqueta="Inicio del contrato"
                htmlFor="adjudicar-inicio"
                requerido
                error={errors.inicioPlan?.message}
              >
                <Input
                  id="adjudicar-inicio"
                  type="date"
                  {...form.register("inicioPlan")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Fin del contrato"
                htmlFor="adjudicar-fin"
                requerido
                error={errors.finPlan?.message}
              >
                <Input id="adjudicar-fin" type="date" {...form.register("finPlan")} />
              </CampoFormulario>
            </div>
          ) : null}
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={adjudicar.pendiente}
            textoGuardar="Adjudicar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
