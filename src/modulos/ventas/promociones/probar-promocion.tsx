"use client";

import { useState } from "react";

import {
  CampoFormulario,
  EstadoError,
  ListaDesplegable,
  SectionCard,
  SelectorBuscable,
  StatusChip,
} from "@/components/shared";
import type { Producto } from "@/modulos/catalogos";
import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import type { Sucursal } from "@/nucleo/sesion/tipos";

import { promocionesVigentesPara } from "../datos/servicios-promociones";
import { ETIQUETA_TIPO_DE_VENTA, type TipoDeVenta } from "../dominio/descuentos";

const TIPOS_DE_VENTA: readonly TipoDeVenta[] = ["CONTADO", "CREDITO"];

/**
 * «Probar promoción» (decisión 14): con un producto, una sucursal y un tipo de
 * venta, dice cuál gana hoy y por qué, o que ninguna aplica.
 */
export function ProbarPromocion({
  productos,
  sucursales,
  sucursalInicial,
}: {
  productos: readonly Producto[];
  sucursales: readonly Sucursal[];
  sucursalInicial: string;
}) {
  const [productoId, setProductoId] = useState<string | undefined>(undefined);
  const [sucursalId, setSucursalId] = useState(sucursalInicial);
  const [tipoDeVenta, setTipoDeVenta] = useState<TipoDeVenta>("CONTADO");
  const fecha = hoy();
  const prueba = useConsulta(
    ["ventas.promociones", "prueba", productoId, sucursalId, tipoDeVenta, fecha],
    () =>
      productoId
        ? promocionesVigentesPara(productoId, sucursalId, tipoDeVenta, fecha)
        : Promise.resolve(null),
  );

  return (
    <SectionCard titulo="Probar promoción">
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <CampoFormulario etiqueta="Producto" htmlFor="probar-producto">
            <SelectorBuscable
              id="probar-producto"
              opciones={productos.map((p) => ({
                valor: p.id,
                etiqueta: `${p.clave} · ${p.descripcion}`,
              }))}
              valor={productoId}
              onChange={setProductoId}
              marcador="Buscar en el catálogo"
            />
          </CampoFormulario>
          <ListaDesplegable
            id="probar-sucursal"
            etiqueta="Sucursal"
            opciones={sucursales.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
            valor={sucursalId}
            onChange={setSucursalId}
          />
          <ListaDesplegable
            id="probar-tipo"
            etiqueta="Tipo de venta"
            opciones={TIPOS_DE_VENTA.map((t) => ({
              valor: t,
              etiqueta: ETIQUETA_TIPO_DE_VENTA[t],
            }))}
            valor={tipoDeVenta}
            onChange={setTipoDeVenta}
          />
        </div>
        <div aria-live="polite" className="text-sm">
          {prueba.error ? (
            <EstadoError error={prueba.error} />
          ) : !productoId ? (
            <p className="text-texto-secundario">
              Elige un producto para ver qué promoción le toca hoy.
            </p>
          ) : prueba.cargando || !prueba.datos ? (
            <p className="text-texto-secundario">Buscando promociones…</p>
          ) : prueba.datos.ganadora ? (
            <div className="flex flex-col gap-2">
              <p className="text-texto">
                Departamento <strong>{prueba.datos.departamento}</strong>: gana{" "}
                <strong>«{prueba.datos.ganadora.nombre}»</strong> con{" "}
                {formatNumero(prueba.datos.ganadora.descuento)}%, la de mayor descuento
                entre las que aplican.
              </p>
              {prueba.datos.aplicables.length > 1 ? (
                <ul className="flex flex-col gap-1">
                  {prueba.datos.aplicables.slice(1).map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-2">
                      <StatusChip
                        tono="neutro"
                        etiqueta={`${formatNumero(p.descuento)}%`}
                      />
                      <span className="text-texto-secundario">
                        {p.nombre} también aplica.
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <p className="text-texto-secundario">
              Ninguna promoción vigente aplica a {prueba.datos.departamento} en esa
              sucursal y tipo de venta.
            </p>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
