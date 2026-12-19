"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, PackageCheck, RotateCcw } from "lucide-react";

import {
  DialogoConfirmar,
  GaleriaEvidencia,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { Dato } from "../comun/piezas";
import {
  agregarDocumentoDeLlegada,
  confirmarLlegada,
  marcarLlegada,
  marcarPermisosNoAplican,
  quitarDocumentoDeLlegada,
  reabrirLlegada,
} from "../datos/servicios-llegadas";
import {
  ETIQUETA_ESTADO_LLEGADA,
  PASOS_DE_LLEGADA,
  TONO_ESTADO_LLEGADA,
  pasoActual,
  puedeConfirmar,
  type DocumentoDeLlegada,
} from "../dominio/llegadas";
import type { FilaLlegada } from "./agregados";

/**
 * Asistente de llegada de una orden (captura `p25-1`, decisión 12): 1 marcar
 * la llegada, 2 foto de la guía, 3 foto de los permisos o «No aplica», 4
 * confirmar. Cada paso se abre cuando el anterior se cumple. Confirmar no
 * recibe la mercancía: lleva a Recepción de mercancía.
 */
export function AsistenteLlegada({
  fila,
  onCerrar,
}: {
  fila: FilaLlegada;
  onCerrar: () => void;
}) {
  const { sucursalActivaId } = useSesion();
  const puedeRegistrar =
    usePermiso("compras.llegadas.registrar") && sucursalActivaId !== null;
  const { orden, llegada } = fila;
  const paso = pasoActual(llegada);
  const confirmada = fila.estado === "CONFIRMADA";
  const editable = puedeRegistrar && llegada !== undefined && !confirmada;
  const [confirmando, setConfirmando] = useState(false);

  const marcar = useMutacion({
    ejecutar: () => marcarLlegada(orden.id),
    exito: (l) => `Llegada de ${orden.folio} marcada a las ${l.llegoEn.slice(11, 16)}.`,
  });
  const noAplican = useMutacion({
    ejecutar: ({ id, valor }: { id: string; valor: boolean }) =>
      marcarPermisosNoAplican(id, valor),
  });
  const confirmar = useMutacion({
    ejecutar: (id: string) => confirmarLlegada(id),
    exito: `Llegada de ${orden.folio} confirmada.`,
  });
  const reabrir = useMutacion({
    ejecutar: (id: string) => reabrirLlegada(id),
    exito: `Llegada de ${orden.folio} reabierta.`,
  });

  const galeria = (tipo: DocumentoDeLlegada) =>
    editable && llegada
      ? {
          onAgregar: async (adjunto: ArchivoAdjunto) => {
            await agregarDocumentoDeLlegada(llegada.id, tipo, adjunto);
          },
          onQuitar: async (adjunto: ArchivoAdjunto) => {
            await quitarDocumentoDeLlegada(llegada.id, tipo, adjunto.id);
          },
        }
      : {};

  const bloqueado = (numero: number) =>
    numero > paso ? (
      <p className="text-sm text-texto-secundario">Completa el paso anterior.</p>
    ) : null;

  const contenidos = {
    1: (
      <div className="space-y-2">
        <dl>
          <Dato etiqueta="Orden">
            <span className="font-mono">{orden.folio}</span>
          </Dato>
          <Dato etiqueta="Proveedor">{fila.proveedor}</Dato>
          <Dato etiqueta="Piezas por llegar">{formatNumero(fila.piezas)}</Dato>
          <Dato etiqueta="Fecha comprometida">{formatFecha(fila.fechaComprometida)}</Dato>
          <Dato etiqueta="Llegada">
            {llegada ? formatMomento(llegada.llegoEn) : "Todavía en ruta"}
          </Dato>
        </dl>
        {!llegada && puedeRegistrar ? (
          <Button
            disabled={marcar.pendiente}
            onClick={() => void marcar.ejecutar(undefined)}
          >
            <Clock /> Marcar llegada
          </Button>
        ) : null}
      </div>
    ),
    2: bloqueado(2) ?? (
      <GaleriaEvidencia
        adjuntos={llegada?.fotosGuia ?? []}
        vacio="Sin foto de la guía."
        {...galeria("GUIA")}
      />
    ),
    3: bloqueado(3) ?? (
      <div className="space-y-3">
        <GaleriaEvidencia
          adjuntos={llegada?.fotosPermisos ?? []}
          vacio={
            llegada?.permisosNoAplican
              ? "Los permisos no aplican."
              : "Sin foto de permisos."
          }
          {...galeria("PERMISOS")}
        />
        <label className="flex items-center gap-2 text-sm text-texto-secundario">
          <Switch
            checked={llegada?.permisosNoAplican ?? false}
            disabled={!editable || noAplican.pendiente}
            aria-label="Los permisos no aplican"
            onCheckedChange={(valor) => {
              if (llegada) void noAplican.ejecutar({ id: llegada.id, valor });
            }}
          />
          No aplica: la mercancía no lleva permisos
        </label>
      </div>
    ),
    4: bloqueado(4) ?? (
      <div className="space-y-3">
        {confirmada && llegada?.confirmadaEn ? (
          <p className="text-sm text-texto-secundario">
            Confirmada el {formatMomento(llegada.confirmadaEn)}. Ya se puede capturar la
            recepción.
          </p>
        ) : (
          <p className="text-sm text-texto-secundario">
            Confirmar no recibe la mercancía: la recepción se captura en Recepción de
            mercancía.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!confirmada && puedeRegistrar ? (
            <Button
              disabled={!puedeConfirmar(llegada)}
              onClick={() => setConfirmando(true)}
            >
              <CheckCircle2 /> Confirmar llegada
            </Button>
          ) : null}
          {confirmada ? (
            <Link
              href="/compras/recepciones"
              className={buttonVariants({ variant: "default" })}
            >
              <PackageCheck /> Capturar recepción
            </Link>
          ) : null}
          {confirmada && puedeRegistrar && llegada ? (
            <Button
              variant="outline"
              disabled={reabrir.pendiente}
              onClick={() => void reabrir.ejecutar(llegada.id)}
            >
              <RotateCcw /> Reabrir
            </Button>
          ) : null}
        </div>
      </div>
    ),
  } as const;

  const secciones = PASOS_DE_LLEGADA.map(({ numero, etiqueta }) => ({
    titulo: `${numero} · ${etiqueta}`,
    contenido: (
      <div className={cn(numero > paso && "opacity-60")}>{contenidos[numero]}</div>
    ),
  }));

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={`Llegada de ${orden.folio}`}
        subtitulo={fila.proveedor}
        estado={
          <StatusChip
            tono={TONO_ESTADO_LLEGADA[fila.estado]}
            etiqueta={
              fila.estado === "CONFIRMADA"
                ? ETIQUETA_ESTADO_LLEGADA.CONFIRMADA
                : fila.texto
            }
          />
        }
        secciones={[
          ...secciones,
          {
            titulo: "Nota",
            contenido: (
              <p className="text-xs text-texto-secundario">
                Lotes, pesos de origen y aretes son del plugin ganadero: aquí solo se
                registra la hora de llegada y los documentos de la mercancía.
              </p>
            ),
          },
        ]}
      />
      {llegada ? (
        <DialogoConfirmar
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          titulo={`Confirmar la llegada de ${orden.folio}`}
          descripcion="La llegada queda confirmada con sus documentos. La mercancía se recibe después, en Recepción de mercancía."
          textoConfirmar="Confirmar llegada"
          onConfirmar={async () => {
            const resultado = await confirmar.ejecutar(llegada.id);
            if (resultado.ok) setConfirmando(false);
          }}
        />
      ) : null}
    </>
  );
}
