"use client";

import { useState } from "react";
import { Package, PackageSearch } from "lucide-react";

import { CampoFormulario, EmptyState, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Producto } from "@/modulos/catalogos";
import { formatCantidad, formatNumero } from "@/nucleo/formato";

import { buscarArticulos } from "../dominio/busqueda";
import type { ArticuloDeMostrador } from "../datos/lectura";
import { OtrasTiendas } from "./otras-tiendas";

/** Resultados que se listan a la vez. */
const RESULTADOS_VISIBLES = 30;

/**
 * «Buscar artículos» (captura de venta rápida, con el diseño propio del ERP):
 * miniatura, clave, nombre y existencia; sin existencia, «Buscar» en las
 * otras tiendas.
 */
export function DialogoBuscar({
  abierto,
  onAbiertoChange,
  articulos,
  sucursalId,
  onAgregar,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  articulos: readonly ArticuloDeMostrador[];
  sucursalId: string;
  onAgregar: (productoId: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [consultado, setConsultado] = useState<Producto | undefined>(undefined);
  const encontrados = buscarArticulos(
    articulos.map((a) => a.producto),
    new Map(articulos.map((a) => [a.producto.id, a.existencia])),
    texto,
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(valor) => {
        onAbiertoChange(valor);
        if (!valor) setConsultado(undefined);
      }}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>{consultado ? "Otras tiendas" : "Buscar artículos"}</DialogTitle>
          <DialogDescription>
            {consultado
              ? "Existencia en las demás sucursales."
              : "Por clave o nombre; sin acentos ni mayúsculas."}
          </DialogDescription>
        </DialogHeader>
        {consultado ? (
          <OtrasTiendas
            producto={consultado}
            sucursalId={sucursalId}
            onVolver={() => setConsultado(undefined)}
          />
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <CampoFormulario etiqueta="Buscar" htmlFor="venta-rapida-buscar">
              <Input
                id="venta-rapida-buscar"
                type="search"
                value={texto}
                onChange={(evento) => setTexto(evento.target.value)}
                placeholder="Clave o nombre del artículo"
              />
            </CampoFormulario>
            <p className="text-xs text-texto-secundario" role="status">
              {formatCantidad(encontrados.length, "resultado", "resultados")}
            </p>
            {encontrados.length === 0 ? (
              <EmptyState
                icono={PackageSearch}
                titulo="Sin resultados"
                descripcion="Prueba con otra clave o con parte del nombre."
              />
            ) : (
              <ul className="flex max-h-[50vh] flex-col divide-y divide-borde overflow-y-auto rounded-lg border border-borde">
                {encontrados
                  .slice(0, RESULTADOS_VISIBLES)
                  .map(({ producto, existencia, enStock }) => (
                    <li
                      key={producto.id}
                      className="flex flex-wrap items-center gap-3 px-3 py-2"
                    >
                      <span
                        aria-hidden
                        className="flex size-10 shrink-0 items-center justify-center rounded-md bg-superficie-hundida text-texto-secundario"
                      >
                        <Package className="size-5" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">
                          {producto.descripcion}
                        </span>
                        <span className="font-mono text-xs text-texto-secundario">
                          {producto.clave}
                        </span>
                      </span>
                      <StatusChip
                        tono={enStock ? "verde" : "neutro"}
                        etiqueta={
                          enStock ? `En stock: ${formatNumero(existencia)}` : "Sin stock"
                        }
                      />
                      {enStock ? (
                        <Button size="sm" onClick={() => onAgregar(producto.id)}>
                          Agregar
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setConsultado(producto)}
                        >
                          Buscar
                        </Button>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
