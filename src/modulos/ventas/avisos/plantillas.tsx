"use client";

import { useState } from "react";
import { MessageSquareText, Pencil } from "lucide-react";

import { EmptyState, SectionCard, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_EVENTO_DE_AVISO,
  EVENTOS_DE_AVISO,
  VARIABLES_DE_AVISO,
  type PlantillaDeAviso,
} from "../dominio/avisos";
import { repoPlantillasDeAviso } from "../datos/repositorios-comercial";
import { guardarPlantilla } from "../datos/servicios-comercial";
import { vistaPreviaDePlantilla } from "./agregados";

/** Las cinco plantillas, una por evento; quien tiene `ventas.avisos.editar` cambia su texto. */
export function PlantillasDeAviso() {
  const plantillas = useLista(repoPlantillasDeAviso);
  const ordenadas = [...plantillas.datos].sort(
    (a, b) => EVENTOS_DE_AVISO.indexOf(a.evento) - EVENTOS_DE_AVISO.indexOf(b.evento),
  );

  if (plantillas.cargando) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {EVENTOS_DE_AVISO.map((evento) => (
          <Skeleton key={evento} className="h-40 rounded-lg" />
        ))}
      </div>
    );
  }
  if (ordenadas.length === 0) {
    return (
      <EmptyState
        icono={MessageSquareText}
        titulo="No hay plantillas"
        descripcion="Restablece los datos demo para recuperar las plantillas por omisión."
      />
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {ordenadas.map((plantilla) => (
        <TarjetaPlantilla key={plantilla.id} plantilla={plantilla} />
      ))}
    </div>
  );
}

function TarjetaPlantilla({ plantilla }: { plantilla: PlantillaDeAviso }) {
  const puedeEditar = usePermiso("ventas.avisos.editar");
  const [texto, setTexto] = useState<string | null>(null);
  const guardar = useMutacion({
    ejecutar: (cuerpo: string) => guardarPlantilla(plantilla.id, cuerpo),
    exito: `Plantilla «${plantilla.nombre}» guardada.`,
  });
  const editando = texto !== null;
  const cuerpo = texto ?? plantilla.cuerpo;

  return (
    <SectionCard
      titulo={plantilla.nombre}
      extra={
        <StatusChip tono="azul" etiqueta={ETIQUETA_EVENTO_DE_AVISO[plantilla.evento]} />
      }
    >
      <div className="space-y-3 text-sm">
        {editando ? (
          <Textarea
            aria-label={`Texto de la plantilla ${plantilla.nombre}`}
            value={cuerpo}
            onChange={(evento) => setTexto(evento.target.value)}
            className="min-h-28"
          />
        ) : (
          <p className="whitespace-pre-wrap text-texto-secundario">{plantilla.cuerpo}</p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-texto-terciario">Variables:</span>
          {VARIABLES_DE_AVISO[plantilla.evento].map((variable) => (
            <code
              key={variable}
              className="rounded bg-superficie-hundida px-1.5 py-0.5 text-xs text-texto-secundario"
            >
              {`{{${variable}}}`}
            </code>
          ))}
        </div>
        {editando ? (
          <div className="space-y-1">
            <p className="text-xs font-medium text-texto-secundario">
              Vista previa con datos de ejemplo
            </p>
            <p className="rounded-lg border border-borde bg-superficie-hundida p-3 whitespace-pre-wrap">
              {vistaPreviaDePlantilla(plantilla.evento, cuerpo)}
            </p>
          </div>
        ) : null}
        {puedeEditar ? (
          editando ? (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setTexto(null)}>
                Cancelar
              </Button>
              <Button
                disabled={guardar.pendiente}
                onClick={async () => {
                  const resultado = await guardar.ejecutar(cuerpo);
                  if (resultado.ok) setTexto(null);
                }}
              >
                Guardar plantilla
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTexto(plantilla.cuerpo)}
            >
              <Pencil aria-hidden />
              Editar texto
            </Button>
          )
        ) : null}
      </div>
    </SectionCard>
  );
}
