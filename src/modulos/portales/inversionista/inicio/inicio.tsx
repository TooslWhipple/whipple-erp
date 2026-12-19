"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Landmark } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaLineas,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  type TonoSerie,
} from "@/components/shared";
import { formatMoneda, formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";

import { MarcoDelPortalInversionista } from "../comun/piezas";
import { usePortalInversionista } from "../comun/use-portal-inversionista";
import {
  formatoMultiplo,
  posicionEnFondo,
  resumenDelInversionista,
  valorPorTrimestre,
} from "../dominio/posicion";
import type { DatosDelPortalInversionista, PosicionEnFondo } from "../dominio/tipos";

interface FilaDeFondo extends PosicionEnFondo {
  nombre: string;
  estrategia: string;
}

const TONOS: readonly TonoSerie[] = [
  "serie1",
  "serie2",
  "serie3",
  "serie4",
  "serie5",
  "serie6",
];

function dinero(
  id: string,
  header: string,
  valor: (f: FilaDeFondo) => number,
): ColumnDef<FilaDeFondo> {
  return {
    id,
    header,
    accessorFn: valor,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  };
}

const COLUMNAS: ColumnDef<FilaDeFondo>[] = [
  { id: "fondo", header: "Fondo", accessorFn: (f) => f.nombre },
  { id: "estrategia", header: "Estrategia", accessorFn: (f) => f.estrategia },
  dinero("comprometido", "Comprometido", (f) => f.comprometido),
  dinero("aportado", "Aportado", (f) => f.aportado),
  dinero("por-llamar", "Por llamar", (f) => f.porLlamar),
  dinero("distribuido", "Distribuido", (f) => f.distribuido),
  {
    id: "participacion",
    header: "Participación",
    accessorFn: (f) => f.participacion,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatPorcentaje(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  dinero("valor", "Valor", (f) => f.valorParticipacion),
  {
    id: "multiplo",
    header: "Múltiplo",
    accessorFn: (f) => f.multiplo ?? 0,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatoMultiplo(row.original.multiplo)}</span>
    ),
    meta: { alinear: "derecha" },
  },
];

const OCULTAR_EN_MOVIL = [
  "por-llamar",
  "distribuido",
  "participacion",
  "valor",
  "multiplo",
] as const;

function Contenido({ datos }: { datos: DatosDelPortalInversionista }) {
  const resumen = useMemo(() => resumenDelInversionista(datos), [datos]);
  const filas = useMemo<FilaDeFondo[]>(
    () =>
      datos.fondos.map((fondo) => ({
        ...posicionEnFondo(fondo.id, datos),
        nombre: fondo.nombre,
        estrategia: fondo.estrategia,
      })),
    [datos],
  );
  const grafica = useMemo(() => {
    const porTrimestre = new Map<string, Record<string, string | number>>();
    for (const fondo of datos.fondos) {
      for (const punto of valorPorTrimestre(fondo.id, datos)) {
        const fila = porTrimestre.get(punto.trimestre) ?? { trimestre: punto.trimestre };
        fila[fondo.id] = punto.valor;
        porTrimestre.set(punto.trimestre, fila);
      }
    }
    return [...porTrimestre.values()].sort((a, b) =>
      String(a.trimestre).localeCompare(String(b.trimestre)),
    );
  }, [datos]);

  if (datos.fondos.length === 0) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={Landmark}
          titulo="Aún no tienes fondos"
          descripcion="Cuando la administración registre un compromiso de capital a tu nombre, tu inversión aparece aquí."
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard etiqueta="Comprometido" valor={formatMoneda(resumen.comprometido)} />
        <KpiCard etiqueta="Aportado" valor={formatMoneda(resumen.aportado)} />
        <KpiCard etiqueta="Por llamar" valor={formatMoneda(resumen.porLlamar)} />
      </KpiRow>
      <KpiRow>
        <KpiCard etiqueta="Distribuido" valor={formatMoneda(resumen.distribuido)} />
        <KpiCard
          etiqueta="Valor actual de tu participación"
          valor={formatMoneda(resumen.valorActual)}
        />
        <KpiCard etiqueta="Múltiplo" valor={formatoMultiplo(resumen.multiplo)} />
      </KpiRow>
      <SectionCard titulo="Tus fondos" sinPadding>
        <DataTable
          columnas={COLUMNAS}
          datos={filas}
          idDeFila={(f) => f.fondoId}
          ocultarEnMovil={OCULTAR_EN_MOVIL}
        />
      </SectionCard>
      <SectionCard titulo="Valor de tu participación por trimestre">
        <GraficaLineas
          datos={grafica}
          claveX="trimestre"
          series={datos.fondos.map((fondo, i) => ({
            clave: fondo.id,
            etiqueta: fondo.nombre,
            tono: TONOS[i % TONOS.length],
          }))}
          formatoValor={formatMonedaCompacta}
          etiqueta="Valor de tu participación en cada fondo, por trimestre"
        />
      </SectionCard>
    </div>
  );
}

export function PantallaMiInversion() {
  const portal = usePortalInversionista();
  return (
    <MarcoDelPortalInversionista
      portal={portal}
      titulo="Mi inversión"
      descripcion="Tus fondos, lo que has aportado y lo que vale tu participación."
    >
      {(datos) => <Contenido datos={datos} />}
    </MarcoDelPortalInversionista>
  );
}
