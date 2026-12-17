"use client";

import { useId } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  CampoFormulario,
  CampoMoneda,
  MotivoDeshabilitado,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TIPO_DE_CAMBIO_POR_OMISION } from "@/modulos/ventas";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { puedeAbrirCaja } from "../dominio/caja";
import type { Caja, SesionDeCaja } from "../dominio/tipos";
import { abrirCaja } from "../datos/servicios-caja";
import { esquemaApertura, type AperturaFormulario } from "./esquemas";

/**
 * Una caja con su estado y, si está cerrada, el bloque de apertura (fecha,
 * fondo inicial y paridad cambiaria). Si no se puede abrir, el motivo queda a
 * la vista.
 */
export function AperturaDeCaja({
  caja,
  sesiones,
  usuarioId,
  nombreDe,
  hoy,
}: {
  caja: Caja;
  /** Las sesiones de la sucursal, para saber quién la tiene abierta. */
  sesiones: readonly SesionDeCaja[];
  usuarioId: string;
  nombreDe: (usuarioId: string) => string;
  hoy: FechaISO;
}) {
  const idMotivo = useId();
  const abierta = sesiones.find((s) => s.cajaId === caja.id && s.estado === "ABIERTA");
  const ultima = sesiones
    .filter((s) => s.cajaId === caja.id)
    .sort((a, b) => b.abiertaEn.localeCompare(a.abiertaEn))[0];
  const validacion = puedeAbrirCaja(caja, sesiones, usuarioId);
  const form = useForm<AperturaFormulario>({
    resolver: zodResolver(esquemaApertura),
    defaultValues: {
      fondoInicial: ultima?.fondoInicial ?? Number.NaN,
      tipoCambio: ultima?.tipoCambio ?? TIPO_DE_CAMBIO_POR_OMISION,
    },
  });
  const { errors } = form.formState;

  const abrir = useMutacion({
    ejecutar: (valores: AperturaFormulario) => abrirCaja({ cajaId: caja.id, ...valores }),
    exito: (sesion) =>
      `${caja.nombre} abierta con ${formatMoneda(sesion.fondoInicial)} de fondo.`,
  });

  return (
    <SectionCard
      titulo={caja.nombre}
      extra={
        <StatusChip
          tono={abierta ? "verde" : "neutro"}
          etiqueta={abierta ? "Abierta" : "Cerrada"}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-texto-secundario">
          {abierta
            ? `Abierta por ${nombreDe(abierta.cajeroId)} con ${formatMoneda(abierta.fondoInicial)} de fondo.`
            : caja.usuarioId
              ? `Asignada a ${nombreDe(caja.usuarioId)}.`
              : "Sin persona asignada."}
        </p>
        {abierta && !validacion.valido ? (
          <SoloConPermiso permiso="punto-de-venta.caja.operar">
            <div className="flex flex-col items-start gap-1.5">
              <Button disabled aria-describedby={idMotivo}>
                Abrir caja
              </Button>
              <MotivoDeshabilitado id={idMotivo} motivo={validacion.motivo} />
            </div>
          </SoloConPermiso>
        ) : (
          <SoloConPermiso
            permiso="punto-de-venta.caja.operar"
            alterno={
              <p className="text-sm text-texto-secundario">
                Tu rol solo consulta las cajas.
              </p>
            }
          >
            <form
              onSubmit={form.handleSubmit(async (valores) => {
                await abrir.ejecutar(valores);
              })}
              noValidate
              className="grid gap-4 sm:grid-cols-3"
            >
              <CampoFormulario etiqueta="Fecha" htmlFor={`${caja.id}-fecha`}>
                <Input id={`${caja.id}-fecha`} value={formatFecha(hoy)} readOnly />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Fondo inicial"
                htmlFor={`${caja.id}-fondo`}
                requerido
                error={errors.fondoInicial?.message}
              >
                <Controller
                  control={form.control}
                  name="fondoInicial"
                  render={({ field }) => (
                    <CampoMoneda
                      id={`${caja.id}-fondo`}
                      valor={Number.isFinite(field.value) ? field.value : undefined}
                      onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                    />
                  )}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Paridad cambiaria"
                htmlFor={`${caja.id}-paridad`}
                requerido
                error={errors.tipoCambio?.message}
                ayuda="Pesos por dólar."
              >
                <Input
                  id={`${caja.id}-paridad`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.0001"
                  aria-invalid={errors.tipoCambio ? true : undefined}
                  {...form.register("tipoCambio", { valueAsNumber: true })}
                />
              </CampoFormulario>
              <div className="flex flex-col items-start gap-1.5 sm:col-span-3">
                <Button
                  type="submit"
                  disabled={!validacion.valido || abrir.pendiente}
                  aria-describedby={validacion.valido ? undefined : idMotivo}
                >
                  Abrir caja
                </Button>
                {validacion.valido ? null : (
                  <MotivoDeshabilitado id={idMotivo} motivo={validacion.motivo} />
                )}
              </div>
            </form>
          </SoloConPermiso>
        )}
      </div>
    </SectionCard>
  );
}
