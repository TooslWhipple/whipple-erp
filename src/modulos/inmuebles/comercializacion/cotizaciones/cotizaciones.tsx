"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSignature, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { repoClientes } from "@/modulos/catalogos";
import { repoLocales, repoPlazas } from "@/modulos/inmuebles";
import { useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { TODAS } from "../../dominio/ocupacion";
import { ETIQUETA_RANGO_RENTA, TONO_RANGO_RENTA } from "../../dominio/rentas";
import { DIAS_COTIZACION_POR_VENCER } from "../alertas";
import { repoCotizaciones } from "../datos/repositorios";
import {
  ESTADOS_COTIZACION,
  ETIQUETA_ESTADO_COTIZACION,
  TONO_ESTADO_COTIZACION,
  cotizacionesVisibles,
} from "../dominio/cotizacion";
import type { EstadoCotizacion } from "../dominio/tipos";
import { ErrorDeDatos, useAlcanceCotizaciones } from "../piezas";
import {
  FILTRO_INICIAL,
  filasCotizaciones,
  filtrarCotizaciones,
  hayFiltros,
  indicadoresCotizaciones,
  type FilaCotizacion,
  type FiltroCotizaciones,
} from "./agregados";
import { VistaExcepciones } from "./excepciones";

const PESTANAS = ["cotizaciones", "excepciones"] as const;

const columnas: ColumnDef<FilaCotizacion>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.cotizacion.folio,
    cell: ({ row }) => (
      <span className="font-mono font-medium">{row.original.cotizacion.folio}</span>
    ),
  },
  {
    id: "local",
    header: "Local",
    accessorFn: (f) => `${f.local.codigo} ${f.plaza.nombre}`,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-texto">{row.original.local.codigo}</span>
        <span className="truncate text-xs text-texto-secundario">
          {row.original.plaza.nombre}
        </span>
      </span>
    ),
    meta: {
      textoLargo: true,
      etiquetaCsv: "Local",
      valorCsv: (f) => `${f.local.codigo} · ${f.plaza.nombre}`,
    },
  },
  {
    id: "arrendatario",
    header: "Arrendatario",
    accessorFn: (f) => f.arrendatario ?? "Cliente no encontrado",
    cell: ({ row }) => (
      <span className="block max-w-48 truncate">
        {row.original.arrendatario ?? "Cliente no encontrado"}
        <span className="block truncate text-xs text-texto-secundario">
          {row.original.cotizacion.nombreComercial}
        </span>
      </span>
    ),
  },
  { id: "vendedor", header: "Vendedor", accessorFn: (f) => f.vendedor ?? "—" },
  {
    id: "renta",
    header: "Renta",
    accessorFn: (f) => f.cotizacion.rentaMensual,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Renta mensual (MXN)" },
  },
  {
    id: "minimo",
    header: "Contra el mínimo",
    accessorFn: (f) => f.contraMinimo.diferencia,
    cell: ({ row }) => (
      <span className="inline-flex flex-col items-end gap-0.5">
        <span className="inline-flex items-center gap-1.5">
          <MoneyAmount valor={row.original.contraMinimo.diferencia} conSigno />
          <span className="text-xs text-texto-secundario tabular-nums">
            {formatPorcentaje(row.original.contraMinimo.diferenciaPct / 100)}
          </span>
        </span>
        {row.original.contraMinimo.rango === "BAJO_MINIMO" ? (
          <StatusChip
            tono={TONO_RANGO_RENTA.BAJO_MINIMO}
            etiqueta={ETIQUETA_RANGO_RENTA.BAJO_MINIMO}
          />
        ) : null}
      </span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Contra el mínimo (MXN)" },
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_ESTADO_COTIZACION[f.cotizacion.estado],
    cell: ({ row }) => (
      <span className="flex flex-col items-start gap-0.5">
        <StatusChip
          tono={TONO_ESTADO_COTIZACION[row.original.cotizacion.estado]}
          etiqueta={ETIQUETA_ESTADO_COTIZACION[row.original.cotizacion.estado]}
        />
        <span
          className={
            row.original.porVencer
              ? "text-xs font-medium text-atencion"
              : "text-xs text-texto-secundario"
          }
        >
          hasta {formatFecha(row.original.cotizacion.vigenteHasta)}
        </span>
      </span>
    ),
    meta: {
      etiquetaCsv: "Estado y vigencia",
      valorCsv: (f) =>
        `${ETIQUETA_ESTADO_COTIZACION[f.cotizacion.estado]} · vigente hasta ${f.cotizacion.vigenteHasta}`,
    },
  },
];

/**
 * Cotizaciones de renta (decisión 10): indicadores, filtros por estado y
 * vendedor y la vista Excepciones. Un vendedor ve solo las suyas.
 */
export function PantallaCotizaciones() {
  const router = useRouter();
  const { sucursalActivaId } = useSesion();
  const { usuarioId, veTodas } = useAlcanceCotizaciones();
  const veExcepciones = usePermiso("inmuebles.excepciones.ver");
  const cotizaciones = useLista(repoCotizaciones);
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const hoy = hoyReal();
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number]>("cotizaciones");
  const [filtroGuardado, setFiltroGuardado] = useState<{
    sucursalId: string | null;
    filtro: FiltroCotizaciones;
  }>({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });

  // El filtro se guarda con la sucursal en que se eligió: al cambiar de sucursal vuelve a empezar.
  const filtro =
    filtroGuardado.sucursalId === sucursalActivaId
      ? filtroGuardado.filtro
      : FILTRO_INICIAL;
  const cambiarFiltro = (cambio: Partial<FiltroCotizaciones>) =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: { ...filtro, ...cambio } });
  const limpiar = () =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });

  const listas = [cotizaciones, locales, plazas, clientes, usuarios];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const filas = useMemo(
    () =>
      filasCotizaciones(
        cotizacionesVisibles(cotizaciones.datos, usuarioId, veTodas),
        locales.datos,
        plazas.datos,
        clientes.datos,
        usuarios.datos,
        hoy,
      ),
    [
      cotizaciones.datos,
      usuarioId,
      veTodas,
      locales.datos,
      plazas.datos,
      clientes.datos,
      usuarios.datos,
      hoy,
    ],
  );
  const visibles = filtrarCotizaciones(filas, filtro);
  const indicadores = indicadoresCotizaciones(filas);
  const vendedores = usuarios.datos.filter((u) =>
    filas.some((f) => f.cotizacion.vendedorId === u.id),
  );

  const opcionesEstado: readonly {
    valor: EstadoCotizacion | typeof TODAS;
    etiqueta: string;
    conteo: number;
  }[] = [
    { valor: TODAS, etiqueta: "Todas", conteo: filas.length },
    ...ESTADOS_COTIZACION.map((estado) => ({
      valor: estado,
      etiqueta: ETIQUETA_ESTADO_COTIZACION[estado],
      conteo: filas.filter((f) => f.cotizacion.estado === estado).length,
    })),
  ];

  const lista = error ? (
    <ErrorDeDatos error={error} />
  ) : (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard
          etiqueta="Abiertas"
          valor={formatNumero(indicadores.abiertas)}
          subtexto="en borrador o enviadas"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Bajo el mínimo"
          valor={formatNumero(indicadores.bajoMinimo)}
          tono={indicadores.bajoMinimo > 0 ? "alerta" : "neutro"}
          subtexto="abiertas que pedirán excepción"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por vencer"
          valor={formatNumero(indicadores.porVencer)}
          tono={indicadores.porVencer > 0 ? "alerta" : "neutro"}
          subtexto={`enviadas a ${DIAS_COTIZACION_POR_VENCER} días o menos`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Renta en negociación"
          valor={<MoneyAmount valor={indicadores.rentaEnNegociacion} />}
          subtexto="mensual de las abiertas"
          cargando={cargando}
        />
      </KpiRow>
      <BarraFiltros onLimpiar={hayFiltros(filtro) ? limpiar : undefined}>
        <PillsFiltro<EstadoCotizacion | typeof TODAS>
          etiqueta="Estado de la cotización"
          valor={filtro.estado}
          onChange={(estado) => cambiarFiltro({ estado })}
          opciones={opcionesEstado}
        />
        {veTodas ? (
          <Select
            items={{
              [TODAS]: "Todos los vendedores",
              ...Object.fromEntries(vendedores.map((u) => [u.id, u.nombre])),
            }}
            value={filtro.vendedorId}
            onValueChange={(valor) => cambiarFiltro({ vendedorId: valor ?? TODAS })}
          >
            <SelectTrigger aria-label="Filtrar por vendedor" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todos los vendedores</SelectItem>
              {vendedores.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </BarraFiltros>
      <DataTable
        columnas={columnas}
        datos={visibles}
        cargando={cargando}
        idDeFila={(f) => f.cotizacion.id}
        busqueda={{ marcador: "Buscar folio, local o arrendatario" }}
        exportar={{ nombreArchivo: "cotizaciones-de-renta" }}
        onFilaClick={(f) => router.push(`/inmuebles/cotizaciones/${f.cotizacion.folio}`)}
        filtrosActivos={hayFiltros(filtro)}
        onLimpiarFiltros={limpiar}
        ocultarEnMovil={["vendedor"]}
        vacio={
          <EmptyState
            icono={FileSignature}
            titulo="Todavía no hay cotizaciones"
            descripcion="Cotiza un local disponible desde aquí o desde su ficha en Plazas y locales."
          />
        }
      />
    </div>
  );

  return (
    <>
      <PageHeader
        titulo="Cotizaciones de renta"
        conteo={filas.length}
        descripcion={
          veTodas
            ? "Cotizaciones de locales con sus candados, la excepción de precio y el contrato."
            : "Tus cotizaciones de locales con sus candados, la excepción de precio y el contrato."
        }
        acciones={
          <SoloConPermiso permiso="inmuebles.cotizaciones.crear">
            <Link href="/inmuebles/cotizaciones/nueva" className={buttonVariants()}>
              <Plus aria-hidden />
              Nueva cotización
            </Link>
          </SoloConPermiso>
        }
      />
      {veExcepciones ? (
        <Tabs
          value={pestana}
          onValueChange={(valor) =>
            setPestana(PESTANAS.find((p) => p === valor) ?? "cotizaciones")
          }
        >
          <TabsList>
            <TabsTrigger value="cotizaciones">Cotizaciones</TabsTrigger>
            <TabsTrigger value="excepciones">Excepciones</TabsTrigger>
          </TabsList>
          <TabsContent value="cotizaciones">{lista}</TabsContent>
          <TabsContent value="excepciones">
            <VistaExcepciones />
          </TabsContent>
        </Tabs>
      ) : (
        lista
      )}
    </>
  );
}
