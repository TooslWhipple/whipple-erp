"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeftRight } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { finDeMes, hoy, inicioDeMes } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Moneda } from "@/nucleo/tipos";

import { nombreDeBanco } from "../comun/dialogo-pago";
import { SelectFiltro } from "../comun/piezas";
import { ETIQUETA_REGISTRO_AUTOMATICO } from "../dominio/conciliacion";
import { ETIQUETA_METODO_PAGO, METODOS_PAGO } from "../dominio/cuentas";
import type { MetodoPago, Pago } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoPagos,
} from "../datos/repositorios";
import {
  filtrarPagos,
  flujoPorSemana,
  kpisPagos,
  type FiltroTipoPago,
  type FiltrosPagos,
} from "./agregados";

/** Un pago con lo que la tabla muestra de su cuenta, su tercero, su banco y quién lo registró. */
interface FilaPago extends Pago {
  moneda: Moneda;
  folio: string;
  tercero: string;
  banco: string;
  registro: string;
}

const OPCIONES_METODO = METODOS_PAGO.map((metodo) => ({
  valor: metodo,
  etiqueta: ETIQUETA_METODO_PAGO[metodo],
}));

function periodoDelMes(fecha: string): Pick<FiltrosPagos, "desde" | "hasta"> {
  return { desde: inicioDeMes(fecha), hasta: finDeMes(fecha) };
}

/**
 * Pagos y cobros: todos los movimientos de dinero de las cuentas, con
 * indicadores y flujo semanal del periodo. Es de solo lectura: los pagos se
 * registran y anulan desde su cuenta.
 */
export function PantallaPagos() {
  const pagos = useLista(repoPagos);
  const cobrar = useLista(repoCuentasPorCobrar);
  const pagar = useLista(repoCuentasPorPagar);
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const bancos = useLista(repoCuentasBancarias);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [filtros, setFiltros] = useState<FiltrosPagos>({
    tipo: "TODOS",
    ...periodoDelMes(fechaHoy),
  });

  const consultas = [pagos, cobrar, pagar, clientes, proveedores, bancos, usuarios];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo((): FilaPago[] => {
    const cuentasCobrar = new Map(cobrar.datos.map((c) => [c.id, c]));
    const cuentasPagar = new Map(pagar.datos.map((c) => [c.id, c]));
    const nombreCliente = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
    const nombreProveedor = new Map(proveedores.datos.map((p) => [p.id, p.nombre]));
    const nombreBanco = new Map(bancos.datos.map((b) => [b.id, nombreDeBanco(b)]));
    const nombreUsuario = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
    return pagos.datos.map((pago) => {
      const cuentaCobro =
        pago.tipo === "COBRO" ? cuentasCobrar.get(pago.cuentaId) : undefined;
      const cuentaPago =
        pago.tipo === "PAGO" ? cuentasPagar.get(pago.cuentaId) : undefined;
      const tercero = cuentaCobro
        ? nombreCliente.get(cuentaCobro.clienteId)
        : cuentaPago
          ? nombreProveedor.get(cuentaPago.proveedorId)
          : undefined;
      return {
        ...pago,
        moneda: (cuentaCobro ?? cuentaPago)?.moneda ?? "MXN",
        folio: (cuentaCobro ?? cuentaPago)?.folio ?? "",
        tercero: tercero ?? "Sin registro",
        banco: pago.cuentaBancariaId
          ? (nombreBanco.get(pago.cuentaBancariaId) ?? "")
          : "",
        registro:
          pago.registradoPor === USUARIO_SISTEMA
            ? ETIQUETA_REGISTRO_AUTOMATICO
            : (nombreUsuario.get(pago.registradoPor) ?? pago.registradoPor),
      };
    });
  }, [
    pagos.datos,
    cobrar.datos,
    pagar.datos,
    clientes.datos,
    proveedores.datos,
    bancos.datos,
    usuarios.datos,
  ]);

  const enPeriodo = useMemo(
    () =>
      filtrarPagos(filas, filtros).sort(
        (a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id),
      ),
    [filas, filtros],
  );
  const kpis = kpisPagos(enPeriodo);
  const semanas = flujoPorSemana(enPeriodo, filtros.desde, filtros.hasta).map(
    (semana) => ({
      ...semana,
      etiqueta: formatFecha(semana.semana),
    }),
  );
  const periodoInicial = periodoDelMes(fechaHoy);
  const filtrando =
    filtros.tipo !== "TODOS" ||
    filtros.metodo !== undefined ||
    filtros.desde !== periodoInicial.desde ||
    filtros.hasta !== periodoInicial.hasta;

  function limpiar() {
    setFiltros({ tipo: "TODOS", ...periodoDelMes(fechaHoy) });
  }

  const columnas: ColumnDef<FilaPago>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (fila) => (fila.tipo === "COBRO" ? "Cobro" : "Pago"),
    },
    {
      id: "tercero",
      header: "Cliente o proveedor",
      accessorFn: (fila) => fila.tercero,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium">
          {row.original.tercero}
        </span>
      ),
    },
    {
      id: "folio",
      header: "Folio de la cuenta",
      accessorFn: (fila) => fila.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "metodo",
      header: "Método",
      accessorFn: (fila) => ETIQUETA_METODO_PAGO[fila.metodo],
    },
    {
      id: "referencia",
      header: "Referencia",
      accessorFn: (fila) => fila.referencia ?? "",
      cell: ({ row }) =>
        row.original.referencia ? (
          <span className="font-mono text-xs">{row.original.referencia}</span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    {
      id: "banco",
      header: "Cuenta bancaria",
      accessorFn: (fila) => fila.banco,
      cell: ({ row }) =>
        row.original.banco ? (
          <span className="block max-w-56 truncate">{row.original.banco}</span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (fila) => (fila.tipo === "COBRO" ? fila.monto : -fila.monto),
      cell: ({ row }) => (
        <MoneyAmount
          valor={row.original.tipo === "COBRO" ? row.original.monto : -row.original.monto}
          moneda={row.original.moneda}
          conSigno
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha", etiquetaCsv: "Monto (con signo)" },
    },
    {
      id: "registro",
      header: "Registró",
      accessorFn: (fila) => fila.registro,
      cell: ({ row }) => (
        <span className="block max-w-44 truncate text-texto-secundario">
          {row.original.registro}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Pagos y cobros"
        conteo={enPeriodo.length}
        descripcion="El dinero que entró y salió por las cuentas. Se registran y anulan desde cada cuenta."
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
              etiqueta="Cobrado"
              valor={formatMonedaCompacta(kpis.cobrado)}
              subtexto={
                kpis.fueraDeMoneda > 0
                  ? `Sin ${formatNumero(kpis.fueraDeMoneda)} en USD`
                  : "En el periodo, en MXN"
              }
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Pagado"
              valor={formatMonedaCompacta(kpis.pagado)}
              subtexto="En el periodo, en MXN"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Flujo neto"
              valor={formatMonedaCompacta(kpis.flujoNeto)}
              subtexto="Cobrado menos pagado"
              tono={kpis.flujoNeto < 0 ? "peligro" : "positivo"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Movimientos"
              valor={formatNumero(kpis.movimientos)}
              subtexto="Cobros y pagos del periodo"
              cargando={cargando}
            />
          </KpiRow>

          <SectionCard titulo="Cobrado contra pagado por semana">
            <GraficaBarras
              datos={semanas}
              claveX="etiqueta"
              series={[
                { clave: "cobrado", etiqueta: "Cobrado", tono: "serie1" },
                { clave: "pagado", etiqueta: "Pagado", tono: "serie2" },
              ]}
              formatoValor={formatMonedaCompacta}
              etiqueta="Cobrado contra pagado por semana del periodo, en MXN"
              alto={220}
            />
          </SectionCard>

          <div className="flex flex-col gap-3">
            <BarraFiltros onLimpiar={filtrando ? limpiar : undefined}>
              <div className="py-1.5">
                <SegmentedControl<FiltroTipoPago>
                  etiqueta="Tipo de movimiento"
                  valor={filtros.tipo}
                  onChange={(tipo) => setFiltros((actuales) => ({ ...actuales, tipo }))}
                  opciones={[
                    { valor: "TODOS", etiqueta: "Todos" },
                    { valor: "COBRO", etiqueta: "Cobros" },
                    { valor: "PAGO", etiqueta: "Pagos" },
                  ]}
                />
              </div>
              <SelectFiltro
                etiqueta="Filtrar por método"
                todos="Todos los métodos"
                opciones={OPCIONES_METODO}
                valor={filtros.metodo}
                onChange={(metodo) =>
                  setFiltros((actuales) => ({
                    ...actuales,
                    metodo: metodo as MetodoPago | undefined,
                  }))
                }
                ancho="w-44"
              />
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="pagos-desde"
                  className="text-xs font-normal text-texto-secundario"
                >
                  Del
                </Label>
                <Input
                  id="pagos-desde"
                  type="date"
                  className="w-40"
                  value={filtros.desde}
                  max={filtros.hasta}
                  onChange={(evento) =>
                    evento.target.value &&
                    setFiltros((actuales) => ({
                      ...actuales,
                      desde: evento.target.value,
                    }))
                  }
                />
                <Label
                  htmlFor="pagos-hasta"
                  className="text-xs font-normal text-texto-secundario"
                >
                  al
                </Label>
                <Input
                  id="pagos-hasta"
                  type="date"
                  className="w-40"
                  value={filtros.hasta}
                  min={filtros.desde}
                  onChange={(evento) =>
                    evento.target.value &&
                    setFiltros((actuales) => ({
                      ...actuales,
                      hasta: evento.target.value,
                    }))
                  }
                />
              </div>
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={enPeriodo}
              cargando={cargando}
              idDeFila={(fila) => fila.id}
              busqueda={{ marcador: "Buscar por cliente, proveedor, folio o referencia" }}
              exportar={{ nombreArchivo: "pagos-y-cobros" }}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiar}
              ocultarEnMovil={["metodo", "referencia", "banco", "registro"]}
              vacio={
                <EmptyState
                  icono={ArrowLeftRight}
                  titulo="Sin cobros ni pagos en este periodo"
                  descripcion="Se registran desde cada cuenta por cobrar o por pagar."
                />
              }
            />
          </div>
        </>
      )}
    </>
  );
}
