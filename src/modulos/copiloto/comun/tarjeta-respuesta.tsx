"use client";

import Link from "next/link";

import { BarraProgreso, StatusChip } from "@/components/shared";
import { useEsAccesible } from "@/components/layout/use-es-accesible";

import type {
  FilaDeRespuesta,
  FuenteDeRespuesta,
  RespuestaDelCopiloto,
} from "../dominio/motor";
import { nombrarSoluciones } from "../dominio/respuestas";

function Fila({ fila }: { fila: FilaDeRespuesta }) {
  return (
    <li className="flex flex-col gap-1.5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="min-w-0 text-sm break-words text-texto">{fila.etiqueta}</span>
        {fila.tono !== undefined && fila.progreso === undefined ? (
          <StatusChip tono={fila.tono} etiqueta={fila.valor} />
        ) : (
          <span className="min-w-0 text-sm break-words text-texto-secundario tabular-nums">
            {fila.valor}
          </span>
        )}
      </div>
      {fila.progreso !== undefined ? (
        <BarraProgreso
          valor={fila.progreso}
          tono={fila.tono}
          etiqueta={`${fila.etiqueta}: ${fila.valor}`}
        />
      ) : null}
    </li>
  );
}

/** Las pantallas que respaldan la respuesta: con enlace solo si el usuario puede abrirlas. */
function Fuentes({ fuentes }: { fuentes: readonly FuenteDeRespuesta[] }) {
  const esAccesible = useEsAccesible();
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-borde pt-3 text-xs">
      <span className="text-texto-terciario">Sale de</span>
      {fuentes.map((fuente) =>
        esAccesible(fuente.ruta) ? (
          <Link
            key={`${fuente.ruta}|${fuente.etiqueta}`}
            href={fuente.ruta}
            className="min-w-0 font-medium break-words text-marca hover:underline"
          >
            {fuente.etiqueta}
          </Link>
        ) : (
          <span
            key={`${fuente.ruta}|${fuente.etiqueta}`}
            className="min-w-0 break-words text-texto-secundario"
          >
            {fuente.etiqueta}
          </span>
        ),
      )}
    </div>
  );
}

/** Una respuesta del copiloto: título con la cifra, resumen, filas y de dónde sale. */
export function TarjetaRespuesta({ respuesta }: { respuesta: RespuestaDelCopiloto }) {
  const { titulo, resumen, filas, fuentes, faltantes } = respuesta;
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-lg border border-borde bg-superficie p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold break-words text-texto">{titulo}</h3>
        <p className="text-sm break-words text-texto-secundario">{resumen}</p>
      </div>
      {filas.length > 0 ? (
        <ul className="divide-y divide-borde">
          {filas.map((fila, i) => (
            <Fila key={`${i}|${fila.etiqueta}`} fila={fila} />
          ))}
        </ul>
      ) : null}
      {filas.length > 0 && faltantes.length > 0 ? (
        <p className="text-xs text-texto-secundario">
          Para completar la respuesta falta prender {nombrarSoluciones(faltantes)}.
        </p>
      ) : null}
      {fuentes.length > 0 ? <Fuentes fuentes={fuentes} /> : null}
    </article>
  );
}
