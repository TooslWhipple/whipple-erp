"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Truck } from "lucide-react";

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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoProveedores } from "../datos/repositorios";
import { ETIQUETA_PARTIDA, PARTIDAS_OBRA } from "../dominio/reglas";
import type { PartidaObra, Proveedor } from "../dominio/tipos";
import {
  conteoPorTipo,
  filtrarProveedores,
  kpisProveedores,
  partidasEnCelda,
  type FiltroEstado,
  type FiltroTipo,
} from "./agregados";
import { DialogoProveedor } from "./dialogo-proveedor";
import { PanelProveedor } from "./panel-proveedor";

const TODAS_LAS_PARTIDAS = "todas";

const ETIQUETA_FILTRO_ESTADO: Record<FiltroEstado, string> = {
  todos: "Todos los estados",
  activos: "Activos",
  inactivos: "Inactivos",
};

/** Pantalla de Proveedores y contratistas: indicadores, filtros, tabla, inspector y alta. */
export function PantallaProveedores() {
  const proveedores = useLista(repoProveedores);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("catalogos.proveedores.crear");

  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [partida, setPartida] = useState<PartidaObra | typeof TODAS_LAS_PARTIDAS>(
    TODAS_LAS_PARTIDAS,
  );
  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

  const filtrados = useMemo(
    () =>
      filtrarProveedores(proveedores.datos, {
        tipo,
        estado,
        partida: partida === TODAS_LAS_PARTIDAS ? undefined : partida,
      }),
    [proveedores.datos, tipo, estado, partida],
  );
  const conteo = conteoPorTipo(proveedores.datos);
  const kpis = kpisProveedores(proveedores.datos);
  const hayFiltros =
    tipo !== "todos" || estado !== "todos" || partida !== TODAS_LAS_PARTIDAS;
  const seleccionado = inspector
    ? proveedores.datos.find((proveedor) => proveedor.id === inspector.id)
    : undefined;

  function limpiarFiltros() {
    setTipo("todos");
    setPartida(TODAS_LAS_PARTIDAS);
    setEstado("todos");
  }

  const columnas: ColumnDef<Proveedor>[] = [
    {
      id: "nombre",
      header: "Proveedor",
      // El RFC va en el valor para que la búsqueda también lo encuentre.
      accessorFn: (proveedor) => `${proveedor.nombre} ${proveedor.rfc}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium text-texto">{row.original.nombre}</span>
          <span className="shrink-0 font-mono text-xs text-texto-secundario">
            {row.original.rfc}
          </span>
        </div>
      ),
      meta: { etiquetaCsv: "Proveedor", valorCsv: (proveedor) => proveedor.nombre },
    },
    {
      id: "contacto",
      header: "Contacto",
      accessorFn: (proveedor) => proveedor.contacto ?? "",
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate">{row.original.contacto ?? "—"}</span>
          {row.original.telefono ? (
            <span className="shrink-0 text-xs text-texto-secundario tabular-nums">
              {row.original.telefono}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "diasCredito",
      header: "Crédito",
      accessorFn: (proveedor) => proveedor.diasCredito,
      cell: ({ row }) =>
        row.original.diasCredito === 0 ? "Contado" : `${row.original.diasCredito} días`,
      meta: { alinear: "derecha", etiquetaCsv: "Días de crédito" },
    },
    {
      id: "contratista",
      header: "Contratista",
      accessorFn: (proveedor) => (proveedor.esContratista ? "Sí" : "No"),
      cell: ({ row }) =>
        row.original.esContratista ? (
          "Sí"
        ) : (
          <span className="text-texto-terciario">No</span>
        ),
    },
    {
      id: "partidas",
      header: "Partidas de obra",
      enableSorting: false,
      accessorFn: (proveedor) =>
        proveedor.partidasObra.map((p) => ETIQUETA_PARTIDA[p]).join(", "),
      cell: ({ row }) => {
        const { visibles, restantes } = partidasEnCelda(row.original.partidasObra);
        if (visibles.length === 0) {
          return <span className="text-texto-terciario">—</span>;
        }
        return (
          <div className="flex min-w-0 items-center gap-1">
            {visibles.map((p) => (
              <Badge key={p} variant="outline" className="max-w-40 truncate">
                {ETIQUETA_PARTIDA[p]}
              </Badge>
            ))}
            {restantes > 0 ? (
              <span className="text-xs text-texto-secundario tabular-nums">
                +{restantes}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (proveedor) => (proveedor.activo ? "Activo" : "Inactivo"),
      cell: ({ row }) => (
        <StatusChip
          tono={row.original.activo ? "verde" : "neutro"}
          etiqueta={row.original.activo ? "Activo" : "Inactivo"}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Proveedores"
        conteo={proveedores.datos.length}
        descripcion="A quién le compras y le pagas, incluidos los contratistas de obra."
        acciones={
          <SoloConPermiso permiso="catalogos.proveedores.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nuevo proveedor
            </Button>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Activos"
          valor={formatNumero(kpis.activos)}
          subtexto={`de ${formatNumero(proveedores.datos.length)} registrados`}
          cargando={proveedores.cargando}
        />
        <KpiCard
          etiqueta="Contratistas"
          valor={formatNumero(kpis.contratistas)}
          subtexto="activos, para licitar obra"
          cargando={proveedores.cargando}
          onClick={() => setTipo(tipo === "contratistas" ? "todos" : "contratistas")}
          activo={tipo === "contratistas"}
        />
        <KpiCard
          etiqueta="Con datos bancarios"
          valor={formatNumero(kpis.conDatosBancarios)}
          subtexto={`${formatNumero(kpis.activos - kpis.conDatosBancarios)} sin cuenta CLABE`}
          tono={kpis.conDatosBancarios < kpis.activos ? "alerta" : "neutro"}
          cargando={proveedores.cargando}
        />
      </KpiRow>

      {proveedores.error ? (
        <EstadoError
          error={proveedores.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
            <PillsFiltro<FiltroTipo>
              etiqueta="Tipo"
              valor={tipo}
              onChange={setTipo}
              opciones={[
                { valor: "todos", etiqueta: "Todos", conteo: conteo.todos },
                {
                  valor: "proveedores",
                  etiqueta: "Proveedores",
                  conteo: conteo.proveedores,
                },
                {
                  valor: "contratistas",
                  etiqueta: "Contratistas",
                  conteo: conteo.contratistas,
                },
              ]}
            />
            <Select
              items={{
                [TODAS_LAS_PARTIDAS]: "Todas las partidas",
                ...ETIQUETA_PARTIDA,
              }}
              value={partida}
              onValueChange={(valor) =>
                setPartida((valor as PartidaObra | null) ?? TODAS_LAS_PARTIDAS)
              }
            >
              <SelectTrigger size="sm" aria-label="Filtrar por partida" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS_LAS_PARTIDAS}>Todas las partidas</SelectItem>
                {PARTIDAS_OBRA.map((p) => (
                  <SelectItem key={p} value={p}>
                    {ETIQUETA_PARTIDA[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              items={ETIQUETA_FILTRO_ESTADO}
              value={estado}
              onValueChange={(valor) =>
                setEstado((valor as FiltroEstado | null) ?? "todos")
              }
            >
              <SelectTrigger size="sm" aria-label="Filtrar por estado" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ETIQUETA_FILTRO_ESTADO) as FiltroEstado[]).map((valor) => (
                  <SelectItem key={valor} value={valor}>
                    {ETIQUETA_FILTRO_ESTADO[valor]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtrados}
            cargando={proveedores.cargando}
            idDeFila={(proveedor) => proveedor.id}
            busqueda={{ marcador: "Buscar por nombre, RFC o contacto" }}
            exportar={{ nombreArchivo: "proveedores" }}
            onFilaClick={(proveedor) => setInspector({ id: proveedor.id, abierto: true })}
            filaActivaId={inspector?.abierto ? inspector.id : undefined}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["contacto", "diasCredito", "partidas"]}
            vacio={
              <EmptyState
                icono={Truck}
                titulo="Todavía no hay proveedores"
                descripcion="Registra el primero para poder comprarle, pagarle o invitarlo a licitar."
                accion={
                  puedeCrear ? (
                    <Button onClick={() => setCreando(true)}>
                      <Plus aria-hidden />
                      Nuevo proveedor
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}

      <PanelProveedor
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        proveedor={seleccionado}
        proveedores={proveedores.datos}
      />

      <DialogoProveedor
        abierto={creando}
        onAbiertoChange={setCreando}
        proveedores={proveedores.datos}
      />
    </>
  );
}
