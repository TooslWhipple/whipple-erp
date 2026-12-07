"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList, Plus } from "lucide-react";

import {
  BarraFiltros,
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
import { repoProductos } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { ETIQUETA_ESTADO_REQUISICION, TONO_ESTADO_REQUISICION } from "../dominio/compras";
import type { Requisicion } from "../dominio/tipos";
import { repoOrdenesCompra, repoRequisiciones } from "../datos/repositorios";
import {
  PESTANAS_REQUISICION,
  conteoPorEstado,
  filtrarRequisiciones,
  kpisRequisiciones,
  requisicionVencida,
  type FiltroEstadoRequisicion,
} from "./agregados";
import { DialogoRequisicion } from "./dialogo-requisicion";
import { PanelRequisicion } from "./panel-requisicion";

interface FilaRequisicion {
  requisicion: Requisicion;
  solicitante: string;
  proyecto: string;
}

/**
 * Requisiciones: lo que se pide comprar, de borrador a orden, con
 * indicadores, pestañas por estado y el inspector con sus acciones.
 */
export function PantallaRequisiciones() {
  const requisiciones = useLista(repoRequisiciones);
  const ordenes = useLista(repoOrdenesCompra);
  const productos = useLista(repoProductos);
  const proyectos = useLista(repoProyectos);
  const usuarios = useLista(repoUsuarios);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("compras.requisiciones.crear");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [estado, setEstado] = useState<FiltroEstadoRequisicion>("TODAS");
  const [soloVencidas, setSoloVencidas] = useState(false);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const consultas = [requisiciones, ordenes, productos, proyectos, usuarios];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombres = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const porProyecto = useMemo(
    () => new Map(proyectos.datos.map((p) => [p.id, p])),
    [proyectos.datos],
  );
  const porProducto = useMemo(
    () => new Map(productos.datos.map((p) => [p.id, p])),
    [productos.datos],
  );
  const nombreDe = (usuarioId: string) =>
    nombres.get(usuarioId) ?? "Usuario sin registro";

  const filas = useMemo(
    () =>
      filtrarRequisiciones(requisiciones.datos, { estado, soloVencidas }, fechaHoy).map(
        (requisicion): FilaRequisicion => {
          const proyecto = requisicion.proyectoId
            ? porProyecto.get(requisicion.proyectoId)
            : undefined;
          return {
            requisicion,
            solicitante: nombres.get(requisicion.solicitanteId) ?? "Usuario sin registro",
            proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          };
        },
      ),
    [requisiciones.datos, estado, soloVencidas, fechaHoy, porProyecto, nombres],
  );
  const kpis = kpisRequisiciones(requisiciones.datos, fechaHoy);
  const conteo = conteoPorEstado(requisiciones.datos);
  const filtrando = estado !== "TODAS" || soloVencidas;
  const seleccionada = inspector
    ? requisiciones.datos.find((r) => r.id === inspector.id)
    : undefined;

  function limpiarFiltros() {
    setEstado("TODAS");
    setSoloVencidas(false);
  }

  function alternarEstado(objetivo: FiltroEstadoRequisicion) {
    setSoloVencidas(false);
    setEstado((actual) => (actual === objetivo ? "TODAS" : objetivo));
  }

  const columnas: ColumnDef<FilaRequisicion>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (fila) => fila.requisicion.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.requisicion.folio}</span>
      ),
    },
    {
      id: "solicitante",
      header: "Solicitante",
      accessorFn: (fila) => fila.solicitante,
      cell: ({ row }) => (
        <span className="block max-w-48 truncate font-medium text-texto">
          {row.original.solicitante}
        </span>
      ),
    },
    ...(conProyectos
      ? [
          {
            id: "proyecto",
            header: "Proyecto",
            accessorFn: (fila: FilaRequisicion) => fila.proyecto,
            cell: ({ row }: { row: { original: FilaRequisicion } }) =>
              row.original.proyecto ? (
                <span className="block max-w-56 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<FilaRequisicion>,
        ]
      : []),
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.requisicion.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatFecha(row.original.requisicion.fecha)}
        </span>
      ),
    },
    {
      id: "fechaRequerida",
      header: "Se necesita",
      accessorFn: (fila) => fila.requisicion.fechaRequerida,
      cell: ({ row }) => {
        const vencida = requisicionVencida(row.original.requisicion, fechaHoy);
        return (
          <span className={vencida ? "text-peligro tabular-nums" : "tabular-nums"}>
            {formatFecha(row.original.requisicion.fechaRequerida)}
            {vencida ? <span className="sr-only"> (vencida)</span> : null}
          </span>
        );
      },
    },
    {
      id: "partidas",
      header: "Partidas",
      accessorFn: (fila) => fila.requisicion.partidas.length,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.requisicion.partidas.length)}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_REQUISICION[fila.requisicion.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_REQUISICION[row.original.requisicion.estado]}
          etiqueta={ETIQUETA_ESTADO_REQUISICION[row.original.requisicion.estado]}
        />
      ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCreando(true)}>
      <Plus aria-hidden />
      Nueva requisición
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Requisiciones"
        conteo={requisiciones.datos.length}
        descripcion="Lo que se pide comprar: se solicita, se aprueba y se convierte en orden de compra."
        acciones={
          <SoloConPermiso permiso="compras.requisiciones.crear">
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
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por aprobar"
              valor={formatNumero(kpis.porAprobar)}
              subtexto="Solicitadas"
              tono={kpis.porAprobar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => alternarEstado("SOLICITADA")}
              activo={estado === "SOLICITADA" && !soloVencidas}
            />
            <KpiCard
              etiqueta="Aprobadas sin orden"
              valor={formatNumero(kpis.aprobadasSinOrden)}
              subtexto="Listas para comprar"
              cargando={cargando}
              onClick={() => alternarEstado("APROBADA")}
              activo={estado === "APROBADA" && !soloVencidas}
            />
            <KpiCard
              etiqueta="Vencidas"
              valor={formatNumero(kpis.vencidas)}
              subtexto="Pasó la fecha en que se necesitaban"
              tono={kpis.vencidas > 0 ? "peligro" : "neutro"}
              cargando={cargando}
              onClick={() => {
                setEstado("TODAS");
                setSoloVencidas((actual) => !actual);
              }}
              activo={soloVencidas}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros onLimpiar={filtrando ? limpiarFiltros : undefined}>
              <PillsFiltro<FiltroEstadoRequisicion>
                etiqueta="Estado"
                valor={estado}
                onChange={(nuevo) => {
                  setSoloVencidas(false);
                  setEstado(nuevo);
                }}
                opciones={PESTANAS_REQUISICION.map((valor) => ({
                  valor,
                  etiqueta:
                    valor === "TODAS" ? "Todas" : ETIQUETA_ESTADO_REQUISICION[valor],
                  conteo: conteo[valor],
                }))}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(fila) => fila.requisicion.id}
              busqueda={{ marcador: "Buscar por folio, solicitante o proyecto" }}
              exportar={{ nombreArchivo: "requisiciones" }}
              onFilaClick={(fila) =>
                setInspector({ id: fila.requisicion.id, abierto: true })
              }
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiarFiltros}
              ocultarEnMovil={["proyecto", "fecha", "partidas"]}
              vacio={
                <EmptyState
                  icono={ClipboardList}
                  titulo="Todavía no hay requisiciones"
                  descripcion="Pide el material que necesitas; compras lo convierte en orden cuando se aprueba."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <PanelRequisicion
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        requisicion={seleccionada}
        productos={porProducto}
        proyecto={
          seleccionada?.proyectoId ? porProyecto.get(seleccionada.proyectoId) : undefined
        }
        orden={ordenes.datos.find((o) => o.id === seleccionada?.ordenId)}
        nombreDe={nombreDe}
        conProyectos={conProyectos}
        hoy={fechaHoy}
      />

      <DialogoRequisicion abierto={creando} onAbiertoChange={setCreando} />
    </>
  );
}
