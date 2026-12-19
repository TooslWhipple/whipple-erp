"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Gavel } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import {
  repoDecisionesDeLicitacion,
  repoEscaneosDeLicitaciones,
  repoLicitacionesDeVenta,
} from "../datos/repositorios-venta";
import { PORTALES_SIMULADOS } from "../dominio/escaneo";
import {
  DIAS_DE_ALERTA_DE_CIERRE,
  ETIQUETA_ESTADO_LICITACION,
  decisionesDelMes,
  estadoVisible,
  puntuacionDeEncaje,
  type LicitacionDeVenta,
} from "../dominio/licitaciones-de-venta";
import {
  FILTROS_DE_LICITACIONES,
  conteoPorFiltro,
  decididasDelMes,
  pasaFiltro,
  porCerrarEnLaSemana,
  textoDeDecisionesDelMes,
  type FiltroDeLicitaciones,
} from "./agregados";
import { ChipsDeEncaje, NumeroDeEncaje } from "./chips-de-encaje";
import { EscaneoDiario } from "./escaneo-diario";
import { PanelPrepropuesta, type DetalleDeLicitacion } from "./panel-prepropuesta";

const NOMBRE_DE_PORTAL = new Map(PORTALES_SIMULADOS.map((p) => [p.id, p.nombre]));

/**
 * Licitaciones de venta (sub-plan 13b del catálogo 88, captura p06-3): el
 * escaneo diario de portales, las licitaciones con su encaje y la
 * pre-propuesta que «IA sugiere» para que una persona valide, ajuste o
 * descarte. El escaneo y las sugerencias son de demostración.
 */
export function PantallaLicitacionesDeVenta({
  licitacionInicial,
}: {
  licitacionInicial?: string;
}) {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const licitaciones = useLista(repoLicitacionesDeVenta);
  const decisiones = useLista(repoDecisionesDeLicitacion);
  const escaneos = useLista(repoEscaneosDeLicitaciones);
  const productos = useLista(repoProductos);
  const usuarios = useLista(repoUsuarios);
  const consultas = [licitaciones, decisiones, escaneos, productos, usuarios];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;

  const [filtro, setFiltro] = useState<FiltroDeLicitaciones>("TODAS");
  const [seleccionadaId, setSeleccionadaId] = useState<string | undefined>(
    licitacionInicial,
  );

  const conteo = conteoPorFiltro(licitaciones.datos, hoy);
  const visibles = licitaciones.datos
    .filter((l) => pasaFiltro(estadoVisible(l, hoy), filtro))
    .sort((a, b) => a.cierre.localeCompare(b.cierre) || a.folio.localeCompare(b.folio));
  const escaneoDeHoy = escaneos.datos.find((e) => e.fecha === hoy);

  const seleccionada = licitaciones.datos.find((l) => l.id === seleccionadaId);
  const detalle: DetalleDeLicitacion | undefined =
    seleccionada && !cargando
      ? {
          licitacion: seleccionada,
          portal: NOMBRE_DE_PORTAL.get(seleccionada.portalId) ?? seleccionada.portalId,
          decisiones: decisiones.datos
            .filter((d) => d.licitacionId === seleccionada.id)
            .sort((a, b) => b.fecha.localeCompare(a.fecha)),
          nombreDeUsuario: new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
          nombreDeProducto: new Map(productos.datos.map((p) => [p.id, p.descripcion])),
        }
      : undefined;

  const columnas: ColumnDef<LicitacionDeVenta>[] = [
    {
      id: "encaje",
      header: "Encaje",
      accessorFn: (l) => puntuacionDeEncaje(l.valoraciones),
      cell: ({ row }) => (
        <NumeroDeEncaje encaje={puntuacionDeEncaje(row.original.valoraciones)} />
      ),
    },
    {
      id: "licitacion",
      header: "Licitación",
      accessorFn: (l) => `${l.folio} ${l.titulo} ${l.convocante}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <span className="font-medium break-words">{row.original.titulo}</span>
          <span className="text-xs break-words text-texto-secundario">
            {row.original.convocante} ·{" "}
            {NOMBRE_DE_PORTAL.get(row.original.portalId) ?? row.original.portalId} ·
            cierre {formatFecha(row.original.cierre)}
          </span>
          <span className="font-mono text-xs text-texto-terciario">
            {row.original.folio}
          </span>
        </div>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (l) => ETIQUETA_ESTADO_LICITACION[estadoVisible(l, hoy)].etiqueta,
      cell: ({ row }) => {
        const estado = ETIQUETA_ESTADO_LICITACION[estadoVisible(row.original, hoy)];
        return <StatusChip tono={estado.tono} etiqueta={estado.etiqueta} />;
      },
    },
    {
      id: "criterios",
      header: "Criterios",
      enableSorting: false,
      cell: ({ row }) => <ChipsDeEncaje valoraciones={row.original.valoraciones} />,
    },
  ];

  const sinLicitaciones = !cargando && licitaciones.datos.length === 0;
  const registradas = decisionesDelMes(decisiones.datos, hoy);
  const porCerrar = porCerrarEnLaSemana(licitaciones.datos, hoy);

  return (
    <>
      <PageHeader
        titulo="Licitaciones de venta"
        conteo={cargando ? undefined : licitaciones.datos.length}
        descripcion="Oportunidades detectadas en portales de compras: el análisis sugiere si conviene participar y una persona decide."
        acciones={<InsigniaDemostracion />}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <EscaneoDiario escaneoDeHoy={escaneoDeHoy} cargando={cargando} hoy={hoy} />
          <KpiRow>
            <KpiCard
              etiqueta="Por validar"
              valor={formatNumero(conteo.POR_VALIDAR)}
              cargando={cargando}
              onClick={() => setFiltro("POR_VALIDAR")}
              activo={filtro === "POR_VALIDAR"}
            />
            <KpiCard
              etiqueta={`Por cerrar en ${formatCantidad(DIAS_DE_ALERTA_DE_CIERRE, "día", "días")}`}
              valor={formatNumero(porCerrar)}
              tono={porCerrar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Decididas este mes"
              valor={formatNumero(decididasDelMes(decisiones.datos, hoy))}
              subtexto={textoDeDecisionesDelMes(registradas)}
              cargando={cargando}
            />
          </KpiRow>
          {sinLicitaciones ? (
            <EmptyState
              icono={Gavel}
              titulo="Sin licitaciones de venta"
              descripcion="Cuando el escaneo diario encuentre oportunidades con posible encaje, aparecerán aquí."
            />
          ) : (
            <SectionCard
              titulo={
                <BarraFiltros>
                  <PillsFiltro<FiltroDeLicitaciones>
                    etiqueta="Estado"
                    valor={filtro}
                    onChange={setFiltro}
                    opciones={FILTROS_DE_LICITACIONES.map((f) => ({
                      valor: f.id,
                      etiqueta: f.etiqueta,
                      conteo: cargando ? undefined : conteo[f.id],
                    }))}
                  />
                </BarraFiltros>
              }
              sinPadding
            >
              <DataTable
                columnas={columnas}
                datos={visibles}
                cargando={cargando}
                busqueda={{ marcador: "Buscar folio, título o convocante" }}
                idDeFila={(l) => l.id}
                filaActivaId={seleccionadaId}
                onFilaClick={(l) => setSeleccionadaId(l.id)}
                ocultarEnMovil={["criterios"]}
                vacio={
                  <EmptyState
                    icono={Gavel}
                    titulo="Sin licitaciones con este estado"
                    descripcion="Elige otro filtro para ver las demás."
                  />
                }
              />
            </SectionCard>
          )}
        </div>
      )}
      <PanelPrepropuesta
        detalle={detalle}
        hoy={hoy}
        onCerrar={() => setSeleccionadaId(undefined)}
      />
    </>
  );
}
