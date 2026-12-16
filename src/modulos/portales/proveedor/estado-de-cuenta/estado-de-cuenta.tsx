"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ScrollText } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
} from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatFecha, formatMesAnio, formatMoneda } from "@/nucleo/formato";

import { MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import {
  ETIQUETA_TIPO_MOVIMIENTO,
  mesesConMovimientos,
  movimientosDelMes,
} from "../dominio/estado-de-cuenta";
import type { MovimientoDeCuenta } from "../dominio/tipos";

const TODOS_LOS_MESES = "todos";

const COLUMNAS: ColumnDef<MovimientoDeCuenta>[] = [
  {
    id: "fecha",
    header: "Fecha",
    accessorFn: (m) => m.fecha,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(getValue<string>())}
      </span>
    ),
  },
  {
    id: "movimiento",
    header: "Movimiento",
    accessorFn: (m) => ETIQUETA_TIPO_MOVIMIENTO[m.tipo],
  },
  {
    id: "referencia",
    header: "Referencia",
    accessorFn: (m) => m.referencia,
    cell: ({ getValue }) => (
      <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
    ),
  },
  {
    id: "aFavor",
    header: "A tu favor",
    accessorFn: (m) => m.aFavor,
    cell: ({ getValue }) =>
      getValue<number>() > 0 ? (
        <MoneyAmount valor={getValue<number>()} />
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
    meta: { alinear: "derecha" },
  },
  {
    id: "enContra",
    header: "En tu contra",
    accessorFn: (m) => m.enContra,
    cell: ({ row }) =>
      row.original.enContra > 0 ? (
        <MoneyAmount valor={row.original.enContra} />
      ) : row.original.informativo > 0 ? (
        <span className="flex flex-col items-end text-texto-secundario">
          <MoneyAmount valor={row.original.informativo} />
          <span className="text-xs">ya descontado, no mueve el saldo</span>
        </span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
    meta: { alinear: "derecha" },
  },
  {
    id: "saldo",
    header: "Saldo",
    accessorFn: (m) => m.saldo,
    cell: ({ getValue }) => (
      <MoneyAmount valor={getValue<number>()} className="font-medium" />
    ),
    meta: { alinear: "derecha" },
  },
];

/**
 * Estado de cuenta del proveedor: sus facturas, los pagos que le hicimos y
 * los cargos por daño, con saldo corrido y filtro por mes. Sin
 * `mercancia-danada`, sin renglones de cargos. El saldo final es el «Total a
 * cobrar» del inicio.
 */
export function EstadoDeCuentaDelPortal() {
  const portal = usePortal();
  const [mes, setMes] = useState(TODOS_LOS_MESES);

  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Estados de cuenta"
      descripcion="Tus facturas, los pagos que te hicimos y los cargos, con su saldo."
    >
      {(datos) => {
        const estado = datos.estadoDeCuenta;
        const meses = mesesConMovimientos(estado.movimientos);
        const filas =
          mes === TODOS_LOS_MESES
            ? estado.movimientos
            : movimientosDelMes(estado.movimientos, mes);
        const itemsMes: Record<string, string> = {
          [TODOS_LOS_MESES]: "Todos los meses",
          ...Object.fromEntries(meses.map((m) => [m, formatMesAnio(m)])),
        };
        const conCargos = portal.soluciones.mercanciaDanada;
        return (
          <>
            <KpiRow>
              <KpiCard etiqueta="Facturado" valor={formatMoneda(estado.facturado)} />
              <KpiCard etiqueta="Pagado" valor={formatMoneda(estado.pagado)} />
              {conCargos ? (
                <KpiCard
                  etiqueta="Cargos pendientes"
                  valor={formatMoneda(estado.cargosPendientes)}
                  subtexto={`${formatMoneda(estado.cargosDescontados)} ya descontado`}
                  tono={estado.cargosPendientes > 0 ? "alerta" : "neutro"}
                />
              ) : null}
              <KpiCard
                etiqueta="Saldo final"
                valor={formatMoneda(estado.saldoFinal)}
                subtexto="lo que te falta por cobrar"
                tono={estado.saldoFinal < 0 ? "peligro" : "positivo"}
              />
            </KpiRow>
            <div className="flex flex-col gap-3">
              <BarraFiltros
                onLimpiar={
                  mes === TODOS_LOS_MESES ? undefined : () => setMes(TODOS_LOS_MESES)
                }
              >
                <div className="py-1.5">
                  <Select
                    items={itemsMes}
                    value={mes}
                    onValueChange={(valor) =>
                      setMes(valor ? String(valor) : TODOS_LOS_MESES)
                    }
                  >
                    <SelectTrigger size="sm" aria-label="Mes" className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(itemsMes).map(([valor, etiqueta]) => (
                        <SelectItem key={valor} value={valor}>
                          {etiqueta}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </BarraFiltros>
              <DataTable
                columnas={COLUMNAS}
                datos={filas}
                idDeFila={(m) => m.id}
                exportar={{ nombreArchivo: "estado-de-cuenta" }}
                filtrosActivos={mes !== TODOS_LOS_MESES}
                onLimpiarFiltros={() => setMes(TODOS_LOS_MESES)}
                ocultarEnMovil={["referencia"]}
                vacio={
                  <EmptyState
                    icono={ScrollText}
                    titulo="Sin movimientos"
                    descripcion="Tus facturas y los pagos que te hagamos aparecen aquí."
                  />
                }
              />
            </div>
          </>
        );
      }}
    </MarcoDelPortal>
  );
}
