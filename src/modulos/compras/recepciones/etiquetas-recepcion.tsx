"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Tags } from "lucide-react";

import {
  BotonImprimir,
  CampoFormulario,
  EmptyState,
  HojaDocumento,
  PageHeader,
  SectionCard,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import { useElemento, useLista } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";

import { repoOrdenesCompra, repoRecepciones } from "../datos/repositorios";
import { etiquetasDeRecepcion } from "../dominio/etiquetas";
import { folioDeRecepcion } from "../dominio/recepciones";
import { esquemaEtiquetas } from "./esquemas";

/**
 * Etiquetas de una recepción (decisión 11): cuántas por partida (de 1 a 99) y
 * la hoja para imprimir. Los controles van marcados `data-no-imprimir`: en la
 * vista de impresión solo sale la hoja. La impresora es simulada.
 */
export function PantallaEtiquetas({ recepcionId }: { recepcionId: string }) {
  const recepcion = useElemento(repoRecepciones, recepcionId);
  const recepciones = useLista(repoRecepciones);
  const orden = useElemento(repoOrdenesCompra, recepcion.dato?.ordenId);
  const proveedor = useElemento(repoProveedores, orden.dato?.proveedorId);
  const productos = useLista(repoProductos);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});

  if (recepcion.cargando || orden.cargando) {
    return null;
  }
  if (!recepcion.dato || !orden.dato) {
    return (
      <EmptyState
        icono={Tags}
        titulo="No se encontró la recepción"
        descripcion="Puede que sea de otra sucursal. Elige la sucursal de la recepción y vuelve a intentarlo."
        accion={
          <Link
            href="/compras/recepciones"
            className={buttonVariants({ variant: "outline" })}
          >
            Ir a Recepción de mercancía
          </Link>
        }
      />
    );
  }

  const datosOrden = orden.dato;
  const datosRecepcion = recepcion.dato;
  const partidas = datosRecepcion.lineas
    .filter((l) => l.cantidad > 0)
    .map((linea) => ({
      linea,
      partida: datosOrden.partidas.find((p) => p.id === linea.partidaId),
    }));
  const lineas = partidas.map(({ linea }) => ({
    partidaId: linea.partidaId,
    cantidad: cantidades[linea.partidaId] ?? 1,
  }));
  const validacion = esquemaEtiquetas.safeParse({
    cantidades: lineas.map((l) => l.cantidad),
  });
  const folio = folioDeRecepcion(datosOrden, recepciones.datos, datosRecepcion.id);
  const etiquetas = validacion.success
    ? etiquetasDeRecepcion(
        {
          orden: datosOrden,
          recepcion: datosRecepcion,
          folioRecepcion: folio,
          proveedor: proveedor.dato?.nombre ?? datosOrden.proveedorId,
          claves: new Map(productos.datos.map((p) => [p.id, p.clave])),
        },
        lineas,
      )
    : [];

  return (
    <>
      <div data-no-imprimir className="flex flex-col gap-4">
        <PageHeader
          titulo={`Etiquetas de ${folio}`}
          descripcion={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>Una etiqueta por unidad de empaque, con su código.</span>
              <Badge variant="outline">Conexión de demostración</Badge>
            </span>
          }
          acciones={
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/compras/recepciones?id=${datosRecepcion.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <ArrowLeft /> Volver a la recepción
              </Link>
              {validacion.success ? (
                <BotonImprimir etiqueta="Imprimir etiquetas" />
              ) : null}
            </div>
          }
        />
        <SectionCard titulo="Etiquetas por partida">
          <div className="grid gap-3 sm:grid-cols-2">
            {partidas.map(({ linea, partida }, i) => {
              const id = `etiquetas-${linea.partidaId}`;
              const error = validacion.success
                ? undefined
                : validacion.error.issues.find((issue) => issue.path[1] === i)?.message;
              return (
                <CampoFormulario
                  key={linea.partidaId}
                  etiqueta={partida?.descripcion ?? linea.partidaId}
                  htmlFor={id}
                  error={error}
                >
                  <Input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    step={1}
                    className="tabular-nums"
                    value={Number.isNaN(lineas[i].cantidad) ? "" : lineas[i].cantidad}
                    aria-invalid={error ? true : undefined}
                    onChange={(evento) =>
                      setCantidades((actual) => ({
                        ...actual,
                        [linea.partidaId]: evento.target.valueAsNumber,
                      }))
                    }
                  />
                </CampoFormulario>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-texto-secundario">
            Impresora de etiquetas simulada: se imprime con el navegador, sin código de
            barras dibujado.
          </p>
        </SectionCard>
      </div>

      <HojaDocumento
        titulo="Etiquetas de recepción"
        subtitulo={<span className="font-mono">{folio}</span>}
        meta={[
          {
            etiqueta: "Orden",
            valor: <span className="font-mono">{datosOrden.folio}</span>,
          },
          {
            etiqueta: "Proveedor",
            valor: proveedor.dato?.nombre ?? datosOrden.proveedorId,
          },
          { etiqueta: "Fecha", valor: formatFecha(datosRecepcion.fecha) },
          { etiqueta: "Etiquetas", valor: String(etiquetas.length) },
        ]}
      >
        <div className="grid grid-cols-2 gap-3">
          {etiquetas.map((etiqueta) => (
            <div
              key={etiqueta.codigo}
              className="break-inside-avoid space-y-1 rounded-md border border-borde p-3"
            >
              <p className="font-medium">{etiqueta.producto}</p>
              {etiqueta.clave ? (
                <p className="text-xs text-texto-secundario">Clave {etiqueta.clave}</p>
              ) : null}
              <p className="text-xs text-texto-secundario">
                {etiqueta.folioRecepcion} · {etiqueta.proveedor} ·{" "}
                {formatFecha(etiqueta.fecha)}
              </p>
              <p className="font-mono text-sm tracking-wide">{etiqueta.codigo}</p>
              <p className="text-xs text-texto-secundario tabular-nums">
                {etiqueta.numero} de {etiqueta.deTotal}
              </p>
            </div>
          ))}
        </div>
      </HojaDocumento>
    </>
  );
}
