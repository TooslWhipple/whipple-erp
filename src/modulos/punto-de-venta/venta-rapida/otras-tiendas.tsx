"use client";

import { Store } from "lucide-react";

import { EmptyState, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import type { Producto } from "@/modulos/catalogos";
import { useConsulta, useLista } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { repoSucursales } from "@/nucleo/sesion/repositorios";

import { existenciaEnOtrasTiendas } from "../dominio/busqueda";
import { existenciasPorSucursal } from "../datos/lectura";

/**
 * Existencia del artículo en las otras tiendas, de mayor a menor. Es solo
 * informativa: la venta rápida no vende de otra sucursal.
 */
export function OtrasTiendas({
  producto,
  sucursalId,
  onVolver,
}: {
  producto: Producto;
  sucursalId: string;
  onVolver: () => void;
}) {
  const existencias = useConsulta(["punto-de-venta", "otras-tiendas", producto.id], () =>
    existenciasPorSucursal(producto.id),
  );
  const sucursales = useLista(repoSucursales);
  const cargando = existencias.cargando || sucursales.cargando;
  const otras = existencias.datos
    ? existenciaEnOtrasTiendas(producto.id, existencias.datos, sucursalId)
    : [];
  const nombre = (id: string) => sucursales.datos.find((s) => s.id === id)?.nombre ?? id;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium">{producto.descripcion}</p>
        <p className="text-xs text-texto-secundario">
          Sin existencia en esta tienda. Consulta dónde hay: no se vende desde otra
          sucursal.
        </p>
      </div>
      {existencias.error || sucursales.error ? (
        <p role="alert" className="text-sm text-peligro">
          No se pudo leer la existencia de las otras tiendas.
        </p>
      ) : cargando ? (
        <p className="text-sm text-texto-secundario">Consultando las otras tiendas…</p>
      ) : otras.length === 0 ? (
        <EmptyState
          icono={Store}
          titulo="Ninguna otra tienda lo tiene"
          descripcion="Ninguna sucursal tiene existencia de este artículo."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
          {otras.map((otra) => (
            <li
              key={otra.sucursalId}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
            >
              <span>{nombre(otra.sucursalId)}</span>
              <StatusChip
                tono="verde"
                etiqueta={`${formatNumero(otra.cantidad)} en stock`}
              />
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button variant="outline" onClick={onVolver}>
          Volver a la búsqueda
        </Button>
      </div>
    </div>
  );
}
