"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  MoneyAmount,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import { formatFecha, formatMoneda } from "@/nucleo/formato";

import { MarcoDelPortalInversionista } from "../comun/piezas";
import { usePortalInversionista } from "../comun/use-portal-inversionista";
import {
  ETIQUETA_TIPO_DE_MOVIMIENTO,
  filtrarMovimientos,
  totalesDeMovimientos,
} from "../dominio/posicion";
import type {
  DatosDelPortalInversionista,
  FiltroDeTipo,
  MovimientoDeCapital,
} from "../dominio/tipos";

const CUALQUIER_FONDO = "todos";

const OPCIONES_DE_TIPO: readonly { valor: FiltroDeTipo; etiqueta: string }[] = [
  { valor: "TODOS", etiqueta: "Todos" },
  { valor: "APORTACION", etiqueta: "Aportaciones" },
  { valor: "DISTRIBUCION", etiqueta: "Distribuciones" },
];

function Contenido({ datos }: { datos: DatosDelPortalInversionista }) {
  const [tipo, setTipo] = useState<FiltroDeTipo>("TODOS");
  const [fondoId, setFondoId] = useState(CUALQUIER_FONDO);
  const nombreDelFondo = useMemo(
    () => new Map(datos.fondos.map((f) => [f.id, f.nombre])),
    [datos.fondos],
  );
  const filas = useMemo(
    () =>
      filtrarMovimientos(datos.movimientos, {
        tipo,
        ...(fondoId === CUALQUIER_FONDO ? {} : { fondoId }),
      }),
    [datos.movimientos, tipo, fondoId],
  );
  const totales = totalesDeMovimientos(filas);
  const columnas = useMemo<ColumnDef<MovimientoDeCapital>[]>(
    () => [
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
        id: "fondo",
        header: "Fondo",
        accessorFn: (m) => nombreDelFondo.get(m.fondoId) ?? m.fondoId,
      },
      {
        id: "tipo",
        header: "Tipo",
        accessorFn: (m) => ETIQUETA_TIPO_DE_MOVIMIENTO[m.tipo],
        cell: ({ row }) => (
          <StatusChip
            tono={row.original.tipo === "APORTACION" ? "azul" : "verde"}
            etiqueta={ETIQUETA_TIPO_DE_MOVIMIENTO[row.original.tipo]}
          />
        ),
      },
      {
        id: "monto",
        header: "Monto",
        accessorFn: (m) => m.monto,
        cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
        meta: { alinear: "derecha" },
      },
      { id: "concepto", header: "Concepto", accessorFn: (m) => m.concepto },
    ],
    [nombreDelFondo],
  );

  return (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard etiqueta="Aportaciones" valor={formatMoneda(totales.aportaciones)} />
        <KpiCard etiqueta="Distribuciones" valor={formatMoneda(totales.distribuciones)} />
      </KpiRow>
      <div className="flex flex-wrap items-end gap-4">
        <PillsFiltro
          etiqueta="Tipo de movimiento"
          opciones={OPCIONES_DE_TIPO}
          valor={tipo}
          onChange={setTipo}
        />
        <div className="w-64 max-w-full">
          <ListaDesplegable
            id="filtro-de-fondo"
            etiqueta="Fondo"
            opciones={[
              { valor: CUALQUIER_FONDO, etiqueta: "Todos los fondos" },
              ...datos.fondos.map((f) => ({ valor: f.id, etiqueta: f.nombre })),
            ]}
            valor={fondoId}
            onChange={setFondoId}
          />
        </div>
      </div>
      <DataTable
        columnas={columnas}
        datos={filas}
        idDeFila={(m) => m.id}
        busqueda={{ marcador: "Buscar por fondo o concepto" }}
        exportar={{ nombreArchivo: "movimientos-de-capital" }}
        filtrosActivos={tipo !== "TODOS" || fondoId !== CUALQUIER_FONDO}
        onLimpiarFiltros={() => {
          setTipo("TODOS");
          setFondoId(CUALQUIER_FONDO);
        }}
        ocultarEnMovil={["concepto"]}
      />
    </div>
  );
}

export function PantallaMovimientosDeCapital() {
  const portal = usePortalInversionista();
  return (
    <MarcoDelPortalInversionista
      portal={portal}
      titulo="Movimientos de capital"
      descripcion="Tus aportaciones y distribuciones, de la más reciente a la más antigua."
    >
      {(datos) => <Contenido datos={datos} />}
    </MarcoDelPortalInversionista>
  );
}
