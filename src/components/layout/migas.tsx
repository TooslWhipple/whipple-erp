"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { MODULOS } from "@/modulos/registro";

import { migasDe } from "./navegacion";

/** Migas de la barra superior: módulo / pantalla / detalle. */
export function Migas() {
  const migas = migasDe(usePathname(), MODULOS);
  if (migas.length === 0) {
    return null;
  }
  return (
    <nav aria-label="Ubicación" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {migas.map((miga, i) => {
          const ultima = i === migas.length - 1;
          return (
            <li
              key={`${miga.etiqueta}-${i}`}
              className="flex min-w-0 items-center gap-1.5"
            >
              {i > 0 ? (
                <ChevronRight
                  aria-hidden
                  className="size-3.5 shrink-0 text-texto-terciario"
                />
              ) : null}
              {ultima ? (
                <span aria-current="page" className="truncate font-medium text-texto">
                  {miga.etiqueta}
                </span>
              ) : miga.ruta ? (
                <Link
                  href={miga.ruta}
                  className="truncate text-texto-secundario hover:text-texto"
                >
                  {miga.etiqueta}
                </Link>
              ) : (
                <span className="truncate text-texto-secundario">{miga.etiqueta}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
