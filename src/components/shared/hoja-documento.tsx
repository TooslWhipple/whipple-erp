"use client";

import type { ReactNode } from "react";
import Image from "next/image";

import { useConfiguracion } from "@/nucleo/modulos/configuracion";

/**
 * Documento imprimible (cotización, factura, orden, reporte): hoja centrada de
 * ancho de lectura con encabezado de la empresa, datos del documento, cuerpo y pie.
 */
export function HojaDocumento({
  titulo,
  subtitulo,
  meta,
  children,
  pie,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  meta?: readonly { etiqueta: string; valor: ReactNode }[];
  children: ReactNode;
  pie?: ReactNode;
}) {
  const { marca } = useConfiguracion();
  return (
    <article
      data-hoja-documento
      className="mx-auto w-full max-w-[816px] rounded-lg border border-borde bg-superficie p-10 text-sm text-texto max-lg:p-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-borde pb-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            {marca.logo ? (
              <Image
                src={marca.logo}
                alt=""
                width={128}
                height={32}
                unoptimized
                className="h-8 w-auto max-w-32 object-contain"
              />
            ) : null}
            <span className="text-sm font-semibold text-texto">{marca.nombre}</span>
          </div>
          <div className="space-y-0.5">
            <h1 className="text-xl font-semibold tracking-[-0.01em]">{titulo}</h1>
            {subtitulo ? (
              <p className="text-sm text-texto-secundario">{subtitulo}</p>
            ) : null}
          </div>
        </div>
        {meta && meta.length > 0 ? (
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm">
            {meta.map((dato) => (
              <div key={dato.etiqueta} className="contents">
                <dt className="text-texto-secundario">{dato.etiqueta}</dt>
                <dd className="text-right font-medium tabular-nums">{dato.valor}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </header>
      <div className="py-6">{children}</div>
      {pie ? (
        <footer className="border-t border-borde pt-4 text-xs text-texto-secundario">
          {pie}
        </footer>
      ) : null}
    </article>
  );
}
