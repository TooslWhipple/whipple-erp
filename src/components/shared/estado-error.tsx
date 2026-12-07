"use client";

import { RotateCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Vista con error de carga: explica qué pasó y ofrece reintentar. */
export function EstadoError({
  error,
  onReintentar,
}: {
  error: Error;
  onReintentar?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-peligro-sutil text-peligro">
        <TriangleAlert aria-hidden className="size-4" />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="text-sm font-medium text-texto">No pudimos cargar la información</p>
        <p className="text-sm text-texto-secundario">{error.message}</p>
      </div>
      {onReintentar ? (
        <Button variant="outline" onClick={onReintentar}>
          <RotateCw aria-hidden />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
