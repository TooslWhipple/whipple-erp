"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Receipt } from "lucide-react";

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
import {
  CLASIFICACIONES_GASTO,
  ETIQUETA_CLASIFICACION,
  repoCategorias,
  repoProveedores,
  type ClasificacionGasto,
} from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { SIN_FILTROS, hayFiltros, type FiltroEstado } from "../comun/filtros";
import { FiltroFechas, FiltroTercero, SelectFiltro } from "../comun/piezas";
import { kpisCartera } from "../dominio/cartera";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  estadoDeCuenta,
} from "../dominio/cuentas";
import type { CuentaPorPagar } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorPagar,
  repoPagos,
} from "../datos/repositorios";
import {
  conteoPestanasPorPagar,
  filtrarCuentasPorPagar,
  type FiltrosCuentaPorPagar,
} from "./agregados";
import { AntiguedadPorPagar } from "./antiguedad";
import { DialogoCuentaPorPagar } from "./dialogo-cuenta";
import { PanelCuentaPorPagar } from "./panel-cuenta";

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

const OPCIONES_CLASIFICACION = CLASIFICACIONES_GASTO.map((clasificacion) => ({
  valor: clasificacion,
  etiqueta: ETIQUETA_CLASIFICACION[clasificacion],
}));

const SIN_FILTROS_PAGAR: FiltrosCuentaPorPagar = SIN_FILTROS;

interface FilaCuenta {
  cuenta: CuentaPorPagar;
  proveedor: string;
  proyecto: string;
}

/**
 * Cuentas por pagar: lo que se debe a proveedores, con indicadores, filtros
 * (incluida la clasificación del gasto), tabla con inspector y antigüedad. `idInicial` abre el panel de
 * `/finanzas/cuentas-por-pagar?id=<cuentaId>`.
 */
export function PantallaCuentasPorPagar({ idInicial }: { idInicial?: string }) {
  const cuentas = useLista(repoCuentasPorPagar);
  const proveedores = useLista(repoProveedores);
  const proyectos = useLista(repoProyectos);
  const categorias = useLista(repoCategorias);
  const pagos = useLista(repoPagos);
  const bancos = useLista(repoCuentasBancarias);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("finanzas.cuentas-por-pagar.crear");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [vista, setVista] = useState<Vista>("cuentas");
  const [filtros, setFiltros] = useState<FiltrosCuentaPorPagar>(SIN_FILTROS_PAGAR);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    idInicial ? { id: idInicial, abierto: true } : null,
  );

  const consultas = [cuentas, proveedores, proyectos, categorias, pagos, bancos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreProveedor = useMemo(
    () => new Map(proveedores.datos.map((proveedor) => [proveedor.id, proveedor.nombre])),
    [proveedores.datos],
  );
  const porProyecto = useMemo(
    () => new Map(proyectos.datos.map((proyecto) => [proyecto.id, proyecto])),
    [proyectos.datos],
  );
  // Con el módulo de proyectos apagado, su filtro no aplica (decisión 9).
  const filtrosEfectivos = useMemo(
    (): FiltrosCuentaPorPagar =>
      conProyectos ? filtros : { ...filtros, proyectoId: undefined },
    [conProyectos, filtros],
  );
  const filas = useMemo(
    () =>
      filtrarCuentasPorPagar(cuentas.datos, filtrosEfectivos, fechaHoy).map(
        (cuenta): FilaCuenta => {
          const proyecto = cuenta.proyectoId
            ? porProyecto.get(cuenta.proyectoId)
            : undefined;
          return {
            cuenta,
            proveedor:
              nombreProveedor.get(cuenta.proveedorId) ?? "Proveedor sin registro",
            proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          };
        },
      ),
    [cuentas.datos, filtrosEfectivos, fechaHoy, nombreProveedor, porProyecto],
  );
  const conteo = conteoPestanasPorPagar(cuentas.datos, filtrosEfectivos, fechaHoy);
  const kpis = kpisCartera(cuentas.datos, fechaHoy);
  const filtrando =
    hayFiltros(filtrosEfectivos) || filtrosEfectivos.clasificacion !== undefined;
  const seleccionada = inspector
    ? cuentas.datos.find((cuenta) => cuenta.id === inspector.id)
    : undefined;

  const opcionesProveedor = [
    ...new Set(cuentas.datos.map((cuenta) => cuenta.proveedorId)),
  ]
    .map((id) => ({ valor: id, etiqueta: nombreProveedor.get(id) ?? id }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
  const opcionesProyecto = proyectos.datos.map((proyecto) => ({
    valor: proyecto.id,
    etiqueta: `${proyecto.clave} · ${proyecto.nombre}`,
  }));
  const opcionesCategoria = categorias.datos
    .filter((categoria) => categoria.tipo === "EGRESO")
    .map((categoria) => ({ valor: categoria.id, etiqueta: categoria.nombre }));

  function cambiarFiltros(cambios: Partial<FiltrosCuentaPorPagar>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
  }

  function reintentar() {
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });
  }

  const importe = (
    valor: (cuenta: CuentaPorPagar) => number,
    id: string,
    header: string,
    fuerte?: boolean,
  ): ColumnDef<FilaCuenta> => ({
    id,
    header,
    accessorFn: (fila) => valor(fila.cuenta),
    cell: ({ row }) => (
      <MoneyAmount
        valor={valor(row.original.cuenta)}
        moneda={row.original.cuenta.moneda}
        className={fuerte ? "font-medium" : undefined}
      />
    ),
    meta: { alinear: "derecha" },
  });

  const columnas: ColumnDef<FilaCuenta>[] = [
    {
      id: "proveedor",
      header: "Proveedor",
      accessorFn: (fila) => fila.proveedor,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium text-texto">
          {row.original.proveedor}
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
                <span className="block max-w-48 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<FilaCuenta>,
        ]
      : []),
    {
      id: "folio",
      header: "Folio",
      accessorFn: (fila) => fila.cuenta.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.cuenta.folio}</span>
      ),
    },
    {
      id: "descripcion",
      header: "Descripción",
      accessorFn: (fila) => fila.cuenta.descripcion,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate text-texto-secundario">
          {row.original.cuenta.descripcion}
        </span>
      ),
    },
    {
      id: "clasificacion",
      header: "Clasificación",
      accessorFn: (fila) =>
        fila.cuenta.clasificacion
          ? ETIQUETA_CLASIFICACION[fila.cuenta.clasificacion]
          : "",
      cell: ({ row }) =>
        row.original.cuenta.clasificacion ? (
          ETIQUETA_CLASIFICACION[row.original.cuenta.clasificacion]
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    importe((cuenta) => cuenta.total, "total", "Total"),
    importe((cuenta) => cuenta.pagado, "pagado", "Pagado"),
    importe((cuenta) => cuenta.saldo, "saldo", "Saldo", true),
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
        titulo="Cuentas por pagar"
        conteo={cuentas.datos.length}
        descripcion="Lo que debes a proveedores y contratistas: pagos, vencimientos y clasificación del gasto."
        acciones={
          <SoloConPermiso permiso="finanzas.cuentas-por-pagar.crear">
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
        <AntiguedadPorPagar
          cuentas={cuentas.datos}
          proveedores={proveedores.datos}
          hoy={fechaHoy}
          cargando={cargando}
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por pagar"
              valor={formatMonedaCompacta(kpis.saldo)}
              subtexto={
                kpis.fueraDeMoneda > 0
                  ? `Sin ${formatNumero(kpis.fueraDeMoneda)} ${kpis.fueraDeMoneda === 1 ? "cuenta" : "cuentas"} en USD`
                  : "Saldo pendiente en MXN"
              }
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
              etiqueta="Pagado"
              valor={formatMonedaCompacta(kpis.pagado)}
              subtexto="De lo recibido"
              tono="positivo"
              cargando={cargando}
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
              onLimpiar={filtrando ? () => setFiltros(SIN_FILTROS_PAGAR) : undefined}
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
                id="cxp-filtro-proveedor"
                todos="Todos los proveedores"
                opciones={opcionesProveedor}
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
                etiqueta="Filtrar por clasificación"
                todos="Todas las clasificaciones"
                opciones={OPCIONES_CLASIFICACION}
                valor={filtros.clasificacion}
                onChange={(valor) =>
                  cambiarFiltros({
                    clasificacion: valor as ClasificacionGasto | undefined,
                  })
                }
                ancho="w-48"
              />
              <SelectFiltro
                etiqueta="Filtrar por categoría"
                todos="Todas las categorías"
                opciones={opcionesCategoria}
                valor={filtros.categoriaId}
                onChange={(categoriaId) => cambiarFiltros({ categoriaId })}
              />
              <FiltroFechas
                id="cxp-filtro-fechas"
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
              busqueda={{
                marcador: "Buscar por folio, proveedor, descripción o proyecto",
              }}
              exportar={{ nombreArchivo: "cuentas-por-pagar" }}
              onFilaClick={(fila) => setInspector({ id: fila.cuenta.id, abierto: true })}
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS_PAGAR)}
              ocultarEnMovil={[
                "proyecto",
                "descripcion",
                "clasificacion",
                "total",
                "pagado",
              ]}
              vacio={
                <EmptyState
                  icono={Receipt}
                  titulo="Todavía no hay cuentas por pagar"
                  descripcion="Registra la primera o llegarán solas desde compras, obra o el Buzón SAT."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <PanelCuentaPorPagar
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        cuenta={seleccionada}
        cuentas={cuentas.datos}
        proveedor={
          seleccionada
            ? (nombreProveedor.get(seleccionada.proveedorId) ?? "Proveedor sin registro")
            : ""
        }
        proyecto={
          seleccionada?.proyectoId ? porProyecto.get(seleccionada.proyectoId) : undefined
        }
        categoria={categorias.datos.find(
          (categoria) => categoria.id === seleccionada?.categoriaId,
        )}
        pagos={pagos.datos}
        bancos={bancos.datos}
        conProyectos={conProyectos}
        hoy={fechaHoy}
      />

      <DialogoCuentaPorPagar
        abierto={creando}
        onAbiertoChange={setCreando}
        cuentas={cuentas.datos}
      />
    </>
  );
}
