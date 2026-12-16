"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Info, Move, Trash2, TriangleAlert } from "lucide-react";

import {
  BarraProgreso,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_ESTADO_PROYECTO, TONO_ESTADO_PROYECTO } from "@/modulos/proyectos";
import { formatNumero } from "@/nucleo/formato";

import {
  ETIQUETA_SEMAFORO,
  ETIQUETA_TIPO_UBICACION,
  TONO_SEMAFORO,
} from "../dominio/operativo";
import { MOTIVO_SIN_SUCURSAL } from "../datos/servicios";
import type { Cifra, FichaObra, FichaUbicacion } from "./agregados";

/** Renglón etiqueta–valor del inspector. */
function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[132px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

/** Un importe, o «Sin permiso» si el rol no puede verlo. */
function Importe({ valor }: { valor: Cifra }) {
  return valor === null ? (
    <span className="text-texto-terciario">Sin permiso</span>
  ) : (
    <MoneyAmount valor={valor} />
  );
}

function seccionesDeObra(ficha: FichaObra, verProyecto: boolean) {
  const { proyecto } = ficha;
  return [
    {
      titulo: "Avance",
      contenido: (
        <div className="space-y-3">
          {ficha.rebasa ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md border border-nuevo bg-nuevo-sutil px-3 py-2 text-sm text-texto"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-nuevo" />
              <span>
                El ejercido rebasa el presupuesto
                {ficha.excedente !== null ? (
                  <>
                    {" "}
                    por <MoneyAmount valor={ficha.excedente} />
                  </>
                ) : null}
                . Hay que validarlo con dirección.
              </span>
            </p>
          ) : null}
          <div className="space-y-1">
            <p className="text-xs text-texto-secundario">Presupuesto ejercido</p>
            <BarraProgreso
              valor={ficha.porcentajeEjercido}
              tono={TONO_SEMAFORO[ficha.semaforo]}
              etiqueta="Presupuesto ejercido"
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs text-texto-secundario">Tiempo transcurrido</p>
            {ficha.tiempoTranscurrido === null ? (
              <p className="text-sm text-texto-terciario">Sin fin estimado</p>
            ) : (
              <BarraProgreso
                valor={ficha.tiempoTranscurrido}
                tono="neutro"
                etiqueta="Tiempo transcurrido"
              />
            )}
          </div>
        </div>
      ),
    },
    {
      titulo: "Indicadores",
      contenido: (
        <dl>
          <Dato etiqueta="Presupuesto">
            <MoneyAmount valor={ficha.presupuesto} />
          </Dato>
          <Dato etiqueta="Ejercido">
            <Importe valor={ficha.ejercido} />
          </Dato>
          <Dato etiqueta="Por ejercer">
            <Importe valor={ficha.porEjercer} />
          </Dato>
          {ficha.excedente !== null && ficha.excedente > 0 ? (
            <Dato etiqueta="Excedente">
              <MoneyAmount valor={ficha.excedente} className="text-nuevo" />
            </Dato>
          ) : null}
          <Dato etiqueta="Facturado">
            <Importe valor={ficha.facturado} />
          </Dato>
          <Dato etiqueta="Por facturar">
            <Importe valor={ficha.porFacturar} />
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Proyecto",
      contenido: (
        <dl>
          <Dato etiqueta="Clave">
            <span className="font-mono">{proyecto.clave}</span>
          </Dato>
          <Dato etiqueta="Cliente">{ficha.cliente}</Dato>
          <Dato etiqueta="Estado">
            <StatusChip
              tono={TONO_ESTADO_PROYECTO[proyecto.estado]}
              etiqueta={ETIQUETA_ESTADO_PROYECTO[proyecto.estado]}
            />
          </Dato>
          <Dato etiqueta="Zona">{ficha.ubicacion.zona}</Dato>
          {verProyecto ? (
            <Dato etiqueta="Proyecto">
              <Link
                href={`/proyectos/${proyecto.id}`}
                className="inline-flex items-center gap-1 text-marca underline-offset-2 hover:underline"
              >
                Ver el proyecto
                <ArrowUpRight aria-hidden className="size-3.5" />
              </Link>
            </Dato>
          ) : null}
        </dl>
      ),
    },
  ];
}

function seccionesDeInstalacion(ficha: FichaUbicacion) {
  const { coordenadas } = ficha.ubicacion;
  return [
    {
      titulo: "Datos",
      contenido: (
        <dl>
          <Dato etiqueta="Tipo">{ETIQUETA_TIPO_UBICACION[ficha.tipo]}</Dato>
          <Dato etiqueta="Zona">{ficha.ubicacion.zona}</Dato>
          <Dato etiqueta="Coordenadas">
            <span className="font-mono text-xs tabular-nums">
              {formatNumero(coordenadas.lat)}, {formatNumero(coordenadas.lng)}
            </span>
          </Dato>
        </dl>
      ),
    },
  ];
}

/**
 * Detalle de la ubicación elegida en el mapa. Una obra muestra su semáforo,
 * avance e indicadores; una base u oficina, sus datos. Mover y quitar exigen
 * `mapas.operativo.editar` y una sucursal elegida; las bases y oficinas solo se
 * mueven.
 */
export function PanelUbicacion({
  abierto,
  ficha,
  onCerrar,
  puedeEditar,
  sinSucursal,
  onMover,
  onQuitar,
  verProyecto,
}: {
  abierto: boolean;
  /** Se conserva al cerrar, para que el panel salga con su contenido. */
  ficha: FichaUbicacion | undefined;
  onCerrar: () => void;
  puedeEditar: boolean;
  /** Sucursal en «Todas»: mover y quitar se deshabilitan con su motivo. */
  sinSucursal: boolean;
  onMover: (ficha: FichaUbicacion) => void;
  onQuitar: (ficha: FichaObra) => void;
  /** Con la solución de proyectos activa y el permiso de su pantalla. */
  verProyecto: boolean;
}) {
  if (!ficha) {
    return null;
  }
  const esObra = ficha.tipo === "OBRA";
  const acciones = puedeEditar ? (
    <div className="flex w-full flex-col gap-2">
      {sinSucursal ? (
        <p className="flex items-center gap-1.5 text-xs text-texto-secundario">
          <Info aria-hidden className="size-3.5 shrink-0" />
          {MOTIVO_SIN_SUCURSAL} para mover o quitar.
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {esObra ? (
          <Button
            variant="destructive"
            disabled={sinSucursal}
            onClick={() => onQuitar(ficha)}
          >
            <Trash2 aria-hidden />
            Quitar del mapa
          </Button>
        ) : null}
        <Button variant="outline" disabled={sinSucursal} onClick={() => onMover(ficha)}>
          <Move aria-hidden />
          Mover
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <PanelDetalle
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={esObra ? ficha.proyecto.nombre : ficha.ubicacion.nombre}
      subtitulo={
        esObra
          ? `Obra · zona ${ficha.ubicacion.zona}`
          : `${ETIQUETA_TIPO_UBICACION[ficha.tipo]} · zona ${ficha.ubicacion.zona}`
      }
      estado={
        esObra ? (
          <StatusChip
            tono={TONO_SEMAFORO[ficha.semaforo]}
            etiqueta={ETIQUETA_SEMAFORO[ficha.semaforo]}
          />
        ) : undefined
      }
      secciones={
        esObra ? seccionesDeObra(ficha, verProyecto) : seccionesDeInstalacion(ficha)
      }
      acciones={acciones}
    />
  );
}
