"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { FileText } from "lucide-react";

import {
  DataTable,
  EmptyState,
  ListaDesplegable,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";

import { MarcoDelPortalInversionista } from "../comun/piezas";
import { usePortalInversionista } from "../comun/use-portal-inversionista";
import { estadoDeCuentaTrimestral } from "../dominio/posicion";
import type { DatosDelPortalInversionista, ReporteDeFondo } from "../dominio/tipos";
import { HojaDelEstadoDeCuenta } from "./estado-de-cuenta";

function Contenido({ datos }: { datos: DatosDelPortalInversionista }) {
  const [fondoElegido, setFondoElegido] = useState("");
  const [trimestreElegido, setTrimestreElegido] = useState("");
  const nombreDelFondo = useMemo(
    () => new Map(datos.fondos.map((f) => [f.id, f.nombre])),
    [datos.fondos],
  );
  const fondoId = nombreDelFondo.has(fondoElegido) ? fondoElegido : datos.fondos[0]?.id;
  const trimestres = useMemo(
    () =>
      datos.reportes
        .filter((r) => r.fondoId === fondoId)
        .map((r) => r.trimestre)
        .sort()
        .reverse(),
    [datos.reportes, fondoId],
  );
  const trimestre = trimestres.includes(trimestreElegido)
    ? trimestreElegido
    : trimestres[0];
  const filas = useMemo(
    () =>
      [...datos.reportes].sort(
        (a, b) =>
          b.trimestre.localeCompare(a.trimestre) || a.fondoId.localeCompare(b.fondoId),
      ),
    [datos.reportes],
  );
  const columnas = useMemo<ColumnDef<ReporteDeFondo>[]>(
    () => [
      { id: "trimestre", header: "Trimestre", accessorFn: (r) => r.trimestre },
      {
        id: "fondo",
        header: "Fondo",
        accessorFn: (r) => nombreDelFondo.get(r.fondoId) ?? r.fondoId,
      },
      {
        id: "valor-neto",
        header: "Valor neto del fondo",
        accessorFn: (r) => r.valorNeto,
        cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
        meta: { alinear: "derecha" },
      },
      { id: "comentario", header: "Comentario", accessorFn: (r) => r.comentario },
    ],
    [nombreDelFondo],
  );

  if (datos.reportes.length === 0 || fondoId === undefined || trimestre === undefined) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FileText}
          titulo="Aún no hay reportes"
          descripcion="Los reportes y estados de cuenta aparecen al cierre de cada trimestre."
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div data-no-imprimir>
        <SectionCard titulo="Reportes trimestrales" sinPadding>
          <DataTable columnas={columnas} datos={filas} idDeFila={(r) => r.id} />
        </SectionCard>
      </div>
      <div data-no-imprimir className="grid gap-4 sm:grid-cols-2">
        <ListaDesplegable
          id="estado-de-cuenta-fondo"
          etiqueta="Fondo"
          opciones={datos.fondos.map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
          valor={fondoId}
          onChange={(valor) => {
            setFondoElegido(valor);
            setTrimestreElegido("");
          }}
        />
        <ListaDesplegable
          id="estado-de-cuenta-trimestre"
          etiqueta="Trimestre"
          opciones={trimestres.map((t) => ({ valor: t, etiqueta: t }))}
          valor={trimestre}
          onChange={setTrimestreElegido}
        />
      </div>
      <HojaDelEstadoDeCuenta
        inversionista={datos.inversionista.nombre}
        fondo={nombreDelFondo.get(fondoId) ?? fondoId}
        trimestre={trimestre}
        estado={estadoDeCuentaTrimestral(fondoId, trimestre, datos)}
      />
    </div>
  );
}

export function PantallaReportes() {
  const portal = usePortalInversionista();
  return (
    <MarcoDelPortalInversionista
      portal={portal}
      titulo="Reportes y estados de cuenta"
      descripcion="Los reportes de tus fondos y tu estado de cuenta de cada trimestre."
    >
      {(datos) => <Contenido datos={datos} />}
    </MarcoDelPortalInversionista>
  );
}
