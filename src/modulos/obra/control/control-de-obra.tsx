"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FolderKanban, HardHat } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  repoProyectos,
  type EstadoProyecto,
} from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMonedaCompacta, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { ChipSemaforo, Indice, SelectFiltro } from "../comun/piezas";
import { repoContratosObra, repoCortes, repoEstimaciones } from "../datos/repositorios";
import {
  ETIQUETA_SEMAFORO,
  conteoSemaforo,
  filasControl,
  filtrarControl,
  kpisControl,
  type FiltroSemaforo,
  type FilaControl,
} from "./agregados";

const OPCIONES_ESTADO = ESTADOS_PROYECTO.map((valor) => ({
  valor,
  etiqueta: ETIQUETA_ESTADO_PROYECTO[valor],
}));

function AvanceDoble({ fila }: { fila: FilaControl }) {
  if (fila.avanceFisico === null || fila.avancePlaneado === null) {
    return <span className="text-texto-terciario">—</span>;
  }
  return (
    <div className="flex min-w-40 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="w-12 text-xs text-texto-secundario">Real</span>
        <div className="flex-1">
          <BarraProgreso valor={fila.avanceFisico} etiqueta="Avance físico" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-12 text-xs text-texto-secundario">Plan</span>
        <div className="flex-1">
          <BarraProgreso
            valor={fila.avancePlaneado}
            tono="neutro"
            etiqueta="Avance planeado"
          />
        </div>
      </div>
    </div>
  );
}

/** Control de obra: los proyectos de la sucursal con el avance y el semáforo de su obra. */
export function PantallaControlObra() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const proyectos = useLista(repoProyectos);
  const clientes = useLista(repoClientes);
  const contratos = useLista(repoContratosObra);
  const cortes = useLista(repoCortes);
  const estimaciones = useLista(repoEstimaciones);
  const puedeCrearProyecto = usePermiso("proyectos.proyectos.crear");

  const [semaforo, setSemaforo] = useState<FiltroSemaforo>("todos");
  const [estado, setEstado] = useState<EstadoProyecto | undefined>(undefined);

  const error =
    proyectos.error ??
    clientes.error ??
    contratos.error ??
    cortes.error ??
    estimaciones.error;
  const cargando =
    proyectos.cargando ||
    clientes.cargando ||
    contratos.cargando ||
    cortes.cargando ||
    estimaciones.cargando;

  const fechaHoy = hoy();
  const filas = useMemo(
    () =>
      filasControl(
        proyectos.datos,
        clientes.datos,
        contratos.datos,
        cortes.datos,
        estimaciones.datos,
        fechaHoy,
      ),
    [
      proyectos.datos,
      clientes.datos,
      contratos.datos,
      cortes.datos,
      estimaciones.datos,
      fechaHoy,
    ],
  );
  const filtradas = useMemo(
    () => filtrarControl(filas, semaforo, estado),
    [filas, semaforo, estado],
  );
  const conteo = conteoSemaforo(filas);
  const kpis = kpisControl(filas);
  const hayFiltros = semaforo !== "todos" || estado !== undefined;
  const limpiar = () => {
    setSemaforo("todos");
    setEstado(undefined);
  };

  const columnas: ColumnDef<FilaControl>[] = [
    {
      id: "proyecto",
      header: "Proyecto",
      accessorFn: (f) => `${f.proyecto.clave} ${f.proyecto.nombre}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.proyecto.nombre}
          </span>
          <span className="font-mono text-xs text-texto-secundario">
            {row.original.proyecto.clave}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Proyecto" },
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (f) => f.cliente,
      cell: ({ getValue }) => (
        <span className="block truncate text-texto-secundario">{getValue<string>()}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_PROYECTO[f.proyecto.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_PROYECTO[row.original.proyecto.estado]}
          etiqueta={ETIQUETA_ESTADO_PROYECTO[row.original.proyecto.estado]}
        />
      ),
    },
    {
      id: "monto",
      header: "Contratado en obra",
      accessorFn: (f) => f.montoContratado,
      cell: ({ row }) =>
        row.original.contratos > 0 ? (
          <MoneyAmount valor={row.original.montoContratado} />
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
      meta: { alinear: "derecha", etiquetaCsv: "Contratado en obra" },
    },
    {
      id: "avance",
      header: "Avance real y planeado",
      accessorFn: (f) => f.avanceFisico ?? -1,
      cell: ({ row }) => <AvanceDoble fila={row.original} />,
      meta: {
        etiquetaCsv: "Avance físico",
        valorCsv: (f) =>
          f.avanceFisico === null ? "" : formatPorcentaje(f.avanceFisico),
      },
    },
    {
      id: "spi",
      header: "SPI",
      accessorFn: (f) => f.spi ?? -1,
      cell: ({ row }) => <Indice valor={row.original.spi} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.spi === null ? "" : formatNumero(f.spi)),
      },
    },
    {
      id: "cpi",
      header: "CPI",
      accessorFn: (f) => f.cpi ?? -1,
      cell: ({ row }) => <Indice valor={row.original.cpi} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.cpi === null ? "" : formatNumero(f.cpi)),
      },
    },
    {
      id: "semaforo",
      header: "Semáforo",
      accessorFn: (f) =>
        f.semaforo
          ? ETIQUETA_SEMAFORO[f.semaforo]
          : f.contratos === 0
            ? "Sin contratos de obra"
            : "Sin datos",
      cell: ({ row }) =>
        row.original.semaforo ? (
          <ChipSemaforo semaforo={row.original.semaforo} />
        ) : (
          <span className="text-xs whitespace-nowrap text-texto-terciario">
            {row.original.contratos === 0 ? "Sin contratos de obra" : "Sin datos aún"}
          </span>
        ),
    },
    {
      id: "alertas",
      header: "Alertas",
      accessorFn: (f) => f.alertas,
      cell: ({ getValue }) =>
        getValue<number>() > 0 ? (
          <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
        ) : (
          <span className="text-texto-terciario">0</span>
        ),
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Control de obra"
        conteo={proyectos.datos.length}
        descripcion="Avance físico contra el planeado, valor ganado y semáforo de cada obra de la sucursal."
      />

      <KpiRow>
        <KpiCard
          etiqueta="Obras en curso"
          valor={formatNumero(kpis.obrasEnCurso)}
          subtexto="proyectos en curso con contratos"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Monto contratado"
          valor={formatMonedaCompacta(kpis.montoContratado)}
          subtexto="en contratos de obra, sin IVA"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Avance físico promedio"
          valor={
            kpis.avancePonderado === null
              ? "—"
              : formatPorcentaje(kpis.avancePonderado, 0)
          }
          subtexto="ponderado por monto contratado"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Obras en rojo"
          valor={formatNumero(kpis.obrasEnRojo)}
          tono={kpis.obrasEnRojo > 0 ? "peligro" : "neutro"}
          subtexto="índice bajo 0.85"
          cargando={cargando}
          onClick={() => setSemaforo(semaforo === "ROJO" ? "todos" : "ROJO")}
          activo={semaforo === "ROJO"}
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
          <BarraFiltros onLimpiar={hayFiltros ? limpiar : undefined}>
            <PillsFiltro<FiltroSemaforo>
              etiqueta="Semáforo"
              valor={semaforo}
              onChange={setSemaforo}
              opciones={[
                { valor: "todos", etiqueta: "Todas", conteo: conteo.todos },
                {
                  valor: "VERDE",
                  etiqueta: ETIQUETA_SEMAFORO.VERDE,
                  conteo: conteo.VERDE,
                },
                {
                  valor: "AMARILLO",
                  etiqueta: ETIQUETA_SEMAFORO.AMARILLO,
                  conteo: conteo.AMARILLO,
                },
                { valor: "ROJO", etiqueta: ETIQUETA_SEMAFORO.ROJO, conteo: conteo.ROJO },
                {
                  valor: "SIN_CONTRATOS",
                  etiqueta: "Sin contratos",
                  conteo: conteo.SIN_CONTRATOS,
                },
              ]}
            />
          </BarraFiltros>
          <div className="flex flex-wrap items-center gap-2">
            <SelectFiltro
              etiqueta="Filtrar por estado del proyecto"
              todos="Todos los estados"
              opciones={OPCIONES_ESTADO}
              valor={estado}
              onChange={(valor) => setEstado(ESTADOS_PROYECTO.find((e) => e === valor))}
            />
          </div>
          <DataTable
            columnas={columnas}
            datos={filtradas}
            cargando={cargando}
            idDeFila={(f) => f.proyecto.id}
            busqueda={{ marcador: "Buscar por clave, proyecto o cliente" }}
            exportar={{ nombreArchivo: "control-de-obra" }}
            onFilaClick={(f) => router.push(`/obra/${f.proyecto.id}`)}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiar}
            ocultarEnMovil={["cliente", "estado", "cpi", "alertas"]}
            vacio={
              <EmptyState
                icono={HardHat}
                titulo="Todavía no hay obras"
                descripcion="Cada proyecto de la sucursal aparece aquí con el avance de su obra. Registra el primero en Proyectos."
                accion={
                  puedeCrearProyecto ? (
                    <Link
                      href="/proyectos"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      <FolderKanban aria-hidden />
                      Ir a Proyectos
                    </Link>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}
    </>
  );
}
