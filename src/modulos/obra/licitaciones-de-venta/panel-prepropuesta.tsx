"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, PencilLine, X } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EstadoError,
  MoneyAmount,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import type { FechaISO } from "@/nucleo/tipos";

import {
  decidirLicitacion,
  preciosDeReferencia,
} from "../datos/servicios-licitaciones-de-venta";
import {
  ETIQUETA_ACCION_LICITACION,
  ETIQUETA_ESTADO_LICITACION,
  diasParaCerrar,
  errorDeDecision,
  estadoVisible,
  importeDePartidaSugerida,
  puntosAResolver,
  puntuacionDeEncaje,
  recomendacionDe,
  textoDeCierre,
  totalDePrePropuesta,
  type DecisionDeLicitacion,
  type LicitacionDeVenta,
  type PartidaDePrepropuesta,
} from "../dominio/licitaciones-de-venta";
import { FRASE_DE_DISPONIBILIDAD, tonoDeEncaje } from "./agregados";
import { ChipsDeEncaje, NumeroDeEncaje } from "./chips-de-encaje";
import { DialogoAjuste } from "./dialogo-ajuste";
import { DialogoDescarte } from "./dialogo-descarte";

const ID_MOTIVO_DECIDIR = "licitacion-decidir-motivo";

/** Lo que el panel muestra de una licitación, ya resuelto por la pantalla. */
export interface DetalleDeLicitacion {
  licitacion: LicitacionDeVenta;
  portal: string;
  /** Las decisiones de esta licitación, de la más reciente a la más antigua. */
  decisiones: readonly DecisionDeLicitacion[];
  nombreDeUsuario: ReadonlyMap<string, string>;
  nombreDeProducto: ReadonlyMap<string, string>;
}

/**
 * Pre-propuesta de participación de una licitación de venta (captura p06-3):
 * lo que «IA sugiere» (recomendación, alcance, disponibilidad, precio de
 * referencia y puntos a resolver) y las tres decisiones de una persona.
 */
export function PanelPrepropuesta({
  detalle,
  hoy,
  onCerrar,
}: {
  detalle?: DetalleDeLicitacion;
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  if (!detalle) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }
  return <PanelAbierto detalle={detalle} hoy={hoy} onCerrar={onCerrar} />;
}

function PanelAbierto({
  detalle,
  hoy,
  onCerrar,
}: {
  detalle: DetalleDeLicitacion;
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const { licitacion, portal, decisiones, nombreDeUsuario, nombreDeProducto } = detalle;
  const [validando, setValidando] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const validar = useMutacion({
    ejecutar: (id: string) => decidirLicitacion(id, "VALIDAR"),
    exito: (validada) =>
      `Licitación ${validada.folio} validada. La propuesta formal la firma Comercial.`,
  });

  const estado = estadoVisible(licitacion, hoy);
  const encaje = puntuacionDeEncaje(licitacion.valoraciones);
  const pendientes = puntosAResolver(licitacion.valoraciones);
  const motivo = errorDeDecision(licitacion, "VALIDAR", undefined, hoy) ?? undefined;
  const etiquetaEstado = ETIQUETA_ESTADO_LICITACION[estado];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={licitacion.folio}
        subtitulo={`${licitacion.convocante} · ${portal}`}
        estado={
          <StatusChip tono={etiquetaEstado.tono} etiqueta={etiquetaEstado.etiqueta} />
        }
        secciones={[
          {
            titulo: "Licitación",
            contenido: (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <NumeroDeEncaje encaje={encaje} />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{licitacion.titulo}</p>
                    <p className="text-texto-secundario">
                      Cierre {formatFecha(licitacion.cierre)} ·{" "}
                      {textoDeCierre(diasParaCerrar(licitacion, hoy))} · detectada el{" "}
                      {formatFecha(licitacion.detectadaEn)}
                    </p>
                  </div>
                </div>
                <ChipsDeEncaje valoraciones={licitacion.valoraciones} />
              </div>
            ),
          },
          {
            titulo: "Pre-propuesta de participación",
            contenido: (
              <PrePropuestaSugerida
                licitacion={licitacion}
                encaje={encaje}
                nombreDeProducto={nombreDeProducto}
              />
            ),
          },
          {
            titulo: "Puntos a resolver",
            contenido:
              pendientes.length === 0 ? (
                <span className="text-texto-secundario">
                  Los cuatro criterios cumplen: sin puntos a resolver.
                </span>
              ) : (
                <ul className="flex list-disc flex-col gap-1 pl-5">
                  {pendientes.map((punto) => (
                    <li key={punto}>{punto}</li>
                  ))}
                </ul>
              ),
          },
          {
            titulo: "Decisiones",
            contenido:
              decisiones.length === 0 ? (
                <span className="text-texto-secundario">Nadie ha decidido todavía.</span>
              ) : (
                <ul className="flex flex-col gap-2">
                  {decisiones.map((decision) => (
                    <li key={decision.id} className="flex flex-col">
                      <span>
                        {ETIQUETA_ACCION_LICITACION[decision.accion]}{" "}
                        {nombreDeUsuario.get(decision.usuarioId) ?? decision.usuarioId}
                        <span className="text-texto-secundario">
                          {" "}
                          · {formatMomento(decision.fecha)}
                        </span>
                      </span>
                      {decision.nota ? (
                        <span className="break-words text-texto-secundario">
                          {decision.nota}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ),
          },
        ]}
        acciones={
          <SoloConPermiso permiso="obra.licitaciones-de-venta.decidir">
            <div className="flex w-full flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={motivo !== undefined || validar.pendiente}
                  aria-describedby={motivo ? ID_MOTIVO_DECIDIR : undefined}
                  onClick={() => setValidando(true)}
                >
                  <Check aria-hidden />
                  Validar
                </Button>
                <Button
                  variant="outline"
                  disabled={motivo !== undefined}
                  aria-describedby={motivo ? ID_MOTIVO_DECIDIR : undefined}
                  onClick={() => setAjustando(true)}
                >
                  <PencilLine aria-hidden />
                  Ajustar
                </Button>
                <Button
                  variant="outline"
                  disabled={motivo !== undefined}
                  aria-describedby={motivo ? ID_MOTIVO_DECIDIR : undefined}
                  onClick={() => setDescartando(true)}
                >
                  <X aria-hidden />
                  Descartar
                </Button>
              </div>
              {motivo ? (
                <MotivoDeshabilitado id={ID_MOTIVO_DECIDIR} motivo={motivo} />
              ) : null}
              <p className="text-xs text-texto-secundario">
                La propuesta formal siempre la firma Comercial. Cada validación mejora el
                siguiente análisis.
              </p>
            </div>
          </SoloConPermiso>
        }
      />
      <DialogoConfirmar
        abierto={validando}
        onAbiertoChange={setValidando}
        titulo={`¿Validar ${licitacion.folio}?`}
        descripcion="La licitación queda validada y ya no admite otra decisión. La propuesta formal la firma Comercial fuera del sistema."
        textoConfirmar="Validar"
        onConfirmar={async () => {
          if ((await validar.ejecutar(licitacion.id)).ok) setValidando(false);
        }}
      />
      <DialogoAjuste
        abierto={ajustando}
        onAbiertoChange={setAjustando}
        licitacion={licitacion}
        nombreDeProducto={nombreDeProducto}
      />
      <DialogoDescarte
        abierto={descartando}
        onAbiertoChange={setDescartando}
        licitacion={licitacion}
      />
    </>
  );
}

interface FilaDePartida {
  partida: PartidaDePrepropuesta;
  producto: string;
  precio?: number;
  importe?: number;
}

/** Columnas que solo se muestran con el precio de referencia calculado. */
const COLUMNAS_DE_PRECIO = new Set(["precio", "importe"]);

const COLUMNAS_DE_PARTIDAS: ColumnDef<FilaDePartida>[] = [
  {
    id: "producto",
    header: "Producto",
    accessorFn: (f) => f.producto,
    cell: ({ row }) => <span className="break-words">{row.original.producto}</span>,
  },
  {
    id: "cantidad",
    header: "Cantidad",
    accessorFn: (f) => f.partida.cantidad,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatNumero(row.original.partida.cantidad)}</span>
    ),
  },
  {
    id: "precio",
    header: "Precio de referencia",
    accessorFn: (f) => f.precio ?? 0,
    cell: ({ row }) =>
      row.original.precio === undefined ? (
        <span className="text-texto-secundario">Sin precio</span>
      ) : (
        <MoneyAmount valor={row.original.precio} />
      ),
  },
  {
    id: "importe",
    header: "Importe",
    accessorFn: (f) => f.importe ?? 0,
    cell: ({ row }) =>
      row.original.importe === undefined ? null : (
        <MoneyAmount valor={row.original.importe} />
      ),
  },
];

/** Recomendación, alcance, disponibilidad y partidas con su precio de referencia (si hay cotizador). */
function PrePropuestaSugerida({
  licitacion,
  encaje,
  nombreDeProducto,
}: {
  licitacion: LicitacionDeVenta;
  encaje: number;
  nombreDeProducto: ReadonlyMap<string, string>;
}) {
  const { prePropuesta } = licitacion;
  const cotizador = useSolucionActiva("cotizador");
  const precios = useConsulta(
    ["obra", "precios-de-referencia", licitacion.id, licitacion.actualizadoEn, cotizador],
    () => preciosDeReferencia(prePropuesta.partidas),
  );
  // Mientras carga no hay datos; con el cotizador apagado el servicio da `null`.
  const mapa = precios.datos ?? null;
  const filas: FilaDePartida[] = prePropuesta.partidas.map((partida) => {
    const precio = mapa?.get(partida.productoId);
    return {
      partida,
      producto: nombreDeProducto.get(partida.productoId) ?? partida.productoId,
      precio,
      importe: importeDePartidaSugerida(partida, precio),
    };
  });
  const conPrecios = !precios.cargando && precios.error === null && mapa !== null;

  const columnas = conPrecios
    ? COLUMNAS_DE_PARTIDAS
    : COLUMNAS_DE_PARTIDAS.filter((c) => !COLUMNAS_DE_PRECIO.has(c.id ?? ""));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="default">IA sugiere</Badge>
        <StatusChip tono={tonoDeEncaje(encaje)} etiqueta={recomendacionDe(encaje)} />
      </div>
      <dl className="grid grid-cols-1 gap-y-1.5 sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <dt className="text-texto-secundario">Alcance</dt>
        <dd className="break-words">{prePropuesta.alcance}</dd>
        <dt className="text-texto-secundario">Disponibilidad</dt>
        <dd>{FRASE_DE_DISPONIBILIDAD}</dd>
        {prePropuesta.notaDeAjuste ? (
          <>
            <dt className="text-texto-secundario">Ajuste</dt>
            <dd className="break-words">{prePropuesta.notaDeAjuste}</dd>
          </>
        ) : null}
      </dl>
      {precios.error ? <EstadoError error={precios.error} /> : null}
      <DataTable
        columnas={columnas}
        datos={filas}
        cargando={precios.cargando}
        idDeFila={(f) => f.partida.productoId}
        ocultarEnMovil={["precio"]}
      />
      {conPrecios ? (
        <p className="flex justify-between gap-3 font-medium">
          <span>Total de referencia, sin IVA</span>
          <MoneyAmount valor={totalDePrePropuesta(prePropuesta.partidas, mapa)} />
        </p>
      ) : !precios.cargando && !precios.error ? (
        <p className="text-texto-secundario">
          Prende el cotizador para ver el precio de referencia.
        </p>
      ) : null}
    </div>
  );
}
