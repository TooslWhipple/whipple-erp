"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { HandCoins, Plus } from "lucide-react";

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
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoCategorias, repoClientes } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  SIN_FILTROS,
  hayFiltros,
  type FiltroEstado,
  type FiltrosCuenta,
} from "../comun/filtros";
import { FiltroFechas, FiltroTercero, SelectFiltro } from "../comun/piezas";
import { kpisCartera } from "../dominio/cartera";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  estadoDeCuenta,
} from "../dominio/cuentas";
import type { CuentaPorCobrar } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoPagos,
  repoSeguimientos,
} from "../datos/repositorios";
import { conteoPestanas, filtrarCuentas } from "./agregados";
import { AntiguedadPorCobrar } from "./antiguedad";
import { DialogoCuentaPorCobrar } from "./dialogo-cuenta";
import { PanelCuentaPorCobrar } from "./panel-cuenta";

type Vista = "cuentas" | "antiguedad";

const ETIQUETA_PESTANA: Record<FiltroEstado, string> = {
  TODAS: "Todas",
  PENDIENTE: "Pendientes",
  PARCIAL: "Parciales",
  VENCIDA: "Vencidas",
  PAGADA: "Pagadas",
  CANCELADA: "Canceladas",
};

const PESTANAS: readonly FiltroEstado[] = [
  "TODAS",
  "PENDIENTE",
  "PARCIAL",
  "VENCIDA",
  "PAGADA",
  "CANCELADA",
];

/** Una cuenta con los nombres que la tabla muestra, busca y exporta. */
interface FilaCuenta {
  cuenta: CuentaPorCobrar;
  cliente: string;
  proyecto: string;
}

/**
 * Cuentas por cobrar: indicadores de cartera, filtros, tabla con inspector y
 * la vista de antigüedad de saldos. `idInicial` abre el panel de
 * `/finanzas/cuentas-por-cobrar?id=<cuentaId>`.
 */
export function PantallaCuentasPorCobrar({ idInicial }: { idInicial?: string }) {
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const proyectos = useLista(repoProyectos);
  const categorias = useLista(repoCategorias);
  const pagos = useLista(repoPagos);
  const seguimientos = useLista(repoSeguimientos);
  const bancos = useLista(repoCuentasBancarias);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("finanzas.cuentas-por-cobrar.crear");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [vista, setVista] = useState<Vista>("cuentas");
  const [filtros, setFiltros] = useState<FiltrosCuenta>(SIN_FILTROS);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    idInicial ? { id: idInicial, abierto: true } : null,
  );

  const consultas = [
    cuentas,
    clientes,
    proyectos,
    categorias,
    pagos,
    seguimientos,
    bancos,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const porProyecto = useMemo(
    () => new Map(proyectos.datos.map((proyecto) => [proyecto.id, proyecto])),
    [proyectos.datos],
  );
  // Con el módulo de proyectos apagado, su filtro no aplica (decisión 9).
  const filtrosEfectivos = useMemo(
    (): FiltrosCuenta => (conProyectos ? filtros : { ...filtros, proyectoId: undefined }),
    [conProyectos, filtros],
  );
  const filas = useMemo(
    () =>
      filtrarCuentas(cuentas.datos, filtrosEfectivos, fechaHoy).map(
        (cuenta): FilaCuenta => {
          const proyecto = cuenta.proyectoId
            ? porProyecto.get(cuenta.proyectoId)
            : undefined;
          return {
            cuenta,
            cliente: nombreCliente.get(cuenta.clienteId) ?? "Cliente sin registro",
            proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          };
        },
      ),
    [cuentas.datos, filtrosEfectivos, fechaHoy, nombreCliente, porProyecto],
  );
  const conteo = conteoPestanas(cuentas.datos, filtrosEfectivos, fechaHoy);
  const kpis = kpisCartera(cuentas.datos, fechaHoy);
  const filtrando = hayFiltros(filtrosEfectivos);
  const seleccionada = inspector
    ? cuentas.datos.find((cuenta) => cuenta.id === inspector.id)
    : undefined;

  const opcionesCliente = [...new Set(cuentas.datos.map((cuenta) => cuenta.clienteId))]
    .map((id) => ({ valor: id, etiqueta: nombreCliente.get(id) ?? id }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
  const opcionesProyecto = proyectos.datos.map((proyecto) => ({
    valor: proyecto.id,
    etiqueta: `${proyecto.clave} · ${proyecto.nombre}`,
  }));
  const opcionesCategoria = categorias.datos
    .filter((categoria) => categoria.tipo === "INGRESO")
    .map((categoria) => ({ valor: categoria.id, etiqueta: categoria.nombre }));

  function cambiarFiltros(cambios: Partial<FiltrosCuenta>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
  }

  function reintentar() {
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });
  }

  const columnas: ColumnDef<FilaCuenta>[] = [
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (fila) => fila.cliente,
      cell: ({ row }) => (
        <span className="block truncate font-medium text-texto">
          {row.original.cliente}
        </span>
      ),
    },
    ...(conProyectos
      ? [
          {
            id: "proyecto",
            header: "Proyecto",
            accessorFn: (fila: FilaCuenta) => fila.proyecto,
            cell: ({ row }: { row: { original: FilaCuenta } }) =>
              row.original.proyecto ? (
                <span className="block max-w-56 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<FilaCuenta>,
        ]
      : []),
    {
      id: "folio",
      header: "Folio",
      // La descripción va en el valor para que la búsqueda también la encuentre.
      accessorFn: (fila) => `${fila.cuenta.folio} ${fila.cuenta.descripcion}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-mono text-xs">{row.original.cuenta.folio}</span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.cuenta.descripcion}
          </span>
        </div>
      ),
      meta: { etiquetaCsv: "Folio", valorCsv: (fila) => fila.cuenta.folio },
    },
    {
      id: "emision",
      header: "Emisión",
      accessorFn: (fila) => fila.cuenta.fechaEmision,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatFecha(row.original.cuenta.fechaEmision)}
        </span>
      ),
    },
    {
      id: "vencimiento",
      header: "Vencimiento",
      accessorFn: (fila) => fila.cuenta.fechaVencimiento ?? "",
      cell: ({ row }) =>
        row.original.cuenta.fechaVencimiento ? (
          <span className="tabular-nums">
            {formatFecha(row.original.cuenta.fechaVencimiento)}
          </span>
        ) : (
          <span className="text-texto-terciario">Sin vencimiento</span>
        ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (fila) => fila.cuenta.total,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.cuenta.total}
          moneda={row.original.cuenta.moneda}
        />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "saldo",
      header: "Saldo",
      accessorFn: (fila) => fila.cuenta.saldo,
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.cuenta.saldo}
          moneda={row.original.cuenta.moneda}
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_CUENTA[estadoDeCuenta(fila.cuenta, fechaHoy)],
      cell: ({ row }) => {
        const estado = estadoDeCuenta(row.original.cuenta, fechaHoy);
        return (
          <StatusChip
            tono={TONO_ESTADO_CUENTA[estado]}
            etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
          />
        );
      },
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCreando(true)}>
      <Plus aria-hidden />
      Nueva cuenta
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Cuentas por cobrar"
        conteo={cuentas.datos.length}
        descripcion="Lo que te deben tus clientes: cobros, vencimientos y seguimiento de cobranza."
        acciones={
          <SoloConPermiso permiso="finanzas.cuentas-por-cobrar.crear">
            {botonNueva}
          </SoloConPermiso>
        }
      />

      <SegmentedControl<Vista>
        etiqueta="Vista"
        valor={vista}
        onChange={setVista}
        opciones={[
          { valor: "cuentas", etiqueta: "Cuentas" },
          { valor: "antiguedad", etiqueta: "Antigüedad de saldos" },
        ]}
      />

      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : vista === "antiguedad" ? (
        <AntiguedadPorCobrar
          cuentas={cuentas.datos}
          clientes={clientes.datos}
          hoy={fechaHoy}
          cargando={cargando}
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Total facturado"
              valor={formatMonedaCompacta(kpis.facturado)}
              subtexto={
                kpis.fueraDeMoneda > 0
                  ? `Sin ${formatNumero(kpis.fueraDeMoneda)} ${kpis.fueraDeMoneda === 1 ? "cuenta" : "cuentas"} en USD`
                  : "Cuentas vigentes en MXN"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Por cobrar"
              valor={formatMonedaCompacta(kpis.saldo)}
              subtexto="Saldo pendiente"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Cobrado"
              valor={formatMonedaCompacta(kpis.pagado)}
              subtexto="De lo facturado"
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Vencido"
              valor={formatMonedaCompacta(kpis.vencido)}
              subtexto={`${formatNumero(kpis.cuentasVencidas)} ${kpis.cuentasVencidas === 1 ? "cuenta" : "cuentas"}`}
              tono={kpis.vencido > 0 ? "peligro" : "neutro"}
              cargando={cargando}
              onClick={() =>
                cambiarFiltros({
                  estado: filtros.estado === "VENCIDA" ? "TODAS" : "VENCIDA",
                })
              }
              activo={filtros.estado === "VENCIDA"}
            />
            <KpiCard
              etiqueta="Por vencer en 7 días"
              valor={formatMonedaCompacta(kpis.porVencer)}
              subtexto={`${formatNumero(kpis.cuentasPorVencer)} ${kpis.cuentasPorVencer === 1 ? "cuenta" : "cuentas"}`}
              tono={kpis.porVencer > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={filtrando ? () => setFiltros(SIN_FILTROS) : undefined}
            >
              <PillsFiltro<FiltroEstado>
                etiqueta="Estado"
                valor={filtros.estado}
                onChange={(estado) => cambiarFiltros({ estado })}
                opciones={PESTANAS.map((estado) => ({
                  valor: estado,
                  etiqueta: ETIQUETA_PESTANA[estado],
                  conteo: conteo[estado],
                }))}
              />
            </BarraFiltros>
            <div className="flex flex-wrap items-center gap-2">
              <FiltroTercero
                id="cxc-filtro-cliente"
                todos="Todos los clientes"
                opciones={opcionesCliente}
                valor={filtros.terceroId}
                onChange={(terceroId) => cambiarFiltros({ terceroId })}
              />
              {conProyectos ? (
                <SelectFiltro
                  etiqueta="Filtrar por proyecto"
                  todos="Todos los proyectos"
                  opciones={opcionesProyecto}
                  valor={filtros.proyectoId}
                  onChange={(proyectoId) => cambiarFiltros({ proyectoId })}
                  ancho="w-64"
                />
              ) : null}
              <SelectFiltro
                etiqueta="Filtrar por categoría"
                todos="Todas las categorías"
                opciones={opcionesCategoria}
                valor={filtros.categoriaId}
                onChange={(categoriaId) => cambiarFiltros({ categoriaId })}
              />
              <FiltroFechas
                id="cxc-filtro-fechas"
                emision={filtros.emision}
                vencimiento={filtros.vencimiento}
                onChange={cambiarFiltros}
              />
            </div>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(fila) => fila.cuenta.id}
              busqueda={{ marcador: "Buscar por folio, cliente, descripción o proyecto" }}
              exportar={{ nombreArchivo: "cuentas-por-cobrar" }}
              onFilaClick={(fila) => setInspector({ id: fila.cuenta.id, abierto: true })}
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS)}
              ocultarEnMovil={["proyecto", "emision", "total"]}
              vacio={
                <EmptyState
                  icono={HandCoins}
                  titulo="Todavía no hay cuentas por cobrar"
                  descripcion="Registra la primera o llegarán solas al facturar en ventas o desde el Buzón SAT."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <PanelCuentaPorCobrar
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        cuenta={seleccionada}
        cuentas={cuentas.datos}
        cliente={
          seleccionada
            ? (nombreCliente.get(seleccionada.clienteId) ?? "Cliente sin registro")
            : ""
        }
        proyecto={
          seleccionada?.proyectoId ? porProyecto.get(seleccionada.proyectoId) : undefined
        }
        categoria={categorias.datos.find(
          (categoria) => categoria.id === seleccionada?.categoriaId,
        )}
        pagos={pagos.datos}
        seguimientos={seguimientos.datos}
        bancos={bancos.datos}
        conProyectos={conProyectos}
        hoy={fechaHoy}
      />

      <DialogoCuentaPorCobrar
        abierto={creando}
        onAbiertoChange={setCreando}
        cuentas={cuentas.datos}
      />
    </>
  );
}
