"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Radio, Truck } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  Mapa,
  PageHeader,
  PanelDetalle,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatNumero } from "@/nucleo/formato";
import { repoMensajes } from "@/nucleo/mensajeria";

import { repoRutas, repoUnidadesDeReparto } from "../datos/repositorios";
import { REGLA_DE_RIESGO, TOLERANCIA_ETA_MINUTOS } from "../dominio/monitor";
import { nombreDeParada } from "../dominio/rutas";
import { ETIQUETA_ESTADO_PARADA, TONO_ESTADO_PARADA } from "../dominio/tipos";
import { modeloMonitor, type FilaUnidad } from "./agregados";

/**
 * Monitor de unidades: las unidades de reparto de la sucursal con su ruta de
 * hoy, en el mapa y en lista, con lo que va en operación, las entregas y las
 * unidades en riesgo según la regla de ETA. Solo cuentan las rutas de reparto.
 */
export function PantallaMonitor() {
  const clienteConsultas = useQueryClient();
  const unidades = useLista(repoUnidadesDeReparto);
  const rutas = useLista(repoRutas);
  const clientes = useLista(repoClientes);
  const mensajes = useLista(repoMensajes);
  const [elegidaId, setElegidaId] = useState<string | null>(null);

  const fechaHoy = hoy();
  const rutasDeHoy = useMemo(
    () => rutas.datos.filter((r) => r.fecha === fechaHoy),
    [rutas.datos, fechaHoy],
  );
  const modelo = useMemo(
    () => modeloMonitor({ unidades: unidades.datos, rutas: rutasDeHoy }),
    [unidades.datos, rutasDeHoy],
  );
  const nombresDeClientes = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const avisadosHoy = useMemo(
    () =>
      new Set(
        mensajes.datos
          .filter(
            (m) =>
              m.origen.modulo === "logistica" &&
              m.estado === "ENVIADO" &&
              m.enviadoEn.startsWith(fechaHoy),
          )
          .map((m) => m.destinatario.nombre),
      ).size,
    [mensajes.datos, fechaHoy],
  );

  const listas = [unidades, rutas, clientes, mensajes];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const elegida: FilaUnidad | undefined = modelo.filas.find(
    (f) => f.unidadId === elegidaId,
  );
  const { resumen } = modelo;

  return (
    <>
      <PageHeader
        titulo="Monitor de unidades"
        conteo={modelo.filas.length}
        descripcion={`Unidades de reparto del ${formatFecha(fechaHoy)}.`}
        acciones={
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip tono="verde" etiqueta="En vivo" />
            <StatusChip tono="neutro" etiqueta="Ruta ordenada por cercanía" />
          </span>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="En operación"
          valor={formatNumero(resumen.enOperacion)}
          subtexto="programadas o en ruta"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Entregas"
          valor={`${formatNumero(resumen.entregadas)} de ${formatNumero(resumen.entregas)}`}
          subtexto="entregadas del día"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="En riesgo"
          valor={formatNumero(resumen.enRiesgo.length)}
          subtexto={`más de ${TOLERANCIA_ETA_MINUTOS} min de atraso`}
          tono={resumen.enRiesgo.length > 0 ? "alerta" : undefined}
          cargando={cargando}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : !cargando && modelo.filas.length === 0 ? (
        <EmptyState
          icono={Truck}
          titulo={
            unidades.datos.length === 0
              ? "No hay unidades de reparto"
              : "Sin unidades en operación hoy"
          }
          descripcion={
            unidades.datos.length === 0
              ? "Esta sucursal no tiene unidades de reparto dadas de alta."
              : "Cuando se programe una ruta de reparto de hoy, sus unidades aparecen aquí."
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="flex items-start gap-2 text-xs text-texto-secundario">
            <Radio aria-hidden className="size-3.5 shrink-0" />
            {REGLA_DE_RIESGO}
          </p>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Mapa
              pines={modelo.pines}
              seleccionadoId={elegidaId}
              onSeleccionar={(id) => {
                if (!id.startsWith("base:")) setElegidaId(id);
              }}
              altura={420}
              etiqueta="Mapa de las unidades de reparto"
            />
            <SectionCard titulo="Unidades hoy">
              <ul className="grid gap-1">
                {modelo.filas.map((f) => (
                  <li key={f.unidadId}>
                    <button
                      type="button"
                      onClick={() => setElegidaId(f.unidadId)}
                      aria-pressed={f.unidadId === elegidaId}
                      className="flex w-full min-w-0 items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-superficie-hundida aria-pressed:bg-superficie-hundida"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium text-texto">{f.clave}</span>
                        <span className="truncate text-xs text-texto-secundario">
                          {f.vista.etiqueta}
                        </span>
                      </span>
                      {f.vista.seguimiento ? (
                        <StatusChip
                          tono={f.vista.seguimiento.tono}
                          etiqueta={f.vista.seguimiento.texto}
                        />
                      ) : (
                        <StatusChip tono={f.vista.tono} etiqueta={f.vista.etiqueta} />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </div>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-2 text-sm text-texto-secundario">
        <MessageCircle aria-hidden className="size-4" />
        {avisadosHoy > 0
          ? `${formatCantidad(avisadosHoy, "cliente notificado", "clientes notificados")} por WhatsApp hoy`
          : "Sin avisos hoy"}
        <InsigniaDemostracion />
      </footer>

      <PanelDetalle
        abierto={elegida !== undefined}
        onCerrar={() => setElegidaId(null)}
        titulo={elegida ? `${elegida.clave} · ${elegida.descripcion}` : "Unidad"}
        subtitulo={
          elegida
            ? `${elegida.placa}${elegida.ruta ? ` · ${elegida.ruta.folio} · sale ${elegida.ruta.salida}` : ""}`
            : undefined
        }
        estado={
          elegida ? (
            <StatusChip tono={elegida.vista.tono} etiqueta={elegida.vista.etiqueta} />
          ) : null
        }
        secciones={
          elegida
            ? [
                {
                  titulo: "Seguimiento",
                  contenido: elegida.ruta ? (
                    <p>
                      {elegida.desfase > 0
                        ? `Va ${formatCantidad(elegida.desfase, "minuto", "minutos")} atrasada contra su horario.`
                        : "Va a tiempo contra su horario."}{" "}
                      {elegida.vista.enRiesgo
                        ? "En riesgo: la ETA de sus entregas se corre."
                        : ""}
                    </p>
                  ) : (
                    <p>Sin ruta de reparto hoy.</p>
                  ),
                },
                {
                  titulo: "Paradas",
                  contenido:
                    elegida.paradas.length === 0 ? (
                      <p className="text-texto-secundario">Sin paradas.</p>
                    ) : (
                      <ol className="grid gap-2">
                        {elegida.paradas.map((p) => (
                          <li key={p.id} className="flex min-w-0 items-start gap-3">
                            <span className="w-5 shrink-0 text-right font-medium tabular-nums">
                              {p.orden}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate font-medium">
                                {nombreDeParada(p, nombresDeClientes)}
                              </span>
                              <span className="truncate text-xs text-texto-secundario">
                                {p.motivo}
                              </span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              <StatusChip
                                tono={TONO_ESTADO_PARADA[p.estado]}
                                etiqueta={ETIQUETA_ESTADO_PARADA[p.estado]}
                              />
                              <span className="text-xs text-texto-secundario tabular-nums">
                                {p.llegadaReal
                                  ? `llegó ${p.llegadaReal} · plan ${p.llegadaPlaneada}`
                                  : p.eta
                                    ? `ETA ${p.eta} · plan ${p.llegadaPlaneada}`
                                    : `plan ${p.llegadaPlaneada}`}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    ),
                },
              ]
            : []
        }
      />
    </>
  );
}
