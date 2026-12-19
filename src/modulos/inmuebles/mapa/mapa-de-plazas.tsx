"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Building2, MessagesSquare } from "lucide-react";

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
import { useEsAccesible } from "@/components/layout/use-es-accesible";
import { buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { repoContratos, repoLocales, repoPlazas } from "../datos/repositorios";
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
  kpisPanorama,
  masDisponibilidad,
  ocupacionPorCiudad,
  ordenarPlazasMapa,
  pinesDePlazas,
  resumirPlazasMapa,
  soloConDisponibilidad,
  type OrdenLista,
  type PlazaMapa,
} from "./agregados";

/** La ruta del asistente de plazas (sub-plan 21d). */
const RUTA_ASISTENTE = "/copiloto/plazas";

type Vista = "MAPA" | "LISTA";

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "MAPA", etiqueta: "Mapa" },
  { valor: "LISTA", etiqueta: "Lista" },
];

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
          {formatCantidad(plaza.totalLocales, "local", "locales")} ·{" "}
          {formatNumero(plaza.porColocar)} por colocar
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

function PanelOcupacionPorCiudad({
  plazas,
  cargando,
}: {
  plazas: readonly PlazaMapa[];
  cargando: boolean;
}) {
  const porCiudad = ocupacionPorCiudad(plazas);
  return (
    <SectionCard
      titulo="Ocupación por ciudad"
      extra={<span className="text-xs text-texto-secundario">locales en operación</span>}
    >
      {cargando ? (
        <p className="text-sm text-texto-secundario">Cargando…</p>
      ) : porCiudad.length === 0 ? (
        <p className="text-sm text-texto-secundario">
          Ninguna plaza en operación a la vista.
        </p>
      ) : (
        <ul aria-label="Ocupación por ciudad" className="flex flex-col gap-2">
          {porCiudad.map((fila) => (
            <li
              key={fila.ciudad}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-3"
            >
              <span className="truncate text-sm text-texto">
                {fila.ciudad}
                <span className="text-xs text-texto-secundario"> · {fila.plazas}</span>
              </span>
              <BarraProgreso
                valor={fila.ocupacion}
                tono={TONO_RANGO_OCUPACION[fila.rango]}
                etiqueta={`Ocupación en ${fila.ciudad}`}
              />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function PanelMasDisponibilidad({
  plazas,
  cargando,
  elegidaId,
  onElegir,
}: {
  plazas: readonly PlazaMapa[];
  cargando: boolean;
  elegidaId: string | null;
  onElegir: (id: string) => void;
}) {
  const lista = masDisponibilidad(plazas);
  return (
    <SectionCard titulo="Más disponibilidad" sinPadding>
      {cargando ? (
        <p className="p-4 text-sm text-texto-secundario">Cargando…</p>
      ) : lista.length === 0 ? (
        <p className="p-4 text-sm text-texto-secundario">
          Ninguna plaza a la vista tiene locales por colocar.
        </p>
      ) : (
        <ul aria-label="Plazas con más disponibilidad">
          {lista.map(({ plaza, preventa, etiqueta }) => (
            <li
              key={plaza.id}
              className={cn(
                "border-b border-borde last:border-b-0",
                plaza.id === elegidaId && "bg-marca-sutil",
              )}
            >
              <button
                type="button"
                aria-pressed={plaza.id === elegidaId}
                onClick={() => onElegir(plaza.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-texto">
                    {plaza.plaza.nombre}
                  </span>
                  <span className="block truncate text-xs text-texto-secundario">
                    {plaza.plaza.ciudad} ·{" "}
                    {formatCantidad(plaza.totalLocales, "local", "locales")}
                  </span>
                </span>
                <StatusChip tono={preventa ? "morado" : "verde"} etiqueta={etiqueta} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/**
 * Mapa de plazas: el panorama de la cartera (plazas, locales, ocupación, por
 * colocar, cobranza del mes y contratos por vencer), un pin por plaza con su
 * ocupación, filtros por ciudad y por disponibilidad, la vista de mapa o de
 * lista, y los paneles de ocupación por ciudad y de más disponibilidad.
 * Elegir una plaza la resalta en el mapa y en las listas.
 */
export function PantallaMapaDePlazas() {
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const cuentas = useLista(repoCuentasPorCobrar);
  const planoPrendido = useSolucionActiva("plano-de-locales");
  const puedeVerPlazas = usePermiso("inmuebles.plazas.ver");
  const conCobranza = useSolucionActiva("cobranza-de-rentas");
  const puedeVerRentas = usePermiso("inmuebles.rentas.ver");
  const esAccesible = useEsAccesible();
  const [ciudad, setCiudad] = useState<string>(TODAS);
  const [conDisponibilidad, setConDisponibilidad] = useState(false);
  const [vista, setVista] = useState<Vista>("MAPA");
  const [orden, setOrden] = useState<OrdenLista>("OCUPACION");
  const [seleccionId, setSeleccionId] = useState<string | null>(null);

  const consultas = [plazas, locales, contratos, cuentas];
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const cargando = consultas.some((consulta) => consulta.cargando);

  const resumen = useMemo(
    () => resumirPlazasMapa(plazas.datos, locales.datos),
    [plazas.datos, locales.datos],
  );
  const ciudades = ciudadesDe(plazas.datos);
  const ciudadVigente = ciudades.includes(ciudad) ? ciudad : TODAS;
  const deLaCiudad = filtrarPorCiudad(resumen, ciudadVigente);
  const visibles = conDisponibilidad ? soloConDisponibilidad(deLaCiudad) : deLaCiudad;
  const kpis = kpisPanorama(visibles, contratos.datos, cuentas.datos, fechaHoy);
  const lista = ordenarPlazasMapa(visibles, orden);
  // La plaza elegida deja de estarlo si los filtros o la sucursal la sacan de la vista.
  const elegidaId = visibles.some((p) => p.id === seleccionId) ? seleccionId : null;
  const elegida = visibles.find((p) => p.id === elegidaId);
  const verDetalle = planoPrendido && puedeVerPlazas;
  const opcionesCiudad = [
    { valor: TODAS, etiqueta: "Todas", conteo: resumen.length },
    ...ciudades.map((c) => ({
      valor: c,
      etiqueta: c,
      conteo: resumen.filter((p) => p.plaza.ciudad === c).length,
    })),
  ];
  const filtrado = ciudadVigente !== TODAS || conDisponibilidad;

  const listaDePlazas = (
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
          descripcion={
            filtrado
              ? "Ninguna plaza cumple los filtros. Limpia los filtros para verlas todas."
              : "Las plazas de la sucursal aparecen aquí con su ocupación."
          }
        />
      ) : (
        <ul aria-label="Plazas del mapa">
          {lista.map((plaza) => (
            <FilaPlaza
              key={plaza.id}
              plaza={plaza}
              elegida={plaza.id === elegidaId}
              verDetalle={verDetalle}
              onElegir={() => setSeleccionId(plaza.id)}
            />
          ))}
        </ul>
      )}
    </SectionCard>
  );

  return (
    <>
      <PageHeader
        titulo="Mapa de plazas"
        conteo={kpis.plazas}
        descripcion="Dónde están las plazas, qué tan ocupadas están y dónde hay locales por colocar."
        acciones={
          esAccesible(RUTA_ASISTENTE) ? (
            <Link
              href={RUTA_ASISTENTE}
              className={buttonVariants({ variant: "outline" })}
            >
              <MessagesSquare aria-hidden />
              Pregúntale a tus datos
            </Link>
          ) : null
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Plazas"
          valor={formatNumero(kpis.plazas)}
          subtexto={`en ${formatCantidad(kpis.ciudades, "ciudad", "ciudades")}`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Locales totales"
          valor={formatNumero(kpis.locales)}
          subtexto={`${formatCantidad(kpis.enPreventa, "plaza", "plazas")} en preventa`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ocupación (en operación)"
          valor={formatPorcentaje(kpis.ocupacion)}
          subtexto="locales ocupados"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Locales disponibles"
          valor={formatNumero(kpis.porColocar)}
          subtexto="incluye plazas en preventa"
          cargando={cargando}
        />
        {conCobranza && puedeVerRentas ? (
          <KpiCard
            etiqueta="Cobranza del mes"
            valor={formatMonedaCompacta(kpis.facturadoDelMes)}
            subtexto={
              kpis.cobradoAlDia === null
                ? "facturado; sin rentas exigibles aún"
                : `facturado · ${formatPorcentaje(kpis.cobradoAlDia)} cobrado al día`
            }
            href="/inmuebles/cobranza-de-rentas"
            cargando={cargando}
          />
        ) : null}
        <KpiCard
          etiqueta="Contratos por vencer"
          valor={formatNumero(kpis.contratosPorVencer)}
          subtexto="próximos 90 días o vencidos"
          tono={kpis.contratosPorVencer > 0 ? "alerta" : "neutro"}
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
            onLimpiar={
              filtrado
                ? () => {
                    setCiudad(TODAS);
                    setConDisponibilidad(false);
                  }
                : undefined
            }
          >
            <PillsFiltro<string>
              etiqueta="Ciudad"
              valor={ciudadVigente}
              onChange={setCiudad}
              opciones={opcionesCiudad}
            />
            <label className="flex h-control items-center gap-2 text-sm text-texto-secundario">
              <Switch
                checked={conDisponibilidad}
                onCheckedChange={setConDisponibilidad}
                aria-label="Solo con disponibilidad"
              />
              Solo con disponibilidad
            </label>
            <SegmentedControl<Vista>
              etiqueta="Ver como"
              opciones={VISTAS}
              valor={vista}
              onChange={setVista}
            />
          </BarraFiltros>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
            <div className="flex min-w-0 flex-col gap-3">
              {vista === "MAPA" ? (
                <>
                  <Mapa
                    pines={pinesDePlazas(visibles)}
                    seleccionadoId={elegidaId}
                    onSeleccionar={setSeleccionId}
                    altura={520}
                    etiqueta="Mapa de plazas"
                  />
                  <Leyenda />
                  {elegida ? (
                    <SectionCard titulo="Plaza elegida" sinPadding>
                      <ul aria-label="Plaza elegida">
                        <FilaPlaza
                          plaza={elegida}
                          elegida
                          verDetalle={verDetalle}
                          onElegir={() => setSeleccionId(elegida.id)}
                        />
                      </ul>
                    </SectionCard>
                  ) : null}
                </>
              ) : (
                listaDePlazas
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <PanelOcupacionPorCiudad plazas={visibles} cargando={cargando} />
              <PanelMasDisponibilidad
                plazas={visibles}
                cargando={cargando}
                elegidaId={elegidaId}
                onElegir={setSeleccionId}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
