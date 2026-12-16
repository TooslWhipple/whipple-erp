"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";

import {
  errorDeMontoAprobado,
  limitesDeLinea,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import { aceptarSolicitud, rechazarSolicitud } from "../datos/servicios-solicitudes";
import {
  esquemaAceptar,
  esquemaRechazar,
  type AceptarFormulario,
  type RechazarFormulario,
} from "./esquemas";

export type Resolucion = "ACEPTAR" | "RECHAZAR";

/**
 * Resolver una solicitud pendiente: aceptar pide el monto (con la línea
 * sugerida de partida y los límites a la vista); rechazar pide el motivo.
 */
export function DialogoResolver({
  resolucion,
  onCerrar,
  solicitud,
}: {
  resolucion: Resolucion | null;
  onCerrar: () => void;
  solicitud: SolicitudDeCredito;
}) {
  return (
    <Dialog open={resolucion !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent ancho="sm">
        {resolucion === "ACEPTAR" ? (
          <FormularioAceptar solicitud={solicitud} onCerrar={onCerrar} />
        ) : resolucion === "RECHAZAR" ? (
          <FormularioRechazar solicitud={solicitud} onCerrar={onCerrar} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormularioAceptar({
  solicitud,
  onCerrar,
}: {
  solicitud: SolicitudDeCredito;
  onCerrar: () => void;
}) {
  const sugerida = solicitud.lineaSugerida ?? limitesDeLinea.minimo;
  const form = useForm<AceptarFormulario>({
    resolver: zodResolver(esquemaAceptar),
    defaultValues: { monto: sugerida },
  });
  const { errors } = form.formState;

  useEffect(() => {
    form.reset({ monto: sugerida });
  }, [form, sugerida]);

  const aceptar = useMutacion({
    ejecutar: (valores: AceptarFormulario) =>
      aceptarSolicitud(solicitud.id, valores.monto),
    exito: (aceptada) =>
      `Solicitud ${aceptada.folio} aceptada: línea de ${formatMoneda(aceptada.montoAprobado ?? 0)}.`,
  });

  async function enviar(valores: AceptarFormulario) {
    const error = errorDeMontoAprobado(valores.monto);
    if (error) {
      form.setError("monto", { message: error });
      return;
    }
    const resultado = await aceptar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Aceptar {solicitud.folio}</DialogTitle>
        <DialogDescription>
          {solicitud.tipo === "NUEVO"
            ? "Se da de alta al cliente en Catálogos y se crea su línea."
            : "Se fija la línea del cliente con el monto aprobado."}{" "}
          Plazo: {solicitud.plazoSugerido ?? 0} días.
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={form.handleSubmit(enviar)}
        noValidate
        className="flex flex-col gap-4"
      >
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-superficie-hundida px-3 py-2 text-sm">
          <dt className="text-texto-secundario">Línea sugerida</dt>
          <dd>
            <MoneyAmount valor={solicitud.lineaSugerida ?? 0} className="font-medium" />
          </dd>
          <dt className="text-texto-secundario">Mínimo y máximo</dt>
          <dd>
            {formatMoneda(limitesDeLinea.minimo)} a {formatMoneda(limitesDeLinea.maximo)}
          </dd>
        </dl>
        <CampoFormulario
          etiqueta="Monto aprobado"
          htmlFor="aceptar-monto"
          requerido
          error={errors.monto?.message}
        >
          <Controller
            control={form.control}
            name="monto"
            render={({ field, fieldState }) => (
              <CampoMoneda
                id="aceptar-monto"
                valor={Number.isFinite(field.value) ? field.value : undefined}
                onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                aria-invalid={fieldState.error ? true : undefined}
              />
            )}
          />
        </CampoFormulario>
        <AccionesFormulario
          onCancelar={onCerrar}
          pendiente={aceptar.pendiente}
          textoGuardar="Aceptar solicitud"
        />
      </form>
    </>
  );
}

function FormularioRechazar({
  solicitud,
  onCerrar,
}: {
  solicitud: SolicitudDeCredito;
  onCerrar: () => void;
}) {
  const form = useForm<RechazarFormulario>({
    resolver: zodResolver(esquemaRechazar),
    defaultValues: { motivo: "" },
  });
  const { errors } = form.formState;

  const rechazar = useMutacion({
    ejecutar: (valores: RechazarFormulario) =>
      rechazarSolicitud(solicitud.id, valores.motivo),
    exito: (rechazada) => `Solicitud ${rechazada.folio} rechazada.`,
  });

  async function enviar(valores: RechazarFormulario) {
    const resultado = await rechazar.ejecutar(valores);
    if (resultado.ok) onCerrar();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Rechazar {solicitud.folio}</DialogTitle>
        <DialogDescription>El solicitante no recibe línea de crédito.</DialogDescription>
      </DialogHeader>
      <form
        onSubmit={form.handleSubmit(enviar)}
        noValidate
        className="flex flex-col gap-4"
      >
        <CampoFormulario
          etiqueta="Motivo"
          htmlFor="rechazar-motivo"
          requerido
          error={errors.motivo?.message}
        >
          <Textarea
            id="rechazar-motivo"
            placeholder="Por qué se rechaza: score bajo, atrasos, expediente incompleto…"
            {...form.register("motivo")}
          />
        </CampoFormulario>
        <AccionesFormulario
          onCancelar={onCerrar}
          pendiente={rechazar.pendiente}
          textoGuardar="Rechazar solicitud"
        />
      </form>
    </>
  );
}
