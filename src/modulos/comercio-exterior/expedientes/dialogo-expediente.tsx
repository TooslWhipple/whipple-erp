"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  MotivoDeshabilitado,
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
import { useLista, useMutacion } from "@/nucleo/datos/hooks";

import { repoEmbarques, repoExpedientes } from "../datos/repositorios";
import { abrirExpediente } from "../datos/servicios-aduana";
import { ETIQUETA_ESTADO_EMBARQUE } from "../dominio/estados";
import type { ExpedienteAduanal } from "../dominio/tipos";
import { esquemaAltaExpediente, type AltaExpedienteFormulario } from "./esquemas";

const VACIO: AltaExpedienteFormulario = { embarqueId: "", agenteAduanal: "" };
const ID_MOTIVO_EMBARQUE = "expediente-embarque-motivo";

/**
 * «Abrir expediente» (decisión 20): pide un embarque sin expediente y no
 * cerrado de la sucursal, y su agente aduanal.
 */
export function DialogoExpediente({
  abierto,
  onAbiertoChange,
  onAbierto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onAbierto: (expediente: ExpedienteAduanal) => void;
}) {
  const embarques = useLista(repoEmbarques);
  const expedientes = useLista(repoExpedientes);
  const form = useForm<AltaExpedienteFormulario>({
    resolver: zodResolver(esquemaAltaExpediente),
    defaultValues: VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset(VACIO);
  }, [abierto, form]);

  const mutacion = useMutacion({
    ejecutar: abrirExpediente,
    exito: (expediente) => `Se abrió el expediente ${expediente.referencia}.`,
  });

  async function enviar(valores: AltaExpedienteFormulario) {
    const resultado = await mutacion.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onAbierto(resultado.salida);
    }
  }

  const error = embarques.error ?? expedientes.error;
  const listos = !embarques.cargando && !expedientes.cargando && !error;
  const conExpediente = new Set(expedientes.datos.map((x) => x.embarqueId));
  const opciones = listos
    ? embarques.datos
        .filter((e) => e.estado !== "CERRADO" && !conExpediente.has(e.id))
        .sort((a, b) => b.referencia.localeCompare(a.referencia))
        .map((e) => ({
          valor: e.id,
          etiqueta: e.referencia,
          descripcion: `${e.mercancia} · ${ETIQUETA_ESTADO_EMBARQUE[e.estado]}`,
        }))
    : [];
  const motivoEmbarque = error
    ? "No se pudieron cargar los embarques."
    : !listos
      ? "Cargando los embarques…"
      : opciones.length === 0
        ? "Todos los embarques abiertos ya tienen expediente."
        : undefined;

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Abrir expediente</DialogTitle>
          <DialogDescription>
            Un expediente por embarque, con el checklist de siete documentos hasta su
            liberación.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Embarque"
            htmlFor="expediente-embarque"
            requerido
            error={errors.embarqueId?.message}
            ayuda={
              motivoEmbarque ? (
                <MotivoDeshabilitado id={ID_MOTIVO_EMBARQUE} motivo={motivoEmbarque} />
              ) : undefined
            }
          >
            <Controller
              control={form.control}
              name="embarqueId"
              render={({ field }) => (
                <SelectorBuscable
                  id="expediente-embarque"
                  opciones={opciones}
                  valor={field.value || undefined}
                  marcador="Elige el embarque"
                  disabled={motivoEmbarque !== undefined}
                  aria-invalid={errors.embarqueId ? true : undefined}
                  onChange={field.onChange}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Agente aduanal"
            htmlFor="expediente-agente"
            requerido
            error={errors.agenteAduanal?.message}
          >
            <Input
              id="expediente-agente"
              autoComplete="off"
              aria-invalid={errors.agenteAduanal ? true : undefined}
              {...form.register("agenteAduanal")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={mutacion.pendiente}
            textoGuardar="Abrir expediente"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
