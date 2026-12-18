"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { PlugZap, ShieldCheck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { useEsAccesible } from "@/components/layout/use-es-accesible";
import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatMoneda, formatNumero } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import { cargarContextoFiscal, type RevisionDelBuzon } from "../datos/fiscal";
import {
  REGLAS_DE_ANOMALIA,
  etiquetaDeIva,
  recibidasSinRegistrar,
  type AnomaliaDeCfdi,
} from "../dominio/fiscal";
import { intencionesVisibles } from "../dominio/motor";
import { PANTALLAS } from "../dominio/respuestas";
import {
  ETIQUETA_SEVERIDAD_DEL_COPILOTO,
  TONO_SEVERIDAD_DEL_COPILOTO,
  type Severidad,
} from "../dominio/severidad";
import { INTENCIONES_FISCALES } from "./intenciones";

interface FilaDeTabla extends AnomaliaDeCfdi {
  emisor: string;
}

function textoPorSeveridad(anomalias: readonly AnomaliaDeCfdi[]): string {
  const cuantas = (severidad: Severidad) =>
    anomalias.filter((anomalia) => anomalia.severidad === severidad).length;
  return [
    formatCantidad(cuantas("ALTA"), "alta", "altas"),
    formatCantidad(cuantas("MEDIA"), "media", "medias"),
    formatCantidad(cuantas("BAJA"), "baja", "bajas"),
  ].join(" · ");
}

/** Los indicadores del mes; sin `buzon`, sus esqueletos de carga. */
function Indicadores({ buzon }: { buzon: RevisionDelBuzon | undefined }) {
  if (!buzon) {
    return (
      <KpiRow>
        <KpiCard etiqueta="CFDI del mes" valor="" cargando />
        <KpiCard etiqueta="Anomalías" valor="" cargando />
        <KpiCard etiqueta="IVA estimado" valor="" cargando />
        <KpiCard etiqueta="Recibidos sin registrar" valor="" cargando />
      </KpiRow>
    );
  }
  const { cfdi, anomalias, resumen } = buzon;
  const enDolares =
    resumen.enDolares > 0
      ? ` · ${formatNumero(resumen.enDolares)} en dólares, aparte`
      : "";
  return (
    <KpiRow>
      <KpiCard
        etiqueta="CFDI del mes"
        valor={formatNumero(resumen.cfdi)}
        subtexto={`Emitido ${formatMoneda(resumen.emitido)} · recibido ${formatMoneda(resumen.recibido)}${enDolares}`}
      />
      <KpiCard
        etiqueta="Anomalías"
        valor={formatNumero(anomalias.length)}
        subtexto={textoPorSeveridad(anomalias)}
        tono={anomalias.some((a) => a.severidad === "ALTA") ? "peligro" : "neutro"}
      />
      <KpiCard
        etiqueta={etiquetaDeIva(resumen.ivaPorPagar)}
        valor={formatMoneda(Math.abs(resumen.ivaPorPagar))}
        subtexto="Estimado de demostración, no es una declaración"
      />
      <KpiCard
        etiqueta="Recibidos sin registrar"
        valor={formatNumero(recibidasSinRegistrar(cfdi).length)}
        subtexto="Facturas nuevas del Buzón SAT"
      />
    </KpiRow>
  );
}

function TablaDeAnomalias({ buzon }: { buzon: RevisionDelBuzon | undefined }) {
  const esAccesible = useEsAccesible();
  const abreElBuzon = esAccesible(PANTALLAS.buzonSat.ruta);
  const emisores = new Map(buzon?.cfdi.map((f) => [f.id, f.nombreEmisor]));
  const filas: FilaDeTabla[] = (buzon?.anomalias ?? []).map((anomalia) => ({
    ...anomalia,
    emisor: emisores.get(anomalia.facturaId) ?? "",
  }));

  const columnas: ColumnDef<FilaDeTabla>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (f) => f.folio,
      cell: ({ row }) =>
        abreElBuzon ? (
          <Link
            href={PANTALLAS.buzonSat.ruta}
            className="font-medium text-marca hover:underline"
          >
            {row.original.folio}
          </Link>
        ) : (
          <span className="font-medium">{row.original.folio}</span>
        ),
    },
    {
      id: "emisor",
      header: "Emisor",
      accessorFn: (f) => f.emisor,
      meta: { textoLargo: true },
    },
    {
      id: "regla",
      header: "Regla",
      accessorFn: (f) => REGLAS_DE_ANOMALIA[f.regla].etiqueta,
    },
    {
      id: "severidad",
      header: "Severidad",
      accessorFn: (f) => ETIQUETA_SEVERIDAD_DEL_COPILOTO[f.severidad],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_SEVERIDAD_DEL_COPILOTO[row.original.severidad]}
          etiqueta={ETIQUETA_SEVERIDAD_DEL_COPILOTO[row.original.severidad]}
        />
      ),
    },
    {
      id: "detalle",
      header: "Detalle",
      accessorFn: (f) => f.detalle,
      meta: { textoLargo: true },
    },
  ];

  return (
    <SectionCard titulo="Anomalías en tus CFDI" sinPadding>
      <DataTable
        columnas={columnas}
        datos={filas}
        cargando={buzon === undefined}
        tamanoPagina={10}
        busqueda={{ marcador: "Buscar folio, emisor o regla" }}
        exportar={{ nombreArchivo: `anomalias-cfdi-${hoyReal()}` }}
        idDeFila={(f) => `${f.facturaId}|${f.regla}`}
        ocultarEnMovil={["detalle"]}
        vacio={
          <EmptyState
            icono={ShieldCheck}
            titulo="Sin anomalías"
            descripcion="Revisé tus CFDI y todos cumplen las reglas."
          />
        }
      />
    </SectionCard>
  );
}

/**
 * Gestión fiscal (captura p32-2, solo una portada): las anomalías de los CFDI
 * del Buzón SAT, el IVA estimado del mes y una conversación sobre ellos. Diseño
 * propio, por validar con Allan.
 */
export function PantallaGestionFiscal() {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const contexto = useConsulta(
    ["copiloto", "fiscal", hoyReal(), sucursalActivaId, solucionesActivas],
    cargarContextoFiscal,
  );
  const { datos, cargando, error } = contexto;
  const sinBuzon = datos !== undefined && datos.buzon === undefined;

  return (
    <MarcoDelCopiloto
      titulo="Gestión fiscal"
      descripcion="Anomalías de tus CFDI e IVA estimado del mes"
    >
      {error ? null : sinBuzon ? (
        <SectionCard>
          <EmptyState
            icono={PlugZap}
            titulo={`Falta prender «${solucionDe("buzon-sat").nombre}»`}
            descripcion="De ahí salen los CFDI que reviso. Al prenderla en el catálogo de soluciones verás sus anomalías y el IVA estimado."
          />
        </SectionCard>
      ) : (
        <>
          <Indicadores buzon={datos?.buzon} />
          <TablaDeAnomalias buzon={datos?.buzon} />
        </>
      )}
      <Conversacion
        intenciones={intencionesVisibles(INTENCIONES_FISCALES, "FISCAL", (permiso) =>
          puede(rol, permiso),
        )}
        contexto={datos}
        cargando={cargando}
        error={error}
        saludo="Pregunta por tus CFDI, tu IVA o tus proveedores. Reviso el Buzón SAT y te digo qué encontré."
      />
    </MarcoDelCopiloto>
  );
}
