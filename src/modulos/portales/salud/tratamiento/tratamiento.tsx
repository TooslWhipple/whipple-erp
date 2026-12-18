"use client";

import { Pill } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { sumarDias } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatFechaLarga,
  formatPorcentaje,
} from "@/nucleo/formato";

import { TarjetaDelPortal, TituloDeSeccion } from "../../cliente/comun/piezas";
import { MarcoDeLaAppDeSalud } from "../comun/piezas";
import { useAppDeSalud } from "../comun/use-app-de-salud";
import { useRegistrarToma } from "../comun/use-registrar-toma";
import {
  adherencia,
  nivelDeAdherencia,
  tomasDeHoy,
  vigente,
} from "../dominio/tratamiento";

const DIAS_DE_HISTORIAL = 7;

/**
 * «Mi tratamiento» (decisión 2 del sub-plan 20b): las indicaciones vigentes
 * con su adherencia y «Registrar toma», el historial de los últimos 7 días y,
 * aparte, las terminadas. Las de `desde` futuro no aparecen.
 */
export function PantallaMiTratamiento() {
  const app = useAppDeSalud();
  const registrar = useRegistrarToma();

  return (
    <MarcoDeLaAppDeSalud
      app={app}
      titulo="Mi tratamiento"
      descripcion="Tus indicaciones, tus tomas y tu adherencia."
    >
      {(datos) => {
        const { hoy } = app;
        const vigentes = datos.indicaciones.filter((i) => vigente(i, hoy));
        const terminadas = datos.indicaciones.filter((i) => i.hasta < hoy);
        const pendientes = tomasDeHoy(vigentes, datos.tomas, hoy).filter(
          (t) => !t.registrada,
        );
        const desde = sumarDias(hoy, -DIAS_DE_HISTORIAL);
        const nombreDe = new Map(datos.indicaciones.map((i) => [i.id, i.medicamento]));
        const dias = [
          ...new Set(
            datos.tomas
              .filter((t) => t.fecha >= desde && t.fecha <= hoy)
              .map((t) => t.fecha),
          ),
        ].toSorted((a, b) => b.localeCompare(a));

        return (
          <>
            <TituloDeSeccion>Indicaciones vigentes</TituloDeSeccion>
            {vigentes.length === 0 ? (
              <EmptyState
                icono={Pill}
                titulo="No tienes indicaciones vigentes"
                descripcion="Cuando tu médico te indique un tratamiento, aparece aquí."
              />
            ) : (
              <ul className="space-y-2">
                {vigentes.map((indicacion) => {
                  const fraccion = adherencia([indicacion], datos.tomas, hoy);
                  const nivel = nivelDeAdherencia(fraccion);
                  const siguiente = pendientes.find(
                    (t) => t.indicacion.id === indicacion.id,
                  );
                  return (
                    <li key={indicacion.id}>
                      <TarjetaDelPortal>
                        <span className="block font-medium">
                          {indicacion.medicamento}
                        </span>
                        <span className="block text-xs text-texto-secundario">
                          {`${indicacion.dosis} · cada ${formatCantidad(indicacion.cadaHoras, "hora", "horas")} · hasta el ${formatFecha(indicacion.hasta)}`}
                        </span>
                        {indicacion.nota ? (
                          <span className="block text-xs">{indicacion.nota}</span>
                        ) : null}
                        {fraccion === null || nivel === null ? (
                          <p className="text-xs text-texto-secundario">
                            Aún no hay tomas que medir
                          </p>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <BarraProgreso
                              valor={fraccion}
                              tono={nivel}
                              etiqueta={`Adherencia de ${indicacion.medicamento}`}
                            />
                            <StatusChip
                              tono={nivel}
                              etiqueta={formatPorcentaje(fraccion, 0)}
                            />
                          </div>
                        )}
                        {siguiente ? (
                          <SoloConPermiso permiso="portales.salud-tratamiento.registrar">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={registrar.pendiente}
                              onClick={() =>
                                void registrar.ejecutar({
                                  pacienteId: datos.paciente.id,
                                  indicacionId: indicacion.id,
                                  hora: siguiente.hora,
                                })
                              }
                            >
                              {`Registrar toma de las ${siguiente.hora}`}
                            </Button>
                          </SoloConPermiso>
                        ) : null}
                      </TarjetaDelPortal>
                    </li>
                  );
                })}
              </ul>
            )}

            <TituloDeSeccion>Historial de 7 días</TituloDeSeccion>
            {dias.length === 0 ? (
              <p className="text-xs text-texto-secundario">
                Aún no registras tomas en los últimos 7 días.
              </p>
            ) : (
              dias.map((fecha) => (
                <div key={fecha} className="space-y-1">
                  <p className="text-xs font-medium">{formatFechaLarga(fecha)}</p>
                  <ul className="space-y-1 text-xs text-texto-secundario">
                    {datos.tomas
                      .filter((t) => t.fecha === fecha)
                      .toSorted((a, b) => a.hora.localeCompare(b.hora))
                      .map((toma) => (
                        <li key={toma.id} className="tabular-nums">
                          {`${toma.hora} · ${nombreDe.get(toma.indicacionId) ?? "Medicamento"}`}
                        </li>
                      ))}
                  </ul>
                </div>
              ))
            )}

            {terminadas.length > 0 ? (
              <>
                <TituloDeSeccion>Terminadas</TituloDeSeccion>
                <ul className="space-y-2">
                  {terminadas.map((indicacion) => (
                    <li key={indicacion.id}>
                      <TarjetaDelPortal>
                        <span className="block font-medium">
                          {indicacion.medicamento}
                        </span>
                        <span className="block text-xs text-texto-secundario">
                          {`${indicacion.dosis} · terminó el ${formatFecha(indicacion.hasta)}`}
                        </span>
                      </TarjetaDelPortal>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        );
      }}
    </MarcoDeLaAppDeSalud>
  );
}
