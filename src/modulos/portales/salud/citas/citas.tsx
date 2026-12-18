"use client";

import { useState } from "react";
import { CalendarX2, Plus } from "lucide-react";

import {
  DialogoConfirmar,
  EmptyState,
  MotivoDeshabilitado,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { ahora } from "@/nucleo/fechas";
import { formatFechaLarga } from "@/nucleo/formato";

import { TarjetaDelPortal, TituloDeSeccion } from "../../cliente/comun/piezas";
import { MarcoDeLaAppDeSalud } from "../comun/piezas";
import { useAppDeSalud } from "../comun/use-app-de-salud";
import { cancelarCita } from "../datos/servicios";
import {
  ETIQUETA_ESTADO_CITA,
  TONO_ESTADO_CITA,
  estadoVisibleDeCita,
  motivoParaNoCancelar,
} from "../dominio/citas";
import type { CitaMedica, DatosDeSalud } from "../dominio/tipos";
import { DialogoAgendar } from "./agendar";

const PERMISO_AGENDAR = "portales.salud-citas.agendar";

function TarjetaDeCita({
  cita,
  datos,
  onCancelar,
}: {
  cita: CitaMedica;
  datos: DatosDeSalud;
  onCancelar?: (cita: CitaMedica) => void;
}) {
  const medico = datos.medicos.find((m) => m.id === cita.medicoId);
  const estado = estadoVisibleDeCita(cita, ahora());
  const motivo = onCancelar ? motivoParaNoCancelar(cita, ahora()) : undefined;
  return (
    <TarjetaDelPortal>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-medium">{medico?.nombre ?? "Tu médico"}</span>
          <span className="block text-xs text-texto-secundario">
            {medico ? `${medico.especialidad} · ${medico.consultorio}` : ""}
          </span>
        </span>
        <StatusChip
          tono={TONO_ESTADO_CITA[estado]}
          etiqueta={ETIQUETA_ESTADO_CITA[estado]}
        />
      </div>
      <p className="tabular-nums">{`${formatFechaLarga(cita.fecha)} · ${cita.hora}`}</p>
      <p className="text-xs text-texto-secundario">{cita.motivo}</p>
      {onCancelar ? (
        <SoloConPermiso permiso={PERMISO_AGENDAR}>
          <div className="grid gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={motivo !== undefined}
              aria-describedby={motivo ? `motivo-cancelar-${cita.id}` : undefined}
              onClick={() => onCancelar(cita)}
            >
              Cancelar
            </Button>
            {motivo ? (
              <MotivoDeshabilitado id={`motivo-cancelar-${cita.id}`} motivo={motivo} />
            ) : null}
          </div>
        </SoloConPermiso>
      ) : null}
    </TarjetaDelPortal>
  );
}

/**
 * «Mis citas» (decisión 2 del sub-plan 20b): las próximas y las pasadas con su
 * estado, «Agendar cita» y «Cancelar» con la regla de 24 horas visible.
 */
export function PantallaMisCitas() {
  const app = useAppDeSalud();
  const [agendando, setAgendando] = useState(false);
  const [cancelando, setCancelando] = useState<CitaMedica | null>(null);
  const cancelar = useMutacion({
    ejecutar: ({ pacienteId, citaId }: { pacienteId: string; citaId: string }) =>
      cancelarCita(pacienteId, citaId),
    exito: "Cita cancelada.",
  });

  return (
    <MarcoDeLaAppDeSalud
      app={app}
      titulo="Mis citas"
      descripcion="Agenda, revisa y cancela tus citas."
    >
      {(datos) => {
        const momento = ahora();
        const esProxima = (c: CitaMedica) =>
          estadoVisibleDeCita(c, momento) === "PROGRAMADA";
        const proximas = datos.citas
          .filter(esProxima)
          .toSorted(
            (a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora),
          );
        const pasadas = datos.citas
          .filter((c) => !esProxima(c))
          .toSorted(
            (a, b) => b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora),
          );
        return (
          <>
            <SoloConPermiso permiso={PERMISO_AGENDAR}>
              <Button onClick={() => setAgendando(true)}>
                <Plus aria-hidden className="size-4" />
                Agendar cita
              </Button>
            </SoloConPermiso>

            <TituloDeSeccion>Próximas</TituloDeSeccion>
            {proximas.length === 0 ? (
              <EmptyState
                icono={CalendarX2}
                titulo="No tienes citas próximas"
                descripcion="Las citas que agendes aparecen aquí."
              />
            ) : (
              <ul className="space-y-2">
                {proximas.map((cita) => (
                  <li key={cita.id}>
                    <TarjetaDeCita cita={cita} datos={datos} onCancelar={setCancelando} />
                  </li>
                ))}
              </ul>
            )}

            <TituloDeSeccion>Pasadas</TituloDeSeccion>
            {pasadas.length === 0 ? (
              <p className="text-xs text-texto-secundario">
                Aún no tienes citas pasadas.
              </p>
            ) : (
              <ul className="space-y-2">
                {pasadas.map((cita) => (
                  <li key={cita.id}>
                    <TarjetaDeCita cita={cita} datos={datos} />
                  </li>
                ))}
              </ul>
            )}

            {agendando ? (
              <DialogoAgendar
                datos={datos}
                hoy={app.hoy}
                onCerrar={() => setAgendando(false)}
              />
            ) : null}
            {cancelando ? (
              <DialogoConfirmar
                abierto
                onAbiertoChange={(abierto) => {
                  if (!abierto) setCancelando(null);
                }}
                titulo="Cancelar la cita"
                descripcion={`${formatFechaLarga(cancelando.fecha)} a las ${cancelando.hora}. El horario queda libre para otros pacientes.`}
                textoConfirmar="Cancelar cita"
                destructivo
                onConfirmar={async () => {
                  const resultado = await cancelar.ejecutar({
                    pacienteId: datos.paciente.id,
                    citaId: cancelando.id,
                  });
                  if (resultado.ok) setCancelando(null);
                }}
              />
            ) : null}
          </>
        );
      }}
    </MarcoDeLaAppDeSalud>
  );
}
