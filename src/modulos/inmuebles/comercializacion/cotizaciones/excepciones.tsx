"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ShieldCheck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { repoClientes } from "@/modulos/catalogos";
import { repoContratos, repoLocales } from "@/modulos/inmuebles";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useLista } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { repoCotizaciones } from "../datos/repositorios";
import {
  ETIQUETA_SITUACION_EXCEPCION,
  TONO_SITUACION_EXCEPCION,
  situacionExcepcion,
} from "../dominio/cotizacion";
import { ErrorDeDatos, useAlcanceCotizaciones } from "../piezas";
import { filasExcepciones, type FilaExcepcion } from "./agregados";

const columnas: ColumnDef<FilaExcepcion>[] = [
  {
    id: "origen",
    header: "Origen",
    accessorFn: (f) => f.folio,
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="font-mono font-medium">{row.original.folio}</span>
        <span className="text-xs text-texto-secundario">
          {row.original.autorizacion.folio}
        </span>
      </span>
    ),
  },
  { id: "local", header: "Local", accessorFn: (f) => f.local.codigo },
  {
    id: "arrendatario",
    header: "Cliente",
    accessorFn: (f) => f.arrendatario ?? "Cliente no encontrado",
    meta: { textoLargo: true },
  },
  {
    id: "solicito",
    header: "Solicitó",
    accessorFn: (f) => f.solicitante ?? f.autorizacion.solicitadaPor,
  },
  {
    id: "renta",
    header: "Renta autorizada",
    accessorFn: (f) => f.renta,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Renta autorizada (MXN)" },
  },
  {
    id: "minimo",
    header: "Mínimo",
    accessorFn: (f) => f.minimo,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Mínimo (MXN)" },
  },
  {
    id: "mensual",
    header: "Bajo el mínimo al mes",
    accessorFn: (f) => f.impacto.mensual,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Impacto mensual (MXN)" },
  },
  {
    id: "plazo",
    header: "Impacto en el plazo",
    accessorFn: (f) => f.impacto.plazo,
    cell: ({ row }) => (
      <span className="flex flex-col items-end">
        <MoneyAmount valor={row.original.impacto.plazo} />
        <span className="text-xs text-texto-secundario">
          {formatNumero(row.original.plazoMeses)} meses
        </span>
      </span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Impacto en el plazo (MXN)" },
  },
  { id: "autorizo", header: "Autorizó", accessorFn: (f) => f.autorizo ?? "—" },
  { id: "aplico", header: "Aplicó", accessorFn: (f) => f.aplico ?? "—" },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_SITUACION_EXCEPCION[situacionExcepcion(f.autorizacion)],
    cell: ({ row }) => {
      const situacion = situacionExcepcion(row.original.autorizacion);
      return (
        <StatusChip
          tono={TONO_SITUACION_EXCEPCION[situacion]}
          etiqueta={ETIQUETA_SITUACION_EXCEPCION[situacion]}
        />
      );
    },
  },
];

/**
 * Trazabilidad de descuentos (decisión 9): cada excepción con quién la pidió,
 * para qué cliente y local, cuánto bajo el mínimo, quién la autorizó y la
 * aplicó, y su impacto mensual y por el plazo. Se exporta a CSV.
 */
export function VistaExcepciones() {
  const router = useRouter();
  const { usuarioId, veTodas } = useAlcanceCotizaciones();
  const autorizaciones = useLista(repoAutorizaciones);
  const cotizaciones = useLista(repoCotizaciones);
  const contratos = useLista(repoContratos);
  const locales = useLista(repoLocales);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const listas = [autorizaciones, cotizaciones, contratos, locales, clientes, usuarios];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const filas = useMemo(
    () =>
      filasExcepciones({
        autorizaciones: autorizaciones.datos,
        cotizaciones: cotizaciones.datos,
        contratos: contratos.datos,
        locales: locales.datos,
        clientes: clientes.datos,
        usuarios: usuarios.datos,
        usuarioId,
        veTodas,
      }),
    [
      autorizaciones.datos,
      cotizaciones.datos,
      contratos.datos,
      locales.datos,
      clientes.datos,
      usuarios.datos,
      usuarioId,
      veTodas,
    ],
  );
  const aplicadas = filas.filter((f) => f.autorizacion.estado === "AUTORIZADA");

  if (error) return <ErrorDeDatos error={error} />;

  return (
    <SoloConPermiso permiso="inmuebles.excepciones.ver">
      <div className="flex flex-col gap-4">
        <KpiRow>
          <KpiCard
            etiqueta="Excepciones aplicadas"
            valor={formatNumero(aplicadas.length)}
            subtexto={`de ${formatNumero(filas.length)} solicitadas`}
            cargando={cargando}
          />
          <KpiCard
            etiqueta="Bajo el mínimo al mes"
            valor={
              <MoneyAmount valor={aplicadas.reduce((s, f) => s + f.impacto.mensual, 0)} />
            }
            subtexto="de las aplicadas"
            cargando={cargando}
          />
          <KpiCard
            etiqueta="Impacto en sus plazos"
            valor={
              <MoneyAmount valor={aplicadas.reduce((s, f) => s + f.impacto.plazo, 0)} />
            }
            tono="alerta"
            subtexto="lo que se deja de cobrar contra el mínimo"
            cargando={cargando}
          />
        </KpiRow>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cargando}
          idDeFila={(f) => f.autorizacion.id}
          busqueda={{ marcador: "Buscar folio, local o cliente" }}
          exportar={{ nombreArchivo: "excepciones-de-precio" }}
          onFilaClick={(f) => router.push(f.ruta)}
          ocultarEnMovil={["minimo", "autorizo", "aplico", "solicito"]}
          vacio={
            <EmptyState
              icono={ShieldCheck}
              titulo="Sin excepciones de precio"
              descripcion="Las solicitudes para rentar bajo el mínimo aparecen aquí."
            />
          }
        />
      </div>
    </SoloConPermiso>
  );
}
