"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, Send, Sparkles } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  MotivoDeshabilitado,
  SectionCard,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";

import { temasDe, type Intencion, type RespuestaDelCopiloto } from "../dominio/motor";
import { TarjetaRespuesta } from "./tarjeta-respuesta";
import { agregarTurno, respuestaA, type Turno } from "./turnos";

/**
 * La conversación de un copiloto (decisión 52): preguntas sugeridas por grupo,
 * un campo libre y los turnos, que viven en memoria. Una sugerida contesta con
 * su propia intención; una escrita pasa por `respuestaA`. Para reiniciarla
 * desde fuera se remonta con otra `key`.
 */
export function Conversacion<C>({
  intenciones,
  contexto,
  cargando,
  error,
  saludo,
  responderLibre,
}: {
  intenciones: readonly Intencion<C>[];
  contexto: C | undefined;
  cargando: boolean;
  error: Error | null;
  saludo: string;
  responderLibre?: (pregunta: string, contexto: C) => RespuestaDelCopiloto | undefined;
}) {
  const clienteConsultas = useQueryClient();
  const id = useId();
  const idMotivo = `${id}-motivo`;
  const [turnos, setTurnos] = useState<readonly Turno[]>([]);
  const [pregunta, setPregunta] = useState("");
  const ultimo = useRef<HTMLLIElement>(null);

  useEffect(() => {
    ultimo.current?.scrollIntoView({ block: "nearest" });
  }, [turnos.length]);

  if (error) {
    return (
      <SectionCard>
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      </SectionCard>
    );
  }

  const sinDatos = cargando || contexto === undefined;
  const motivo = sinDatos
    ? "Cargando datos…"
    : pregunta.trim() === ""
      ? "Escribe una pregunta"
      : undefined;

  const elegir = (intencion: Intencion<C>) => {
    if (cargando || contexto === undefined) return;
    const respuesta = intencion.responder(contexto);
    setTurnos((previos) => agregarTurno(previos, intencion.pregunta, respuesta));
  };

  const enviar = (evento: SubmitEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const texto = pregunta.trim();
    if (cargando || contexto === undefined || texto === "") return;
    const respuesta = respuestaA(texto, intenciones, contexto, responderLibre);
    setTurnos((previos) => agregarTurno(previos, texto, respuesta));
    setPregunta("");
  };

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div
        role="group"
        aria-label="Preguntas sugeridas"
        className="flex min-w-0 gap-2 overflow-x-auto pb-1 lg:hidden"
      >
        {intenciones.map((intencion) => (
          <Button
            key={intencion.id}
            type="button"
            variant="outline"
            size="multilinea"
            disabled={sinDatos}
            aria-describedby={sinDatos ? idMotivo : undefined}
            onClick={() => elegir(intencion)}
          >
            {intencion.pregunta}
          </Button>
        ))}
      </div>

      <SectionCard
        titulo="Conversación"
        extra={
          turnos.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setTurnos([]);
                setPregunta("");
              }}
            >
              <MessageSquarePlus aria-hidden />
              Nueva conversación
            </Button>
          ) : null
        }
      >
        <div className="flex min-w-0 flex-col gap-4">
          <div aria-live="polite">
            {turnos.length === 0 ? (
              <EmptyState
                icono={Sparkles}
                titulo="¿En qué te ayudo?"
                descripcion={saludo}
              />
            ) : (
              <ol className="flex min-w-0 flex-col gap-4">
                {turnos.map((turno, i) => (
                  <li
                    key={turno.id}
                    ref={i === turnos.length - 1 ? ultimo : undefined}
                    className="flex min-w-0 flex-col gap-2"
                  >
                    <p className="max-w-[85%] self-end rounded-lg bg-marca-sutil px-3 py-2 text-sm break-words text-texto">
                      {turno.pregunta}
                    </p>
                    <TarjetaRespuesta respuesta={turno.respuesta} />
                  </li>
                ))}
              </ol>
            )}
          </div>

          <form
            onSubmit={enviar}
            className="flex min-w-0 flex-col gap-1.5 border-t border-borde pt-4"
          >
            <Label htmlFor={`${id}-pregunta`}>Pregunta</Label>
            <div className="flex min-w-0 gap-2">
              <Input
                id={`${id}-pregunta`}
                value={pregunta}
                onChange={(evento) => setPregunta(evento.target.value)}
                placeholder="Escribe tu pregunta"
                autoComplete="off"
              />
              <Button
                type="submit"
                disabled={motivo !== undefined}
                aria-describedby={motivo ? idMotivo : undefined}
              >
                <Send aria-hidden />
                Enviar
              </Button>
            </div>
            {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
          </form>
        </div>
      </SectionCard>

      <aside className="hidden lg:block">
        <SectionCard titulo="Preguntas sugeridas">
          <div className="flex flex-col gap-4">
            {temasDe(intenciones).map((grupo) => (
              <section key={grupo} className="flex flex-col gap-2">
                <h3 className="text-xs font-medium text-texto-secundario">{grupo}</h3>
                {intenciones
                  .filter((intencion) => intencion.grupo === grupo)
                  .map((intencion) => (
                    <Button
                      key={intencion.id}
                      type="button"
                      variant="outline"
                      size="multilinea"
                      disabled={sinDatos}
                      aria-describedby={sinDatos ? idMotivo : undefined}
                      onClick={() => elegir(intencion)}
                    >
                      {intencion.pregunta}
                    </Button>
                  ))}
              </section>
            ))}
          </div>
        </SectionCard>
      </aside>
    </div>
  );
}
