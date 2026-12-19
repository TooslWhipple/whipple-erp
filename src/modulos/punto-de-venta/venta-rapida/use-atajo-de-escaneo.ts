"use client";

import { useEffect } from "react";

import { esAtajoDeEscaneo } from "../dominio/carrito";

function esCampoDeTexto(objetivo: EventTarget | null): boolean {
  return (
    objetivo instanceof HTMLElement &&
    (objetivo.isContentEditable ||
      objetivo instanceof HTMLInputElement ||
      objetivo instanceof HTMLTextAreaElement ||
      objetivo instanceof HTMLSelectElement)
  );
}

/** La tecla `E` fuera de un campo de texto prende el modo escaneo (decisión 14 del sub-plan 14). */
export function useAtajoDeEscaneo(onActivar: () => void): void {
  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      const atajo = esAtajoDeEscaneo(
        evento.key,
        { ctrl: evento.ctrlKey, meta: evento.metaKey, alt: evento.altKey },
        esCampoDeTexto(evento.target),
      );
      if (atajo) {
        evento.preventDefault();
        onActivar();
      }
    }
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [onActivar]);
}
