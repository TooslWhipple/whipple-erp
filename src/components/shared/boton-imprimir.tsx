"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Imprime la página; no sale en la impresión. */
export function BotonImprimir({ etiqueta = "Imprimir" }: { etiqueta?: string }) {
  return (
    <Button variant="outline" data-no-imprimir onClick={() => window.print()}>
      <Printer aria-hidden />
      {etiqueta}
    </Button>
  );
}
