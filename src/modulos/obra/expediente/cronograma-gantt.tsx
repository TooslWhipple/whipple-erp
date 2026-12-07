import { Fragment } from "react";

import { formatFecha } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import type { FilaGantt, TramoGantt, ViewModelGantt } from "./gantt";

const ANCHO_ETIQUETAS = 240;
const ANCHO_POR_MARCA = { SEMANAS: 76, MESES: 96 } as const;

function estilo(tramo: TramoGantt) {
  return { left: `${tramo.inicio * 100}%`, width: `${tramo.ancho * 100}%` };
}

function estadoDe(fila: FilaGantt): string {
  if (fila.terminada) return "Terminada";
  if (fila.atrasada) return "Atrasada";
  return fila.real ? "En curso" : "Por iniciar";
}

/** Tabla equivalente al Gantt para lectores de pantalla. */
function TablaAccesible({ vm }: { vm: ViewModelGantt }) {
  return (
    <table className="sr-only">
      <caption>Cronograma del proyecto por fases</caption>
      <thead>
        <tr>
          <th scope="col">Fase</th>
          <th scope="col">Actividad</th>
          <th scope="col">Inicio planeado</th>
          <th scope="col">Fin planeado</th>
          <th scope="col">Inicio real</th>
          <th scope="col">Fin real</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {vm.grupos.flatMap((grupo) =>
          grupo.filas.map((fila) => (
            <tr key={fila.id}>
              <td>{grupo.etiqueta}</td>
              <th scope="row">{fila.etiqueta}</th>
              <td>{formatFecha(fila.plan.desde)}</td>
              <td>{formatFecha(fila.plan.hasta)}</td>
              <td>{fila.real ? formatFecha(fila.real.desde) : "Sin iniciar"}</td>
              <td>{fila.terminada && fila.real ? formatFecha(fila.real.hasta) : "—"}</td>
              <td>{estadoDe(fila)}</td>
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

/** Líneas verticales de las marcas y la línea de hoy, detrás de las barras. */
function Reticula({ vm }: { vm: ViewModelGantt }) {
  return (
    <>
      {vm.marcas.map((marca) => (
        <span
          key={marca.fecha}
          className="absolute inset-y-0 w-px bg-borde"
          style={{ left: `${marca.posicion * 100}%` }}
        />
      ))}
      <span
        className="absolute inset-y-0 z-[1] w-0.5 -translate-x-1/2 bg-peligro"
        style={{ left: `${vm.hoy * 100}%` }}
      />
    </>
  );
}

/**
 * Gantt propio, sin librería: una fila por actividad con la barra planeada y
 * la real, la línea de hoy y encabezados fijos al desplazar en los dos ejes.
 */
export function CronogramaGantt({ vm }: { vm: ViewModelGantt }) {
  const anchoLinea = Math.max(480, vm.marcas.length * ANCHO_POR_MARCA[vm.escala]);
  return (
    <>
      <TablaAccesible vm={vm} />
      <div aria-hidden className="max-h-[560px] overflow-auto">
        <div
          className="grid"
          style={{
            gridTemplateColumns: `${ANCHO_ETIQUETAS}px minmax(${anchoLinea}px, 1fr)`,
          }}
        >
          <div className="sticky top-0 left-0 z-30 flex h-9 items-center border-r border-b border-borde bg-superficie-hundida px-3 text-xs font-medium text-texto-secundario">
            Actividad
          </div>
          <div className="sticky top-0 z-20 h-9 border-b border-borde bg-superficie-hundida">
            {vm.marcas.map((marca) => (
              <span
                key={marca.fecha}
                className="absolute inset-y-0 border-l border-borde pl-1.5 text-xs leading-9 whitespace-nowrap text-texto-secundario"
                style={{ left: `${marca.posicion * 100}%` }}
              >
                {marca.etiqueta}
              </span>
            ))}
            <span
              className="absolute bottom-0.5 z-[1] -translate-x-1/2 rounded-xs bg-peligro-sutil px-1 text-xs leading-4 font-medium text-peligro"
              style={{ left: `${vm.hoy * 100}%` }}
            >
              Hoy
            </span>
          </div>

          {vm.grupos.map((grupo) => (
            <Fragment key={grupo.fase}>
              <div className="sticky left-0 z-10 flex h-8 items-center border-r border-b border-borde bg-superficie-hundida px-3 text-xs font-medium text-texto">
                {grupo.etiqueta}
              </div>
              <div className="relative h-8 border-b border-borde bg-superficie-hundida">
                <Reticula vm={vm} />
              </div>
              {grupo.filas.map((fila) => (
                <Fragment key={fila.id}>
                  <div className="sticky left-0 z-10 flex h-12 flex-col justify-center border-r border-b border-borde bg-superficie px-3">
                    <span className="truncate text-sm text-texto">{fila.etiqueta}</span>
                    <span
                      className={cn(
                        "text-xs",
                        fila.atrasada ? "text-peligro" : "text-texto-secundario",
                      )}
                    >
                      {estadoDe(fila)}
                    </span>
                  </div>
                  <div className="relative h-12 border-b border-borde bg-superficie">
                    <Reticula vm={vm} />
                    <span
                      className="absolute top-2.5 z-[2] h-2.5 rounded-xs border border-borde-fuerte bg-superficie-hundida"
                      style={estilo(fila.plan)}
                    />
                    {fila.real ? (
                      <span
                        className={cn(
                          "absolute top-6 z-[2] h-2.5 rounded-xs",
                          fila.terminada
                            ? "bg-exito"
                            : fila.atrasada
                              ? "bg-peligro"
                              : "bg-marca",
                        )}
                        style={estilo(fila.real)}
                      />
                    ) : null}
                  </div>
                </Fragment>
              ))}
            </Fragment>
          ))}
        </div>
      </div>
    </>
  );
}

/** Leyenda del Gantt: qué es cada barra y cada línea. */
export function LeyendaGantt() {
  const elementos = [
    { clase: "border border-borde-fuerte bg-superficie-hundida", texto: "Planeado" },
    { clase: "bg-marca", texto: "Real en curso" },
    { clase: "bg-exito", texto: "Real terminado" },
    { clase: "bg-peligro", texto: "Atrasado" },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-texto-secundario">
      {elementos.map((e) => (
        <li key={e.texto} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("h-2.5 w-5 rounded-xs", e.clase)} />
          {e.texto}
        </li>
      ))}
    </ul>
  );
}
