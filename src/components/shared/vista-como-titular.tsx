"use client";

import { Fragment, useId, useMemo, type ReactNode } from "react";
import { Eye, UserSearch } from "lucide-react";

import { Label } from "@/components/ui/label";
import { useLista } from "@/nucleo/datos/hooks";
import type { Repositorio } from "@/nucleo/datos/repositorio";
import type { PortalExterno } from "@/nucleo/sesion/titular-de-portal";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";
import type { Entidad } from "@/nucleo/tipos";

import { EmptyState } from "./empty-state";
import { SelectorBuscable } from "./selector-buscable";

interface Titular extends Entidad {
  nombre: string;
  activo: boolean;
}

/**
 * La barra «Ver como» y el portal del titular. Va aparte para leer el catálogo
 * solo cuando se supervisa. Un titular que ya no está en el catálogo (borrado,
 * inactivo o de antes de restablecer la demo) no se abre: se pide elegir otro.
 */
function PortalSupervisado<T extends Titular>({
  repo,
  incluir,
  titularId,
  onElegir,
  children,
}: {
  repo: Repositorio<T>;
  incluir?: (titular: T) => boolean;
  titularId: string | undefined;
  onElegir: (titularId: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  const catalogo = useLista(repo);
  const opciones = useMemo(
    () =>
      catalogo.datos
        .filter((t) => t.activo && (incluir?.(t) ?? true))
        .map((t) => ({ valor: t.id, etiqueta: t.nombre }))
        .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es")),
    [catalogo.datos, incluir],
  );
  const sinTitular =
    !catalogo.cargando && !opciones.some((opcion) => opcion.valor === titularId);
  return (
    <>
      <div
        data-no-imprimir
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-borde bg-superficie px-4 py-2.5"
      >
        <Eye aria-hidden className="size-4 shrink-0 text-texto-secundario" />
        <Label htmlFor={id}>Ver como</Label>
        <div className="w-full sm:w-80">
          <SelectorBuscable
            id={id}
            opciones={opciones}
            valor={titularId}
            onChange={onElegir}
            marcador={catalogo.cargando ? "Cargando…" : "Elige a quién ver"}
            disabled={catalogo.cargando || opciones.length === 0}
          />
        </div>
        <p className="text-xs text-texto-secundario">
          Lo que hagas aquí queda en la bitácora a tu nombre.
        </p>
      </div>
      {sinTitular ? (
        <EmptyState
          icono={UserSearch}
          titulo={opciones.length === 0 ? "Aún no hay a quién ver" : "Elige a quién ver"}
          descripcion={
            opciones.length === 0
              ? "El portal se llena cuando haya registros activos en su catálogo."
              : "El portal se abre con los datos de la persona o empresa que elijas."
          }
        />
      ) : (
        children
      )}
    </>
  );
}

/**
 * Envuelve las pantallas de un portal externo. A quien supervisa los portales
 * le ofrece elegir como quién verlo; a un usuario externo no le agrega nada.
 * Al cambiar de titular, la pantalla se monta de nuevo: ningún filtro, diálogo
 * o selección del anterior pasa al siguiente.
 */
export function VistaComoTitular<T extends Titular>({
  portal,
  repo,
  incluir,
  children,
}: {
  portal: PortalExterno;
  repo: Repositorio<T>;
  /** Cuáles del catálogo se ofrecen; por omisión, todos los activos. */
  incluir?: (titular: T) => boolean;
  children: ReactNode;
}) {
  const { titularId, supervisa, elegir } = useTitularDePortal(portal);
  const pantalla = <Fragment key={titularId}>{children}</Fragment>;
  return supervisa ? (
    <PortalSupervisado
      repo={repo}
      incluir={incluir}
      titularId={titularId}
      onElegir={elegir}
    >
      {pantalla}
    </PortalSupervisado>
  ) : (
    pantalla
  );
}
