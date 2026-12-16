"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ScrollText } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { repoClientes } from "@/modulos/catalogos";
import {
  DIAS_POR_VENCER,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "@/modulos/inmuebles";
import { useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { TODAS } from "../../dominio/ocupacion";
import {
  ESTADOS_VISIBLES_CONTRATO,
  ETIQUETA_ESTADO_CONTRATO,
  TONO_ESTADO_CONTRATO,
  type EstadoVisibleContrato,
} from "../dominio/contratos";
import { ErrorDeDatos } from "../piezas";
import {
  FILTRO_INICIAL,
  conteosPorEstado,
  filasContratos,
  filtrarContratos,
  hayFiltros,
  indicadoresContratos,
  type FilaContrato,
  type FiltroContratos,
} from "./agregados";

const columnas: ColumnDef<FilaContrato>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.contrato.folio,
    cell: ({ row }) => (
      <span className="font-mono font-medium">{row.original.contrato.folio}</span>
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
      etiquetaCsv: "Local",
      valorCsv: (f) => `${f.local.codigo} · ${f.plaza.nombre}`,
    },
  },
  {
    id: "cliente",
    header: "Cliente",
    accessorFn: (f) => f.cliente ?? "Cliente no encontrado",
  },
  {
    id: "inicio",
    header: "Inicio",
    accessorFn: (f) => f.contrato.inicio,
    cell: ({ row }) => formatFecha(row.original.contrato.inicio),
  },
  {
    id: "fin",
    header: "Fin",
    accessorFn: (f) => f.contrato.fin,
    cell: ({ row }) => formatFecha(row.original.contrato.fin),
  },
  {
    id: "renta",
    header: "Renta",
    accessorFn: (f) => f.contrato.rentaMensual,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Renta mensual (MXN)" },
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_ESTADO_CONTRATO[f.estado],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_ESTADO_CONTRATO[row.original.estado]}
        etiqueta={ETIQUETA_ESTADO_CONTRATO[row.original.estado]}
      />
    ),
  },
];

/** Contratos de renta: indicadores, filtros por estado y plaza y exportación. */
export function PantallaContratos() {
  const router = useRouter();
  const { sucursalActivaId } = useSesion();
  const contratos = useLista(repoContratos);
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const clientes = useLista(repoClientes);
  const hoy = hoyReal();
  const [filtroGuardado, setFiltroGuardado] = useState<{
    sucursalId: string | null;
    filtro: FiltroContratos;
  }>({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });

  // El filtro se guarda con la sucursal en que se eligió: al cambiar de sucursal vuelve a empezar.
  const filtro =
    filtroGuardado.sucursalId === sucursalActivaId
      ? filtroGuardado.filtro
      : FILTRO_INICIAL;
  const cambiarFiltro = (cambio: Partial<FiltroContratos>) =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: { ...filtro, ...cambio } });
  const limpiar = () =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });

  const listas = [contratos, locales, plazas, clientes];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const filas = useMemo(
    () =>
      filasContratos(contratos.datos, locales.datos, plazas.datos, clientes.datos, hoy),
    [contratos.datos, locales.datos, plazas.datos, clientes.datos, hoy],
  );
  const visibles = filtrarContratos(filas, filtro);
  const indicadores = indicadoresContratos(filas);
  const conteos = conteosPorEstado(filas);
  const opcionesEstado: readonly {
    valor: EstadoVisibleContrato | typeof TODAS;
    etiqueta: string;
    conteo: number;
  }[] = [
    { valor: TODAS, etiqueta: "Todos", conteo: filas.length },
    ...ESTADOS_VISIBLES_CONTRATO.map((estado) => ({
      valor: estado,
      etiqueta: ETIQUETA_ESTADO_CONTRATO[estado],
      conteo: conteos[estado],
    })).filter((opcion) => opcion.conteo > 0 || opcion.valor === filtro.estado),
  ];

  return (
    <>
      <PageHeader
        titulo="Contratos de renta"
        conteo={filas.length}
        descripcion="Contratos de los locales: en firma, vigentes, por vencer y sus renovaciones."
      />
      {error ? (
        <ErrorDeDatos error={error} />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Vigentes"
              valor={formatNumero(indicadores.vigentes)}
              subtexto={
                indicadores.vencidosSinRenovar > 0
                  ? `rigen hoy su local, con ${formatNumero(indicadores.vencidosSinRenovar)} ${indicadores.vencidosSinRenovar === 1 ? "vencido" : "vencidos"} sin renovar`
                  : "rigen hoy su local"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Por vencer"
              valor={formatNumero(indicadores.porVencer)}
              tono={indicadores.porVencer > 0 ? "alerta" : "neutro"}
              subtexto={`en ${DIAS_POR_VENCER} días o menos`}
              cargando={cargando}
              onClick={() => cambiarFiltro({ estado: "POR_VENCER" })}
              activo={filtro.estado === "POR_VENCER"}
            />
            <KpiCard
              etiqueta="En firma"
              valor={formatNumero(indicadores.enFirma)}
              subtexto="esperan su firma"
              cargando={cargando}
              onClick={() => cambiarFiltro({ estado: "EN_FIRMA" })}
              activo={filtro.estado === "EN_FIRMA"}
            />
            <KpiCard
              etiqueta="Renta mensual vigente"
              valor={<MoneyAmount valor={indicadores.rentaVigente} />}
              subtexto="sin los que aún no inician"
              cargando={cargando}
            />
          </KpiRow>
          <BarraFiltros onLimpiar={hayFiltros(filtro) ? limpiar : undefined}>
            <PillsFiltro<EstadoVisibleContrato | typeof TODAS>
              etiqueta="Estado del contrato"
              valor={filtro.estado}
              onChange={(estado) => cambiarFiltro({ estado })}
              opciones={opcionesEstado}
            />
            <Select
              items={{
                [TODAS]: "Todas las plazas",
                ...Object.fromEntries(plazas.datos.map((p) => [p.id, p.nombre])),
              }}
              value={filtro.plazaId}
              onValueChange={(valor) => cambiarFiltro({ plazaId: valor ?? TODAS })}
            >
              <SelectTrigger aria-label="Filtrar por plaza" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas las plazas</SelectItem>
                {plazas.datos.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(f) => f.contrato.id}
            busqueda={{ marcador: "Buscar folio, local o cliente" }}
            exportar={{ nombreArchivo: "contratos-de-renta" }}
            onFilaClick={(f) => router.push(`/inmuebles/contratos/${f.contrato.folio}`)}
            filtrosActivos={hayFiltros(filtro)}
            onLimpiarFiltros={limpiar}
            ocultarEnMovil={["inicio", "cliente"]}
            vacio={
              <EmptyState
                icono={ScrollText}
                titulo="Todavía no hay contratos"
                descripcion="Los contratos nacen al generarlos desde una cotización con sus candados en orden."
              />
            }
          />
        </div>
      )}
    </>
  );
}
