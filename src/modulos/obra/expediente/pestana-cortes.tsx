"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  MoneyAmount,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA } from "@/modulos/catalogos";
import { formatFecha, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { SelectFiltro } from "../comun/piezas";
import type { ContextoExpediente } from "./contexto";
import {
  ESTADO_CORTE,
  OPCIONES_FILTRO_CORTES,
  conteoCortes,
  filasCortes,
  filtrarCortes,
  type FilaCorte,
  type FiltroCortes,
} from "./cortes";
import { DialogoCorte } from "./dialogo-corte";
import { PanelCorte } from "./panel-corte";

/** Cortes semanales del proyecto: captura, validación y rechazo. */
export function PestanaCortes({ contratos, cortes, usuarios, hoy }: ContextoExpediente) {
  const puedeCapturar = usePermiso("obra.cortes.capturar");
  const [filtro, setFiltro] = useState<FiltroCortes>("TODOS");
  const [contratoId, setContratoId] = useState<string | undefined>(undefined);
  const [capturando, setCapturando] = useState(false);
  const [abiertoId, setAbiertoId] = useState<string | null>(null);

  const filas = useMemo(
    () => filasCortes(filtrarCortes(cortes, filtro, contratoId), contratos, usuarios),
    [cortes, filtro, contratoId, contratos, usuarios],
  );
  const conteo = conteoCortes(cortes, contratoId);
  const abierta = useMemo(
    () => filasCortes(cortes, contratos, usuarios).find((f) => f.corte.id === abiertoId),
    [cortes, contratos, usuarios, abiertoId],
  );
  const hayFiltros = filtro !== "TODOS" || contratoId !== undefined;
  const limpiar = () => {
    setFiltro("TODOS");
    setContratoId(undefined);
  };

  const columnas: ColumnDef<FilaCorte>[] = [
    {
      id: "semana",
      header: "Semana",
      accessorFn: (f) => f.corte.semana,
      cell: ({ getValue }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(getValue<string>())}
        </span>
      ),
    },
    {
      id: "contrato",
      header: "Contrato",
      accessorFn: (f) => `${f.contrato.folio} ${ETIQUETA_PARTIDA[f.contrato.partida]}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-mono text-xs">{row.original.contrato.folio}</span>
          <span className="truncate text-xs text-texto-secundario">
            {ETIQUETA_PARTIDA[row.original.contrato.partida]}
          </span>
        </span>
      ),
    },
    {
      id: "importe",
      header: "Importe",
      accessorFn: (f) => f.importe,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "avance",
      header: "Avance de la semana",
      accessorFn: (f) => f.avanceSemana,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatPorcentaje(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha", valorCsv: (f) => formatPorcentaje(f.avanceSemana) },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ESTADO_CORTE[f.corte.estado].etiqueta,
      cell: ({ row }) => (
        <StatusChip
          tono={ESTADO_CORTE[row.original.corte.estado].tono}
          etiqueta={ESTADO_CORTE[row.original.corte.estado].etiqueta}
        />
      ),
    },
    {
      id: "capturo",
      header: "Capturó",
      accessorFn: (f) => f.capturo,
      cell: ({ getValue }) => <span className="truncate">{getValue<string>()}</span>,
    },
    {
      id: "valido",
      header: "Validó",
      accessorFn: (f) => f.valido,
      cell: ({ getValue }) => (
        <span className="truncate text-texto-secundario">{getValue<string>()}</span>
      ),
    },
  ];

  const botonCaptura = (
    <Button onClick={() => setCapturando(true)}>
      <Plus aria-hidden />
      Capturar corte
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      <BarraFiltros onLimpiar={hayFiltros ? limpiar : undefined}>
        <PillsFiltro<FiltroCortes>
          etiqueta="Estado del corte"
          valor={filtro}
          onChange={setFiltro}
          opciones={OPCIONES_FILTRO_CORTES.map((o) => ({
            ...o,
            conteo: conteo[o.valor],
          }))}
        />
      </BarraFiltros>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SelectFiltro
          etiqueta="Filtrar por contrato"
          todos="Todos los contratos"
          opciones={contratos.map((c) => ({
            valor: c.id,
            etiqueta: `${c.folio} · ${ETIQUETA_PARTIDA[c.partida]}`,
          }))}
          valor={contratoId}
          onChange={setContratoId}
          ancho="w-72"
        />
        <SoloConPermiso permiso="obra.cortes.capturar">{botonCaptura}</SoloConPermiso>
      </div>
      <DataTable
        columnas={columnas}
        datos={filas}
        idDeFila={(f) => f.corte.id}
        busqueda={{ marcador: "Buscar por contrato o persona" }}
        exportar={{ nombreArchivo: "cortes-semanales" }}
        onFilaClick={(f) => setAbiertoId(f.corte.id)}
        filaActivaId={abierta?.corte.id}
        filtrosActivos={hayFiltros}
        onLimpiarFiltros={limpiar}
        ocultarEnMovil={["avance", "capturo", "valido"]}
        vacio={
          <EmptyState
            icono={ClipboardList}
            titulo="Todavía no hay cortes"
            descripcion="Cada semana se captura lo ejecutado por contrato; control de obra lo valida."
            accion={puedeCapturar ? botonCaptura : undefined}
          />
        }
      />

      <PanelCorte
        fila={abierta}
        cortes={cortes}
        usuarios={usuarios}
        onCerrar={() => setAbiertoId(null)}
      />
      <DialogoCorte
        abierto={capturando}
        onAbiertoChange={setCapturando}
        contratos={contratos}
        cortes={cortes}
        hoy={hoy}
      />
    </div>
  );
}
