"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileCheck2, Plus, ShieldCheck } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy, mesDe, sumarMeses } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMesAnio,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCumplimientos, repoObligaciones } from "../datos/repositorios";
import {
  ESTADOS_CUMPLIMIENTO,
  ETIQUETA_ESTADO_CUMPLIMIENTO,
  ETIQUETA_PERIODICIDAD,
  TONO_ESTADO_CUMPLIMIENTO,
  conteoDelEstado,
  resumenDeCumplimiento,
  type EstadoCumplimiento,
} from "../dominio/cumplimiento";
import type { Obligacion } from "../dominio/tipos";
import {
  filasDeCumplimiento,
  filtrarPorEstado,
  mesDelProximoVencimiento,
  type FilaCumplimiento,
  type FiltroEstadoCumplimiento,
} from "./agregados";
import { DialogoObligacion } from "./dialogo-obligacion";
import { DialogoPresentar } from "./dialogo-presentar";

/** Meses que ofrece el selector hacia atrás y hacia adelante del mes en curso. */
const MESES_ALREDEDOR = 12;

function textoDias(fila: FilaCumplimiento): string {
  if (fila.estado === "CUMPLIDA") {
    return fila.cumplimiento?.fechaPresentacion
      ? `Presentada el ${formatFecha(fila.cumplimiento.fechaPresentacion)}`
      : "Presentada";
  }
  if (fila.dias === 0) return "Vence hoy";
  if (fila.dias > 0)
    return `Faltan ${formatNumero(fila.dias)} ${fila.dias === 1 ? "día" : "días"}`;
  const atraso = Math.abs(fila.dias);
  return `${formatNumero(atraso)} ${atraso === 1 ? "día" : "días"} de atraso`;
}

/**
 * Cumplimiento fiscal: el semáforo de las obligaciones que vencen en el mes
 * elegido (abre en el del próximo vencimiento) más los pendientes atrasados
 * de periodos anteriores. Los pendientes sin registro se calculan al leer.
 */
export function PantallaCumplimiento() {
  const obligaciones = useLista(repoObligaciones);
  const cumplimientos = useLista(repoCumplimientos);
  const usuarios = useLista(repoUsuarios);
  const { usuario } = useSesion();
  const puedeEditar = usePermiso("contabilidad.cumplimiento.editar");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [mesElegido, setMesElegido] = useState<string | null>(null);
  const [estado, setEstado] = useState<FiltroEstadoCumplimiento>("TODOS");
  const [presentando, setPresentando] = useState<FilaCumplimiento | null>(null);
  const [editando, setEditando] = useState<{ obligacion?: Obligacion } | null>(null);

  const consultas = [obligaciones, cumplimientos, usuarios];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const mes =
    mesElegido ??
    mesDelProximoVencimiento(obligaciones.datos, cumplimientos.datos, fechaHoy);
  const filas = useMemo(
    () => filasDeCumplimiento(obligaciones.datos, cumplimientos.datos, mes, fechaHoy),
    [obligaciones.datos, cumplimientos.datos, mes, fechaHoy],
  );
  const visibles = filtrarPorEstado(filas, estado);
  const resumen = resumenDeCumplimiento(filas.map((fila) => fila.estado));
  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const usuariosActivos = usuarios.datos.filter((u) => u.activo);
  const meses = Array.from({ length: MESES_ALREDEDOR * 2 + 1 }, (_, indice) =>
    mesDe(sumarMeses(`${mesDe(fechaHoy)}-01`, MESES_ALREDEDOR - indice)),
  );
  const itemsMes = Object.fromEntries(
    meses.map((opcion) => [opcion, formatMesAnio(opcion)]),
  );

  const porcentaje = (cantidad: number) =>
    resumen.total === 0 ? "—" : formatPorcentaje(cantidad / resumen.total, 0);

  function alternarEstado(objetivo: EstadoCumplimiento) {
    setEstado((actual) => (actual === objetivo ? "TODOS" : objetivo));
  }

  const columnas: ColumnDef<FilaCumplimiento>[] = [
    {
      id: "obligacion",
      header: "Obligación",
      accessorFn: (fila) => fila.obligacion.nombre,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{row.original.obligacion.nombre}</span>
          <span className="text-xs text-texto-secundario">
            {ETIQUETA_PERIODICIDAD[row.original.obligacion.periodicidad]}
          </span>
        </span>
      ),
    },
    {
      id: "periodo",
      header: "Periodo",
      accessorFn: (fila) => fila.etiquetaPeriodo,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>{row.original.etiquetaPeriodo}</span>
          {row.original.deOtroMes ? (
            <span className="text-xs text-texto-secundario">Pendiente anterior</span>
          ) : null}
        </span>
      ),
    },
    {
      id: "limite",
      header: "Fecha límite",
      accessorFn: (fila) => fila.fechaLimite,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="tabular-nums">{formatFecha(row.original.fechaLimite)}</span>
          {row.original.obligacion.diasGracia > 0 ? (
            <span className="text-xs text-texto-secundario">
              Con {row.original.obligacion.diasGracia}{" "}
              {row.original.obligacion.diasGracia === 1 ? "día hábil" : "días hábiles"} de
              gracia
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "dias",
      header: "Días",
      accessorFn: (fila) => fila.dias,
      cell: ({ row }) => (
        <span
          className={
            row.original.estado === "ATRASADA" ? "text-peligro" : "text-texto-secundario"
          }
        >
          {textoDias(row.original)}
        </span>
      ),
    },
    {
      id: "responsable",
      header: "Responsable",
      accessorFn: (fila) =>
        nombreUsuario.get(fila.obligacion.responsableId) ?? "Sin responsable",
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_CUMPLIMIENTO[fila.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_CUMPLIMIENTO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_CUMPLIMIENTO[row.original.estado]}
        />
      ),
    },
    ...(puedeEditar
      ? [
          {
            id: "acciones",
            header: () => <span className="sr-only">Acciones</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FilaCumplimiento } }) =>
              row.original.estado === "CUMPLIDA" ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(evento) => {
                    evento.stopPropagation();
                    setPresentando(row.original);
                  }}
                >
                  <FileCheck2 aria-hidden />
                  Marcar como presentada
                </Button>
              ),
            meta: { alinear: "derecha" as const },
          } satisfies ColumnDef<FilaCumplimiento>,
        ]
      : []),
  ];

  const botonNueva = (
    <Button onClick={() => setEditando({})}>
      <Plus aria-hidden />
      Nueva obligación
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Cumplimiento fiscal"
        conteo={obligaciones.datos.length}
        descripcion="El semáforo de las obligaciones fiscales: qué vence en el mes, qué está en riesgo y qué ya se presentó."
        acciones={
          <SoloConPermiso permiso="contabilidad.cumplimiento.editar">
            {botonNueva}
          </SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : !cargando && obligaciones.datos.length === 0 ? (
        <EmptyState
          icono={ShieldCheck}
          titulo="Todavía no hay obligaciones fiscales"
          descripcion="Registra las declaraciones y pagos que presentas para seguir sus vencimientos."
          accion={puedeEditar ? botonNueva : undefined}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Select
              items={itemsMes}
              value={mes}
              onValueChange={(valor) => {
                if (valor) setMesElegido(String(valor));
              }}
            >
              <SelectTrigger size="sm" aria-label="Mes de vencimiento" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {meses.map((opcion) => (
                  <SelectItem key={opcion} value={opcion}>
                    {formatMesAnio(opcion)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-texto-secundario">
              Lo que vence en {formatMesAnio(mes)} y los pendientes atrasados.
            </p>
          </div>

          <KpiRow>
            {ESTADOS_CUMPLIMIENTO.map((clave) => (
              <KpiCard
                key={clave}
                etiqueta={ETIQUETA_ESTADO_CUMPLIMIENTO[clave]}
                valor={formatNumero(conteoDelEstado(resumen, clave))}
                subtexto={`${porcentaje(conteoDelEstado(resumen, clave))} del periodo`}
                tono={
                  clave === "ATRASADA" && conteoDelEstado(resumen, clave) > 0
                    ? "peligro"
                    : clave === "EN_RIESGO" && conteoDelEstado(resumen, clave) > 0
                      ? "alerta"
                      : clave === "CUMPLIDA"
                        ? "positivo"
                        : "neutro"
                }
                cargando={cargando}
                onClick={() => alternarEstado(clave)}
                activo={estado === clave}
              />
            ))}
          </KpiRow>

          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-borde bg-superficie px-4 py-3">
            <span className="text-sm font-medium">Cumplimiento del periodo</span>
            <div className="min-w-48 flex-1">
              <BarraProgreso
                valor={resumen.avance}
                tono="verde"
                etiqueta="Cumplimiento del periodo"
              />
            </div>
            <span className="text-sm text-texto-secundario tabular-nums">
              {formatNumero(resumen.cumplidas)} de {formatNumero(resumen.total)}{" "}
              presentadas
            </span>
          </div>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={estado !== "TODOS" ? () => setEstado("TODOS") : undefined}
            >
              <PillsFiltro<FiltroEstadoCumplimiento>
                etiqueta="Estado"
                valor={estado}
                onChange={setEstado}
                opciones={[
                  { valor: "TODOS", etiqueta: "Todas", conteo: filas.length },
                  ...ESTADOS_CUMPLIMIENTO.map((clave) => ({
                    valor: clave,
                    etiqueta: ETIQUETA_ESTADO_CUMPLIMIENTO[clave],
                    conteo: conteoDelEstado(resumen, clave),
                  })),
                ]}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              idDeFila={(fila) => fila.id}
              exportar={{ nombreArchivo: `cumplimiento-${mes}` }}
              onFilaClick={
                puedeEditar
                  ? (fila) => setEditando({ obligacion: fila.obligacion })
                  : undefined
              }
              filtrosActivos={estado !== "TODOS"}
              onLimpiarFiltros={() => setEstado("TODOS")}
              ocultarEnMovil={["responsable", "periodo"]}
              vacio={
                <EmptyState
                  icono={ShieldCheck}
                  titulo={`Nada vence en ${formatMesAnio(mes)}`}
                  descripcion="Elige otro mes o registra una obligación nueva."
                  accion={puedeEditar ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <DialogoPresentar
        abierto={presentando !== null}
        onAbiertoChange={(abrir) => !abrir && setPresentando(null)}
        fila={presentando ?? undefined}
        hoy={fechaHoy}
      />
      <DialogoObligacion
        abierto={editando !== null}
        onAbiertoChange={(abrir) => !abrir && setEditando(null)}
        obligacion={editando?.obligacion}
        usuarios={usuariosActivos}
        responsablePorOmision={usuario?.id ?? ""}
      />
    </>
  );
}
