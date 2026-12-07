import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/**
 * Campo de formulario: etiqueta de 12 px encima del control, asterisco en los
 * requeridos, ayuda en texto terciario y el error debajo en lenguaje llano.
 */
export function CampoFormulario({
  etiqueta,
  htmlFor,
  error,
  ayuda,
  requerido,
  children,
}: {
  etiqueta: string;
  htmlFor: string;
  error?: string;
  ayuda?: ReactNode;
  requerido?: boolean;
  children: ReactNode;
}) {
  const idAyuda = `${htmlFor}-ayuda`;
  const idError = `${htmlFor}-error`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={htmlFor}>
        {etiqueta}
        {requerido ? (
          <span aria-hidden className="text-peligro">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p id={idError} role="alert" className="text-xs text-peligro">
          {error}
        </p>
      ) : ayuda ? (
        <p id={idAyuda} className="text-xs text-texto-terciario">
          {ayuda}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Acciones de un formulario: cancelar y guardar (deshabilitado mientras la
 * escritura está pendiente). Dentro de un diálogo se pinta como su pie fijo.
 */
export function AccionesFormulario({
  onCancelar,
  pendiente,
  textoGuardar = "Guardar",
}: {
  onCancelar: () => void;
  pendiente: boolean;
  textoGuardar?: string;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 in-data-[slot=dialog-content]:sticky in-data-[slot=dialog-content]:-bottom-5 in-data-[slot=dialog-content]:-mx-5 in-data-[slot=dialog-content]:-mb-5 in-data-[slot=dialog-content]:border-t in-data-[slot=dialog-content]:border-borde in-data-[slot=dialog-content]:bg-superficie-elevada in-data-[slot=dialog-content]:px-5 in-data-[slot=dialog-content]:py-3 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" onClick={onCancelar} disabled={pendiente}>
        Cancelar
      </Button>
      <Button type="submit" disabled={pendiente}>
        {pendiente ? "Guardando…" : textoGuardar}
      </Button>
    </div>
  );
}
