import { HojaDocumento } from "@/components/shared";
import type { ContratoRenta, Local } from "@/modulos/inmuebles";
import { formatFecha } from "@/nucleo/formato";

import type { Plaza } from "../../dominio/tipos";
import {
  MACHOTE_ARRENDAMIENTO,
  pintarMachote,
  valoresDelMachote,
  type Segmento,
} from "../dominio/machote";

/** Texto pintado: las variables sin valor quedan resaltadas para corregirlas antes de firmar. */
function Texto({ segmentos }: { segmentos: readonly Segmento[] }) {
  return (
    <>
      {segmentos.map((segmento, i) =>
        segmento.faltante ? (
          <mark
            key={i}
            className="rounded-sm bg-atencion-sutil px-0.5 font-mono text-texto"
            title="Dato sin capturar"
          >
            {segmento.texto}
          </mark>
        ) : (
          <span key={i}>{segmento.texto}</span>
        ),
      )}
    </>
  );
}

/**
 * El machote del contrato pintado dentro de la hoja imprimible (decisión 13):
 * nueve cláusulas con el arrendador, el arrendatario y los términos.
 */
export function ContratoImprimible({
  contrato,
  local,
  plaza,
  arrendatario,
  arrendador,
}: {
  contrato: ContratoRenta;
  local: Local;
  plaza: Plaza;
  arrendatario?: { nombre: string; rfc: string };
  arrendador?: { razonSocial: string; rfc: string };
}) {
  const pintado = pintarMachote(
    MACHOTE_ARRENDAMIENTO,
    valoresDelMachote({ contrato, local, plaza, arrendatario, arrendador }),
  );
  return (
    <HojaDocumento
      titulo={pintado.titulo}
      subtitulo={
        arrendador ? `${arrendador.razonSocial} · RFC ${arrendador.rfc}` : undefined
      }
      meta={[
        { etiqueta: "Folio", valor: <span className="font-mono">{contrato.folio}</span> },
        { etiqueta: "Local", valor: `${local.codigo} · ${plaza.nombre}` },
        {
          etiqueta: "Vigencia",
          valor: `${formatFecha(contrato.inicio)} a ${formatFecha(contrato.fin)}`,
        },
      ]}
      pie={
        pintado.faltantes.length > 0 ? (
          <span className="font-medium text-atencion">
            Faltan datos: {pintado.faltantes.join(", ")}. Captúralos antes de firmar.
          </span>
        ) : (
          "Machote de demostración: no sustituye la revisión de un abogado."
        )
      }
    >
      <div className="flex flex-col gap-4 leading-relaxed">
        <p>
          <Texto segmentos={pintado.proemio} />
        </p>
        <ol className="flex flex-col gap-3">
          {pintado.clausulas.map((clausula) => (
            <li key={clausula.ordinal}>
              <p className="font-semibold">
                {clausula.ordinal}. {clausula.titulo}
              </p>
              <p>
                <Texto segmentos={clausula.segmentos} />
              </p>
            </li>
          ))}
        </ol>
        <div className="mt-10 grid gap-10 sm:grid-cols-2">
          {pintado.firmas.map((firma) => (
            <div
              key={firma.rol}
              className="border-t border-borde-fuerte pt-2 text-center"
            >
              <p className="font-medium">
                <Texto segmentos={firma.nombre} />
              </p>
              <p className="text-texto-secundario">{firma.rol}</p>
            </div>
          ))}
        </div>
      </div>
    </HojaDocumento>
  );
}
