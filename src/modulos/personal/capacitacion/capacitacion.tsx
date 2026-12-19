"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { EstadoError, PageHeader, SegmentedControl } from "@/components/shared";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";

import { VistaCumplimiento } from "./cumplimiento";
import { VistaCursos } from "./cursos";
import { VistaParticipaciones } from "./participaciones";
import { useCapacitacion } from "./use-capacitacion";

type Vista = "CUMPLIMIENTO" | "PARTICIPACIONES" | "CURSOS";

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "CUMPLIMIENTO", etiqueta: "Cumplimiento" },
  { valor: "PARTICIPACIONES", etiqueta: "Participaciones" },
  { valor: "CURSOS", etiqueta: "Cursos y certificaciones" },
];

/**
 * Capacitación (pasos 9 a 11 del sub-plan 16b): el cumplimiento de las
 * participaciones como la captura `p06-2`, la programación y el registro de
 * resultados, y los cursos con la vigencia de sus certificaciones.
 */
export function PantallaCapacitacion() {
  const clienteConsultas = useQueryClient();
  const datos = useCapacitacion();
  const [vista, setVista] = useState<Vista>("CUMPLIMIENTO");

  return (
    <>
      <PageHeader
        titulo="Capacitación"
        descripcion="Cumplimiento de los cursos programados, cursos obligatorios y certificaciones con vigencia."
      />
      <div className="mb-4 max-w-full overflow-x-auto">
        <SegmentedControl<Vista>
          etiqueta="Vista de capacitación"
          opciones={VISTAS}
          valor={vista}
          onChange={setVista}
        />
      </div>
      {datos.error ? (
        <EstadoError
          error={datos.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : vista === "CUMPLIMIENTO" ? (
        <VistaCumplimiento datos={datos} />
      ) : vista === "PARTICIPACIONES" ? (
        <VistaParticipaciones datos={datos} />
      ) : (
        <VistaCursos datos={datos} />
      )}
    </>
  );
}
