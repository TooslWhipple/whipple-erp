"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FolderKanban, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import {
  formatFecha,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoProyectos } from "../datos/repositorios";
import {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  presupuestoTotal,
} from "../dominio/reglas";
import type { Proyecto } from "../dominio/tipos";
import {
  conteoPorEstado,
  filtrarProyectos,
  kpisProyectos,
  type FiltroEstado,
} from "./agregados";
import { DialogoProyecto } from "./dialogo-proyecto";

/** Pantalla de Proyectos: indicadores, pestañas por estado, tabla y alta. */
export function PantallaProyectos() {
  const router = useRouter();
  const proyectos = useLista(repoProyectos);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("proyectos.proyectos.crear");

  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [creando, setCreando] = useState(false);

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );

  const filtrados = useMemo(
    () => filtrarProyectos(proyectos.datos, estado),
    [proyectos.datos, estado],
  );
  const conteo = conteoPorEstado(proyectos.datos);
  const kpis = kpisProyectos(proyectos.datos);

  const columnas: ColumnDef<Proyecto>[] = [
    {
      accessorKey: "clave",
      header: "Clave",
      cell: ({ row }) => (
        <span className="font-mono text-xs whitespace-nowrap">{row.original.clave}</span>
      ),
    },
    {
      accessorKey: "nombre",
      header: "Proyecto",
      cell: ({ row }) => (
        <span className="block truncate font-medium text-texto">
          {row.original.nombre}
        </span>
      ),
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (proyecto) =>
        nombreCliente.get(proyecto.clienteId) ?? "Cliente no encontrado",
      cell: ({ getValue }) => (
        <span className="block truncate text-texto-secundario">{getValue<string>()}</span>
      ),
    },
    {
      id: "responsable",
      header: "Responsable",
      accessorFn: (proyecto) => nombreUsuario.get(proyecto.responsableId) ?? "",
      cell: ({ getValue }) => (
        <span className="truncate">{getValue<string>() || "—"}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (proyecto) => ETIQUETA_ESTADO_PROYECTO[proyecto.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_PROYECTO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_PROYECTO[row.original.estado]}
        />
      ),
    },
    {
      accessorKey: "fechaInicio",
      header: "Fechas",
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(row.original.fechaInicio)}
          <span className="text-texto-secundario">
            {" – "}
            {row.original.fechaFinEstimada
              ? formatFecha(row.original.fechaFinEstimada)
              : "sin fin estimado"}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Inicio" },
    },
    {
      accessorKey: "valorVenta",
      header: "Valor de venta",
      cell: ({ row }) => <MoneyAmount valor={row.original.valorVenta} />,
      meta: { alinear: "derecha", etiquetaCsv: "Valor de venta con IVA" },
    },
    {
      id: "presupuesto",
      header: "Presupuesto",
      accessorFn: presupuestoTotal,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha", etiquetaCsv: "Presupuesto sin IVA" },
    },
  ];

  const error = proyectos.error ?? clientes.error ?? usuarios.error;
  const cargando = proyectos.cargando || clientes.cargando || usuarios.cargando;

  return (
    <>
      <PageHeader
        titulo="Proyectos"
        conteo={proyectos.datos.length}
        descripcion="Obras con su cliente, presupuesto por clasificación y rentabilidad esperada."
        acciones={
          <SoloConPermiso permiso="proyectos.proyectos.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nuevo proyecto
            </Button>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="En curso"
          valor={formatNumero(kpis.enCurso)}
          subtexto={`de ${formatNumero(proyectos.datos.length)} proyectos`}
          cargando={cargando}
          onClick={() => setEstado(estado === "EN_CURSO" ? "todos" : "EN_CURSO")}
          activo={estado === "EN_CURSO"}
        />
        <KpiCard
          etiqueta="Valor contratado"
          valor={formatMonedaCompacta(kpis.valorContratado)}
          subtexto="sin IVA, de los proyectos en curso"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Presupuesto total"
          valor={formatMonedaCompacta(kpis.presupuestoEnCurso)}
          subtexto="de los proyectos en curso"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Margen esperado promedio"
          valor={
            kpis.margenPromedio === null ? "—" : formatPorcentaje(kpis.margenPromedio)
          }
          subtexto="sobre la venta sin IVA"
          tono={
            kpis.margenPromedio !== null && kpis.margenPromedio < 0 ? "peligro" : "neutro"
          }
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
          <BarraFiltros>
            <PillsFiltro<FiltroEstado>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "todos", etiqueta: "Todos", conteo: conteo.todos },
                ...ESTADOS_PROYECTO.map((valor) => ({
                  valor,
                  etiqueta: ETIQUETA_ESTADO_PROYECTO[valor],
                  conteo: conteo[valor],
                })),
              ]}
            />
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtrados}
            cargando={cargando}
            idDeFila={(proyecto) => proyecto.id}
            busqueda={{ marcador: "Buscar por clave, nombre o cliente" }}
            exportar={{ nombreArchivo: "proyectos" }}
            onFilaClick={(proyecto) => router.push(`/proyectos/${proyecto.id}`)}
            filtrosActivos={estado !== "todos"}
            onLimpiarFiltros={() => setEstado("todos")}
            ocultarEnMovil={["cliente", "responsable", "fechaInicio", "presupuesto"]}
            vacio={
              <EmptyState
                icono={FolderKanban}
                titulo="Todavía no hay proyectos"
                descripcion="Registra el primero para llevar su presupuesto y su rentabilidad."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setCreando(true)}>
                      <Plus aria-hidden />
                      Nuevo proyecto
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <DialogoProyecto abierto={creando} onAbiertoChange={setCreando} />
    </>
  );
}
