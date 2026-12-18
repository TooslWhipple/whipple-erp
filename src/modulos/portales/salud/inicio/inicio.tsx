"use client";

import Link from "next/link";
import { CalendarPlus } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { ahora } from "@/nucleo/fechas";
import { formatFechaLarga, formatPorcentaje } from "@/nucleo/formato";

import { TarjetaDelPortal, TituloDeSeccion } from "../../cliente/comun/piezas";
import { MarcoDeLaAppDeSalud } from "../comun/piezas";
import { useAppDeSalud } from "../comun/use-app-de-salud";
import { useRegistrarToma } from "../comun/use-registrar-toma";
import { avisoDeCita, proximaCita } from "../dominio/citas";
import { adherencia, nivelDeAdherencia, tomasDeHoy } from "../dominio/tratamiento";

/**
 * «Mi salud» (decisión 2 del sub-plan 20b): la próxima cita con su aviso, las
 * tomas de hoy con «Registrar toma» y la adherencia de los últimos 7 días.
 */
export function PantallaMiSalud() {
  const app = useAppDeSalud();
  const registrar = useRegistrarToma();

  return (
    <MarcoDeLaAppDeSalud
      app={app}
      titulo="Mi salud"
      descripcion="Tu próxima cita, tus tomas de hoy y tu adherencia."
    >
      {(datos) => {
        const proxima = proximaCita(datos.citas, ahora());
        const medico = proxima
          ? datos.medicos.find((m) => m.id === proxima.medicoId)
          : undefined;
        const aviso = proxima ? avisoDeCita(proxima, datos.paciente, app.hoy) : undefined;
        const tomas = tomasDeHoy(datos.indicaciones, datos.tomas, app.hoy);
        const fraccion = adherencia(datos.indicaciones, datos.tomas, app.hoy);
        const nivel = nivelDeAdherencia(fraccion);
        return (
          <>
            <p className="text-base font-semibold">{`Hola, ${datos.paciente.nombre}`}</p>

            <TituloDeSeccion>Próxima cita</TituloDeSeccion>
            {proxima ? (
              <TarjetaDelPortal>
                <span className="block font-medium">{medico?.nombre ?? "Tu médico"}</span>
                <span className="block text-xs text-texto-secundario">
                  {medico
                    ? `${medico.especialidad} · ${medico.consultorio}`
                    : proxima.motivo}
                </span>
                <p className="tabular-nums">
                  {`${formatFechaLarga(proxima.fecha)} · ${proxima.hora}`}
                </p>
                {aviso ? <p className="text-xs text-texto-secundario">{aviso}</p> : null}
              </TarjetaDelPortal>
            ) : (
              <EmptyState
                icono={CalendarPlus}
                titulo="No tienes citas próximas"
                descripcion="Agenda una cita con tu médico."
                accion={
                  <Link
                    href="/portales/salud/citas"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Ir a Mis citas
                  </Link>
                }
              />
            )}

            <TituloDeSeccion>Tomas de hoy</TituloDeSeccion>
            {tomas.length === 0 ? (
              <p className="text-xs text-texto-secundario">
                Hoy no tienes tomas pendientes.
              </p>
            ) : (
              <ul className="space-y-2">
                {tomas.map((toma) => (
                  <li key={`${toma.indicacion.id}-${toma.hora}`}>
                    <TarjetaDelPortal>
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {toma.indicacion.medicamento}
                          </span>
                          <span className="block text-xs text-texto-secundario">
                            {`${toma.indicacion.dosis} · ${toma.hora}`}
                          </span>
                        </span>
                        {toma.registrada ? (
                          <StatusChip tono="verde" etiqueta="Tomada" />
                        ) : (
                          <SoloConPermiso permiso="portales.salud-tratamiento.registrar">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={registrar.pendiente}
                              onClick={() =>
                                void registrar.ejecutar({
                                  pacienteId: datos.paciente.id,
                                  indicacionId: toma.indicacion.id,
                                  hora: toma.hora,
                                })
                              }
                            >
                              Registrar toma
                            </Button>
                          </SoloConPermiso>
                        )}
                      </div>
                    </TarjetaDelPortal>
                  </li>
                ))}
              </ul>
            )}

            <TituloDeSeccion>Adherencia de 7 días</TituloDeSeccion>
            <TarjetaDelPortal>
              {fraccion === null || nivel === null ? (
                <p className="text-xs text-texto-secundario">
                  Aún no hay tomas que medir
                </p>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <BarraProgreso
                    valor={fraccion}
                    tono={nivel}
                    etiqueta="Adherencia de 7 días"
                  />
                  <StatusChip tono={nivel} etiqueta={formatPorcentaje(fraccion, 0)} />
                </div>
              )}
            </TarjetaDelPortal>
          </>
        );
      }}
    </MarcoDeLaAppDeSalud>
  );
}
