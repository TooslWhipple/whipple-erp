"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  GaleriaEvidencia,
  MotivoDeshabilitado,
  StatusChip,
  Timeline,
  type EventoTimeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { EnlacesAccesibles } from "../../comun/piezas";
import {
  agregarEvidenciaDeEtapa,
  avanzarEtapa,
  quitarEvidenciaDeEtapa,
} from "../datos/servicios";
import { enlaceDeEtapa } from "../dominio/expedientes";
import {
  ACCION_DE_AVANCE,
  ETIQUETA_ESTADO_DE_ETAPA,
  ETIQUETA_ETAPA_DE_SERVICIO,
  TONO_ESTADO_DE_ETAPA,
  errorAlAvanzar,
  estadoVisibleDeEtapa,
  etapaActual,
  etapaDeServicio,
} from "../dominio/servicios";
import type { EtapaDeServicio, ServicioContratado } from "../dominio/tipos";

const esquemaAvance = z.object({
  nota: z.string().trim().max(200, "Usa una nota de hasta 200 caracteres."),
});

type AvanceFormulario = z.infer<typeof esquemaAvance>;

/**
 * Avanzar la etapa actual: una nota opcional y el botón «Iniciar» o
 * «Completar». Si no se puede, el botón queda desactivado con el motivo de
 * `errorAlAvanzar` a la vista.
 */
function AvanceDeEtapa({
  servicio,
  etapa,
}: {
  servicio: ServicioContratado;
  etapa: EtapaDeServicio;
}) {
  const form = useForm<AvanceFormulario>({
    resolver: zodResolver(esquemaAvance),
    defaultValues: { nota: "" },
  });
  const avanzar = useMutacion({
    ejecutar: (valores: AvanceFormulario) =>
      avanzarEtapa(servicio.id, etapa.etapa, valores.nota),
    exito: (actualizado) =>
      `${ETIQUETA_ETAPA_DE_SERVICIO[etapa.etapa]}: ${ETIQUETA_ESTADO_DE_ETAPA[etapaDeServicio(actualizado, etapa.etapa).estado].toLowerCase()}.`,
  });
  const motivo = errorAlAvanzar(servicio, etapa.etapa);
  const idNota = `nota-${servicio.id}-${etapa.etapa}`;
  const idMotivo = `${idNota}-motivo`;
  const accion =
    etapa.estado === "PENDIENTE" ? ACCION_DE_AVANCE.PENDIENTE : ACCION_DE_AVANCE.EN_CURSO;

  async function enviar(valores: AvanceFormulario) {
    const resultado = await avanzar.ejecutar(valores);
    if (resultado.ok) form.reset({ nota: "" });
  }

  const { errors } = form.formState;
  return (
    <form
      onSubmit={form.handleSubmit(enviar)}
      noValidate
      className="flex flex-col gap-1.5"
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <Input
            id={idNota}
            aria-label={`Nota de ${ETIQUETA_ETAPA_DE_SERVICIO[etapa.etapa]}`}
            placeholder="Nota (opcional)"
            aria-invalid={errors.nota ? true : undefined}
            {...form.register("nota")}
          />
          {errors.nota?.message ? (
            <p className="text-xs text-peligro">{errors.nota.message}</p>
          ) : null}
        </div>
        <Button
          type="submit"
          disabled={motivo !== null || avanzar.pendiente}
          aria-describedby={motivo ? idMotivo : undefined}
        >
          {accion}
        </Button>
      </div>
      {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
    </form>
  );
}

/** Lo que va bajo cada etapa: estado, enlace al módulo de origen, nota, evidencia y avance. */
function ContenidoDeEtapa({
  servicio,
  etapa,
  hoy,
  editable,
  esActual,
}: {
  servicio: ServicioContratado;
  etapa: EtapaDeServicio;
  hoy: FechaISO;
  editable: boolean;
  esActual: boolean;
}) {
  const estado = estadoVisibleDeEtapa(etapa, hoy);
  const enlace = enlaceDeEtapa(servicio, etapa.etapa);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusChip
          tono={TONO_ESTADO_DE_ETAPA[estado]}
          etiqueta={ETIQUETA_ESTADO_DE_ETAPA[estado]}
        />
        {enlace ? (
          <EnlacesAccesibles enlaces={[{ clave: etapa.etapa, ...enlace }]} />
        ) : null}
      </div>
      {etapa.nota ? (
        <p className="text-sm break-words text-texto-secundario">{etapa.nota}</p>
      ) : null}
      <GaleriaEvidencia
        adjuntos={etapa.evidencia}
        vacio="Sin evidencia."
        {...(editable
          ? {
              onAgregar: async (adjunto) => {
                await agregarEvidenciaDeEtapa(servicio.id, etapa.etapa, adjunto);
              },
              onQuitar: async (adjunto) => {
                await quitarEvidenciaDeEtapa(servicio.id, etapa.etapa, adjunto.id);
              },
            }
          : {})}
      />
      {editable && esActual ? <AvanceDeEtapa servicio={servicio} etapa={etapa} /> : null}
    </div>
  );
}

/** El detalle de fechas de una etapa: plan y, si ya se completó, real. */
function fechasDeEtapa(etapa: EtapaDeServicio): string {
  const plan = `Plan: ${formatFecha(etapa.fechaPlan)}`;
  return etapa.fechaReal ? `${plan} · Real: ${formatFecha(etapa.fechaReal)}` : plan;
}

/**
 * Las seis etapas del expediente (decisión 13), cada una con su estado, sus
 * fechas, su nota, su evidencia y el enlace a su módulo de origen. Con
 * `editable`, se captura evidencia y se avanza la etapa actual.
 */
export function LineaDeTiempoDeServicio({
  servicio,
  hoy,
  editable,
}: {
  servicio: ServicioContratado;
  hoy: FechaISO;
  editable: boolean;
}) {
  const actual = etapaActual(servicio, hoy)?.etapa.etapa;
  const eventos: EventoTimeline[] = servicio.etapas.map((etapa) => ({
    id: etapa.etapa,
    titulo: ETIQUETA_ETAPA_DE_SERVICIO[etapa.etapa],
    detalle: fechasDeEtapa(etapa),
    tono: TONO_ESTADO_DE_ETAPA[estadoVisibleDeEtapa(etapa, hoy)],
    contenido: (
      <ContenidoDeEtapa
        servicio={servicio}
        etapa={etapa}
        hoy={hoy}
        editable={editable}
        esActual={etapa.etapa === actual}
      />
    ),
  }));
  return <Timeline eventos={eventos} />;
}
