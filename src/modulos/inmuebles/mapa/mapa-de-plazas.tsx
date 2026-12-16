"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Building2 } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  Mapa,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { repoLocales, repoPlazas } from "../datos/repositorios";
import {
  ETIQUETA_RANGO_OCUPACION,
  RANGOS_OCUPACION,
  TODAS,
  TONO_RANGO_OCUPACION,
  ciudadesDe,
} from "../dominio/ocupacion";
import {
  ORDENES_LISTA,
  filtrarPorCiudad,
  kpisMapa,
  ordenarPlazasMapa,
  pinesDePlazas,
  resumirPlazasMapa,
  type OrdenLista,
  type PlazaMapa,
} from "./agregados";

function Leyenda() {
  return (
    <ul
      aria-label="Leyenda del mapa"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-texto-secundario"
    >
      {RANGOS_OCUPACION.map((rango) => (
        <li key={rango}>
          <StatusChip
            tono={TONO_RANGO_OCUPACION[rango]}
            etiqueta={`Ocupación ${ETIQUETA_RANGO_OCUPACION[rango].toLowerCase()}`}
          />
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rotate-45 rounded-xs bg-neutro" />
        En preventa
      </li>
      <li>El número es el % de locales ocupados.</li>
    </ul>
  );
}

function FilaPlaza({
  plaza,
  elegida,
  verDetalle,
  onElegir,
}: {
  plaza: PlazaMapa;
  elegida: boolean;
  verDetalle: boolean;
  onElegir: () => void;
}) {
  return (
    <li
      className={cn("border-b border-borde last:border-b-0", elegida && "bg-marca-sutil")}
    >
      <button
        type="button"
        aria-pressed={elegida}
        onClick={onElegir}
        className="flex w-full cursor-pointer flex-col gap-1.5 px-4 py-3 text-left"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-texto">
            {plaza.plaza.nombre}
          </span>
          <span className="shrink-0 text-xs text-texto-secundario">
            {plaza.plaza.ciudad}
          </span>
        </span>
        {plaza.rango ? (
          <BarraProgreso
            valor={plaza.ocupacion}
            tono={TONO_RANGO_OCUPACION[plaza.rango]}
            etiqueta={`Ocupación de ${plaza.plaza.nombre}`}
          />
        ) : (
          <span className="text-xs text-texto-secundario">En preventa</span>
        )}
        <span className="text-xs text-texto-secundario tabular-nums">
          {formatNumero(plaza.totalLocales)} locales · {formatNumero(plaza.porColocar)}{" "}
          por colocar
        </span>
      </button>
      {elegida && verDetalle ? (
        <div className="px-4 pb-3">
          <Link
            href={`/inmuebles/plazas/${plaza.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Ver plano de locales
            <ArrowRight aria-hidden />
          </Link>
        </div>
      ) : null}
    </li>
  );
}

/**
 * Mapa de plazas: un pin por plaza con su ocupación, indicadores de las plazas
 * en operación, filtro por ciudad y una lista lateral ordenable. Elegir una
 * plaza la resalta en el mapa y en la lista.
 */
export function PantallaMapaDePlazas() {
  const clienteConsultas = useQueryClient();
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const planoPrendido = useSolucionActiva("plano-de-locales");
  const puedeVerPlazas = usePermiso("inmuebles.plazas.ver");
  const [ciudad, setCiudad] = useState<string>(TODAS);
  const [orden, setOrden] = useState<OrdenLista>("OCUPACION");
  const [seleccionId, setSeleccionId] = useState<string | null>(null);

  const error = plazas.error ?? locales.error;
  const cargando = plazas.cargando || locales.cargando;

  const resumen = useMemo(
    () => resumirPlazasMapa(plazas.datos, locales.datos),
    [plazas.datos, locales.datos],
  );
  const ciudades = ciudadesDe(plazas.datos);
  const ciudadVigente = ciudades.includes(ciudad) ? ciudad : TODAS;
  const visibles = filtrarPorCiudad(resumen, ciudadVigente);
  const kpis = kpisMapa(visibles);
  const lista = ordenarPlazasMapa(visibles, orden);
  // La plaza elegida deja de estarlo si el filtro o la sucursal la sacan de la vista.
  const elegidaId = visibles.some((p) => p.id === seleccionId) ? seleccionId : null;
  const opcionesCiudad = [
    { valor: TODAS, etiqueta: "Todas", conteo: resumen.length },
    ...ciudades.map((c) => ({
      valor: c,
      etiqueta: c,
      conteo: resumen.filter((p) => p.plaza.ciudad === c).length,
    })),
  ];

  return (
    <>
      <PageHeader
        titulo="Mapa de plazas"
        conteo={kpis.plazas}
        descripcion="Dónde están las plazas y qué tan ocupadas están."
      />

      <KpiRow>
        <KpiCard
          etiqueta="Plazas"
          valor={formatNumero(kpis.plazas)}
          subtexto={`en ${formatNumero(kpis.ciudades)} ${kpis.ciudades === 1 ? "ciudad" : "ciudades"}`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ocupación"
          valor={formatPorcentaje(kpis.ocupacion, 0)}
          subtexto="de las plazas en operación"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por colocar"
          valor={formatNumero(kpis.porColocar)}
          subtexto="locales disponibles o en preventa"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="En preventa"
          valor={formatNumero(kpis.enPreventa)}
          subtexto={kpis.enPreventa === 1 ? "plaza" : "plazas"}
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
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros
            onLimpiar={ciudadVigente !== TODAS ? () => setCiudad(TODAS) : undefined}
          >
            <PillsFiltro<string>
              etiqueta="Ciudad"
              valor={ciudadVigente}
              onChange={setCiudad}
              opciones={opcionesCiudad}
            />
          </BarraFiltros>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
            <div className="flex flex-col gap-3">
              <Mapa
                pines={pinesDePlazas(visibles)}
                seleccionadoId={elegidaId}
                onSeleccionar={setSeleccionId}
                altura={520}
                etiqueta="Mapa de plazas"
              />
              <Leyenda />
            </div>
            <SectionCard
              titulo="Plazas"
              sinPadding
              extra={
                <SegmentedControl<OrdenLista>
                  etiqueta="Ordenar la lista por"
                  opciones={ORDENES_LISTA}
                  valor={orden}
                  onChange={setOrden}
                />
              }
            >
              {!cargando && lista.length === 0 ? (
                <EmptyState
                  icono={Building2}
                  titulo="Sin plazas que mostrar"
                  descripcion="Las plazas de la sucursal aparecen aquí con su ocupación."
                />
              ) : (
                <ul aria-label="Plazas del mapa" className="max-h-130 overflow-y-auto">
                  {lista.map((plaza) => (
                    <FilaPlaza
                      key={plaza.id}
                      plaza={plaza}
                      elegida={plaza.id === elegidaId}
                      verDetalle={planoPrendido && puedeVerPlazas}
                      onElegir={() => setSeleccionId(plaza.id)}
                    />
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </div>
      )}
    </>
  );
}
