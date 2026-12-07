"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BookOpen, Plus, Search, Sparkles } from "lucide-react";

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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { repoCategorias } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar, repoPagos } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy, mesDe } from "@/nucleo/fechas";
import { formatFecha, formatMesAnio, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCuentasContables, repoPolizas } from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_POLIZA,
  ETIQUETA_ORIGEN_POLIZA,
  ETIQUETA_TIPO_POLIZA,
  TIPOS_POLIZA,
  TONO_ESTADO_POLIZA,
  totalesDePoliza,
} from "../dominio/polizas";
import type { EstadoPoliza, Poliza } from "../dominio/tipos";
import {
  SIN_OPERACIONES,
  conteoPorTipoYEstado,
  filtrarPolizas,
  kpisDelMes,
  mesesConPolizas,
  mesesGenerables,
  operacionesSinPoliza,
  type FiltroEstadoPoliza,
  type FiltroTipoPoliza,
  type FiltrosPolizas,
} from "./agregados";
import { DialogoGenerar } from "./dialogo-generar";
import { DialogoPoliza } from "./dialogo-poliza";
import { PanelPoliza } from "./panel-poliza";

const SIN_FILTROS: FiltrosPolizas = {
  tipo: "TODOS",
  estado: "TODOS",
  mes: null,
  busqueda: "",
};

const ESTADOS: readonly EstadoPoliza[] = ["BORRADOR", "APLICADA", "CANCELADA"];

/** Valor del selector de mes para "todos los meses". */
const TODOS_LOS_MESES = "todos";

const SIN_POLIZAS: never[] = [];

/**
 * Pólizas: indicadores del mes, filtros por tipo, estado y mes, la lista con
 * inspector, la captura manual y la generación de pólizas automáticas desde
 * finanzas.
 */
export function PantallaPolizas() {
  const polizas = useLista(repoPolizas);
  const todas = useConsulta([repoPolizas.coleccion, "todas"], () =>
    repoPolizas.listarTodas(),
  );
  const cuentas = useLista(repoCuentasContables);
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const pagos = useLista(repoPagos);
  const categorias = useLista(repoCategorias);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("contabilidad.polizas.crear");
  const puedeAplicar = usePermiso("contabilidad.polizas.aplicar");
  const puedeGenerar = puedeCrear && puedeAplicar;
  const fechaHoy = hoy();

  const [filtros, setFiltros] = useState<FiltrosPolizas>(SIN_FILTROS);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );
  const [captura, setCaptura] = useState<{ poliza?: Poliza } | null>(null);
  const [generando, setGenerando] = useState(false);

  const consultas = [
    polizas,
    todas,
    cuentas,
    cuentasPorCobrar,
    cuentasPorPagar,
    pagos,
    categorias,
  ];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const polizasTodas = todas.datos ?? SIN_POLIZAS;

  const mesKpi = filtros.mes ?? mesDe(fechaHoy);
  const filtradas = useMemo(
    () => filtrarPolizas(polizas.datos, filtros),
    [polizas.datos, filtros],
  );
  const conteo = useMemo(
    () => conteoPorTipoYEstado(polizas.datos, filtros),
    [polizas.datos, filtros],
  );
  const kpis = kpisDelMes(polizas.datos, mesKpi);
  const datosFinanzas = {
    cuentasPorCobrar: cuentasPorCobrar.datos,
    cuentasPorPagar: cuentasPorPagar.datos,
    pagos: pagos.datos,
    categorias: categorias.datos,
    cuentas: cuentas.datos,
    polizasTodas,
  };
  // Con las consultas a medias, `useLista` entrega listas vacías: no se calcula hasta tenerlas todas.
  const operacionesDe = (mes: string) =>
    cargando ? SIN_OPERACIONES : operacionesSinPoliza(datosFinanzas, mes, fechaHoy);
  const sinPoliza = operacionesDe(mesKpi);
  const mesesFiltro = mesesConPolizas(polizas.datos, fechaHoy);
  const mesesParaGenerar = mesesGenerables(polizasTodas, fechaHoy);
  const filtrando =
    filtros.tipo !== "TODOS" ||
    filtros.estado !== "TODOS" ||
    filtros.mes !== null ||
    filtros.busqueda.trim() !== "";
  const seleccionada = inspector
    ? polizas.datos.find((poliza) => poliza.id === inspector.id)
    : undefined;

  function cambiarFiltros(cambios: Partial<FiltrosPolizas>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
  }

  const itemsMes = Object.fromEntries([
    [TODOS_LOS_MESES, "Todos los meses"],
    ...mesesFiltro.map((mes) => [mes, formatMesAnio(mes)]),
  ]);

  const columnas: ColumnDef<Poliza>[] = [
    {
      accessorKey: "folio",
      header: "Folio",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium">{row.original.folio}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (poliza) => ETIQUETA_TIPO_POLIZA[poliza.tipo],
    },
    {
      accessorKey: "fecha",
      header: "Fecha",
      cell: ({ row }) => formatFecha(row.original.fecha),
      meta: { valorCsv: (poliza: Poliza) => poliza.fecha },
    },
    {
      accessorKey: "concepto",
      header: "Concepto",
      cell: ({ row }) => (
        <span className="block max-w-72 truncate">{row.original.concepto}</span>
      ),
    },
    {
      id: "cargos",
      header: "Cargos",
      accessorFn: (poliza) => totalesDePoliza(poliza).cargos,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (poliza) => ETIQUETA_ORIGEN_POLIZA[poliza.origen],
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (poliza) => ETIQUETA_ESTADO_POLIZA[poliza.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_POLIZA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_POLIZA[row.original.estado]}
        />
      ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCaptura({})}>
      <Plus aria-hidden />
      Nueva póliza
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Pólizas"
        conteo={polizas.datos.length}
        descripcion="Registros contables de partida doble: solo las aplicadas cuentan en la balanza y los estados financieros."
        acciones={
          <>
            {puedeGenerar ? (
              <Button
                variant="outline"
                disabled={cargando}
                onClick={() => setGenerando(true)}
              >
                <Sparkles aria-hidden />
                Generar pólizas del mes
              </Button>
            ) : null}
            <SoloConPermiso permiso="contabilidad.polizas.crear">
              {botonNueva}
            </SoloConPermiso>
          </>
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
              etiqueta={`Aplicadas en ${formatMesAnio(mesKpi)}`}
              valor={formatNumero(kpis.aplicadas)}
              subtexto="Cuentan en los estados financieros"
              cargando={cargando}
            />
            <KpiCard
              etiqueta={`Borradores en ${formatMesAnio(mesKpi)}`}
              valor={formatNumero(kpis.borradores)}
              subtexto={kpis.borradores > 0 ? "Por revisar y aplicar" : "Sin pendientes"}
              tono={kpis.borradores > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() =>
                cambiarFiltros({
                  estado: filtros.estado === "BORRADOR" ? "TODOS" : "BORRADOR",
                  mes: mesKpi,
                })
              }
              activo={filtros.estado === "BORRADOR"}
            />
            <KpiCard
              etiqueta="Operaciones sin póliza"
              valor={formatNumero(sinPoliza.cantidad)}
              subtexto={
                sinPoliza.aviso
                  ? sinPoliza.aviso
                  : sinPoliza.mesSembrado
                    ? "Mes sembrado"
                    : sinPoliza.fueraPorMoneda > 0
                      ? `${formatNumero(sinPoliza.fueraPorMoneda)} fuera por estar en dólares`
                      : `De finanzas en ${formatMesAnio(mesKpi)}`
              }
              tono={
                sinPoliza.aviso ? "peligro" : sinPoliza.cantidad > 0 ? "alerta" : "neutro"
              }
              cargando={cargando}
              onClick={
                puedeGenerar && sinPoliza.cantidad > 0
                  ? () => setGenerando(true)
                  : undefined
              }
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={filtrando ? () => setFiltros(SIN_FILTROS) : undefined}
            >
              <PillsFiltro<FiltroEstadoPoliza>
                etiqueta="Estado"
                valor={filtros.estado}
                onChange={(estado) => cambiarFiltros({ estado })}
                opciones={[
                  { valor: "TODOS", etiqueta: "Todas", conteo: conteo.estado.TODOS },
                  ...ESTADOS.map((estado) => ({
                    valor: estado,
                    etiqueta: ETIQUETA_ESTADO_POLIZA[estado],
                    conteo: conteo.estado[estado],
                  })),
                ]}
              />
            </BarraFiltros>
            <div className="flex flex-wrap items-center gap-3">
              <PillsFiltro<FiltroTipoPoliza>
                etiqueta="Tipo"
                valor={filtros.tipo}
                onChange={(tipo) => cambiarFiltros({ tipo })}
                opciones={[
                  {
                    valor: "TODOS",
                    etiqueta: "Todos los tipos",
                    conteo: conteo.tipo.TODOS,
                  },
                  ...TIPOS_POLIZA.map((tipo) => ({
                    valor: tipo,
                    etiqueta: ETIQUETA_TIPO_POLIZA[tipo],
                    conteo: conteo.tipo[tipo],
                  })),
                ]}
              />
              <Select
                items={itemsMes}
                value={filtros.mes ?? TODOS_LOS_MESES}
                onValueChange={(valor) =>
                  cambiarFiltros({
                    mes:
                      valor === null || valor === TODOS_LOS_MESES ? null : String(valor),
                  })
                }
              >
                <SelectTrigger size="sm" aria-label="Filtrar por mes" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS_LOS_MESES}>Todos los meses</SelectItem>
                  {mesesFiltro.map((mes) => (
                    <SelectItem key={mes} value={mes}>
                      {formatMesAnio(mes)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="w-full max-w-xs">
                <InputGroup>
                  <InputGroupAddon>
                    <Search aria-hidden />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="search"
                    aria-label="Buscar por folio o concepto"
                    placeholder="Buscar por folio o concepto"
                    value={filtros.busqueda}
                    onChange={(evento) =>
                      cambiarFiltros({ busqueda: evento.target.value })
                    }
                  />
                </InputGroup>
              </div>
            </div>
            <DataTable
              columnas={columnas}
              datos={filtradas}
              cargando={cargando}
              idDeFila={(poliza) => poliza.id}
              exportar={{ nombreArchivo: "polizas" }}
              onFilaClick={(poliza) => setInspector({ id: poliza.id, abierto: true })}
              filaActivaId={inspector?.abierto ? inspector.id : undefined}
              filtrosActivos={filtrando}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS)}
              ocultarEnMovil={["tipo", "origen", "cargos"]}
              vacio={
                <EmptyState
                  icono={BookOpen}
                  titulo="Todavía no hay pólizas"
                  descripcion="Captura la primera o genera las del mes a partir de las operaciones de finanzas."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <PanelPoliza
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        poliza={seleccionada}
        cuentas={cuentas.datos}
        onEditar={(poliza) => {
          setInspector((actual) => actual && { ...actual, abierto: false });
          setCaptura({ poliza });
        }}
      />

      <DialogoPoliza
        abierto={captura !== null}
        onAbiertoChange={(abrir) => !abrir && setCaptura(null)}
        poliza={captura?.poliza}
        cuentas={cuentas.datos}
      />

      <DialogoGenerar
        abierto={generando}
        onAbiertoChange={setGenerando}
        meses={mesesParaGenerar}
        operacionesDe={operacionesDe}
      />
    </>
  );
}
