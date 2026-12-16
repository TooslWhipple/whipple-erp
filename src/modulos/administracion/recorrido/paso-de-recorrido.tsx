"use client";

import Link from "next/link";
import { ExternalLink, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import { cn } from "@/lib/utils";

import type { PasoVisible } from "./agregados";

/** El id de anclaje de un paso en la página, para «Ir al siguiente paso». */
export function anclaDePaso(clave: string): string {
  return `paso-${clave.replaceAll("/", "-")}`;
}

/**
 * Un paso del recorrido: la pantalla que se abre, con quién, qué hacer y qué
 * decir. La casilla «Visto» lleva el avance del presentador.
 */
export function TarjetaPaso({
  numero,
  visible,
  persona,
  onAlternar,
}: {
  numero: number;
  visible: PasoVisible;
  persona: { nombre: string; cargo: string } | undefined;
  onAlternar: (clave: string) => void;
}) {
  const { paso, clave, pantalla, visto } = visible;
  return (
    <li
      id={anclaDePaso(clave)}
      className={cn(
        "flex scroll-mt-20 gap-3 px-4 py-3",
        visto && "bg-superficie-hundida",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums",
          visto
            ? "border-marca bg-marca text-marca-texto"
            : "border-borde-fuerte text-texto-secundario",
        )}
      >
        {numero}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="text-sm font-semibold text-texto">{pantalla}</h3>
          <span className="text-xs text-texto-terciario">
            {solucionDe(paso.solucion).nombre}
          </span>
          {paso.porValidar ? (
            <Badge variant="outline">Diseño propio, por validar con Allan</Badge>
          ) : null}
        </div>
        {persona ? (
          <p className="flex items-start gap-1.5 text-xs text-texto-secundario">
            <UserRound aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>
              <span className="font-medium text-texto">{persona.nombre}</span> ·{" "}
              {persona.cargo}. Cierra sesión y entra como {persona.nombre}.
            </span>
          </p>
        ) : null}
        <p className="text-sm text-texto">{paso.queHacer}</p>
        <p className="border-l-2 border-marca pl-3 text-sm text-texto-secundario italic">
          «{paso.frase}»
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href={paso.ruta}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ExternalLink aria-hidden />
            Abrir pantalla
          </Link>
          <label className="flex items-center gap-2 text-sm text-texto">
            <Checkbox checked={visto} onCheckedChange={() => onAlternar(clave)} />
            Visto
          </label>
        </div>
      </div>
    </li>
  );
}
