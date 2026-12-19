"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { MessageCircleQuestion } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaBarras,
  GraficaLineas,
  KpiCard,
  KpiRow,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useConsulta } from "@/nucleo/datos/hooks";
import { diasEntre, hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMesAnio,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import {
  cargarContextoDeInteligencia,
  type ContextoDeInteligencia,
} from "../datos/inteligencia";
import {
  DIAS_SIN_SEGUIMIENTO,
  ETIQUETA_TEMA_DE_ENCUESTA,
  ETIQUETA_TIPO_DE_RESPUESTA,
  MESES_DE_ENCUESTA,
  TONO_TIPO_DE_RESPUESTA,
  admiteSeguimiento,
  detractoresSinSeguimiento,
  fraccionDeTipo,
  insights,
  nps,
  npsPorMes,
  npsPorTema,
  tipoDeRespuesta,
  type EncuestaDeSatisfaccion,
} from "../dominio/encuestas";
import { intencionesVisibles } from "../dominio/motor";
import {
  ETIQUETA_SEVERIDAD_DEL_COPILOTO,
  TONO_SEVERIDAD_DEL_COPILOTO,
} from "../dominio/severidad";
import { DialogoSeguimiento } from "./dialogo-seguimiento";
import { INTENCIONES_DE_INTELIGENCIA } from "./intenciones";

const PERMISO_DAR_SEGUIMIENTO = "copiloto.inteligencia.dar-seguimiento";

const SERIE_NPS = [{ clave: "nps", etiqueta: "NPS", tono: "serie1" }] as const;

function Indicadores({ encuestas, hoy }: ContextoDeInteligencia) {
  const valor = nps(encuestas);
  const porcentaje = (tipo: "PROMOTOR" | "DETRACTOR") =>
    encuestas.length === 0 ? "—" : formatPorcentaje(fraccionDeTipo(encuestas, tipo), 0);
  const desatendidos = detractoresSinSeguimiento(encuestas, hoy).length;
  return (
    <KpiRow>
      <KpiCard
        etiqueta="NPS del periodo"
        valor={valor === null ? "—" : formatNumero(valor)}
        subtexto="De -100 a 100"
      />
      <KpiCard
        etiqueta="Respuestas"
        valor={formatNumero(encuestas.length)}
        subtexto={`En ${formatCantidad(MESES_DE_ENCUESTA, "mes", "meses")}, con el actual`}
      />
      <KpiCard
        etiqueta="Promotores y detractores"
        valor={`${porcentaje("PROMOTOR")} / ${porcentaje("DETRACTOR")}`}
        subtexto="Califican de 9 a 10 / de 0 a 6"
      />
      <KpiCard
        etiqueta="Detractores sin seguimiento"
        valor={formatNumero(desatendidos)}
        subtexto={`Con más de ${formatCantidad(DIAS_SIN_SEGUIMIENTO, "día", "días")} de espera`}
        tono={desatendidos > 0 ? "alerta" : "neutro"}
      />
    </KpiRow>
  );
}

function Graficas({ encuestas, hoy }: ContextoDeInteligencia) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
      <SectionCard titulo="NPS por mes">
        <GraficaLineas
          // Un mes sin respuestas va sin la clave: la línea se corta, no baja a cero.
          datos={npsPorMes(encuestas, hoy).map(({ mes, nps: valor }) => ({
            mes: formatMesAnio(mes),
            ...(valor === null ? {} : { nps: valor }),
          }))}
          claveX="mes"
          series={SERIE_NPS}
          formatoValor={formatNumero}
          etiqueta="NPS de cada mes del periodo"
        />
      </SectionCard>
      <SectionCard titulo="NPS por tema">
        <GraficaBarras
          datos={npsPorTema(encuestas).map(({ tema, nps: valor }) => ({
            tema: ETIQUETA_TEMA_DE_ENCUESTA[tema],
            nps: valor,
          }))}
          claveX="tema"
          series={SERIE_NPS}
          formatoValor={formatNumero}
          etiqueta="NPS de cada tema en el periodo"
          horizontal
        />
      </SectionCard>
    </div>
  );
}

function Insights({ encuestas, hoy, nombreDeSucursal }: ContextoDeInteligencia) {
  return (
    <SectionCard titulo="Qué atender primero">
      <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
        {insights(encuestas, hoy, nombreDeSucursal).map((insight) => (
          <li
            key={insight.clave}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-borde p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 text-sm font-semibold break-words text-texto">
                {insight.titulo}
              </h3>
              <StatusChip
                tono={TONO_SEVERIDAD_DEL_COPILOTO[insight.severidad]}
                etiqueta={ETIQUETA_SEVERIDAD_DEL_COPILOTO[insight.severidad]}
              />
            </div>
            <p className="text-sm text-texto-secundario">{insight.detalle}</p>
            <p className="text-sm text-texto">{insight.accion}</p>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function EstadoDeSeguimiento({
  encuesta,
  hoy,
}: {
  encuesta: EncuestaDeSatisfaccion;
  hoy: string;
}) {
  if (encuesta.seguimiento) {
    return (
      <span className="flex flex-col items-start gap-1">
        <StatusChip tono="verde" etiqueta="Atendido" />
        <span className="text-xs text-texto-secundario">{encuesta.seguimiento.nota}</span>
      </span>
    );
  }
  return admiteSeguimiento(encuesta) ? (
    <StatusChip
      tono="ambar"
      etiqueta={`Pendiente · ${formatCantidad(diasEntre(encuesta.fecha, hoy), "día", "días")}`}
    />
  ) : (
    <span className="text-texto-terciario">No requiere</span>
  );
}

function textoDeSeguimiento(encuesta: EncuestaDeSatisfaccion): string {
  if (encuesta.seguimiento) return `Atendido: ${encuesta.seguimiento.nota}`;
  return admiteSeguimiento(encuesta) ? "Pendiente" : "No requiere";
}

function TablaDeEncuestas({
  contexto,
  onDarSeguimiento,
}: {
  contexto: ContextoDeInteligencia;
  onDarSeguimiento: (encuesta: EncuestaDeSatisfaccion) => void;
}) {
  const { encuestas, hoy, nombreDeCliente } = contexto;
  const recientes = [...encuestas].sort((a, b) => b.fecha.localeCompare(a.fecha));

  const columnas: ColumnDef<EncuestaDeSatisfaccion>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (e) => e.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (e) => nombreDeCliente(e.clienteId),
      meta: { textoLargo: true },
    },
    {
      id: "tema",
      header: "Tema",
      accessorFn: (e) => ETIQUETA_TEMA_DE_ENCUESTA[e.tema],
    },
    {
      id: "calificacion",
      header: "Calificación",
      accessorFn: (e) => e.calificacion,
      cell: ({ row }) => {
        const tipo = tipoDeRespuesta(row.original.calificacion);
        return (
          <StatusChip
            tono={TONO_TIPO_DE_RESPUESTA[tipo]}
            etiqueta={`${formatNumero(row.original.calificacion)} · ${ETIQUETA_TIPO_DE_RESPUESTA[tipo]}`}
          />
        );
      },
    },
    {
      id: "comentario",
      header: "Comentario",
      accessorFn: (e) => e.comentario ?? "",
      meta: { textoLargo: true },
    },
    {
      id: "seguimiento",
      header: "Seguimiento",
      accessorFn: textoDeSeguimiento,
      cell: ({ row }) => <EstadoDeSeguimiento encuesta={row.original} hoy={hoy} />,
      meta: { textoLargo: true },
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) =>
        admiteSeguimiento(row.original) ? (
          <SoloConPermiso permiso={PERMISO_DAR_SEGUIMIENTO}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onDarSeguimiento(row.original)}
            >
              Dar seguimiento
            </Button>
          </SoloConPermiso>
        ) : null,
    },
  ];

  return (
    <SectionCard titulo="Encuestas del periodo" sinPadding>
      <DataTable
        columnas={columnas}
        datos={recientes}
        tamanoPagina={10}
        busqueda={{ marcador: "Buscar cliente, tema o comentario" }}
        exportar={{ nombreArchivo: `encuestas-${hoy}` }}
        idDeFila={(e) => e.id}
        ocultarEnMovil={["comentario", "seguimiento"]}
      />
    </SectionCard>
  );
}

function Esqueleto() {
  return (
    <>
      <KpiRow>
        <KpiCard etiqueta="NPS del periodo" valor="" cargando />
        <KpiCard etiqueta="Respuestas" valor="" cargando />
        <KpiCard etiqueta="Promotores y detractores" valor="" cargando />
        <KpiCard etiqueta="Detractores sin seguimiento" valor="" cargando />
      </KpiRow>
      <Skeleton className="h-72 w-full" />
    </>
  );
}

/**
 * Centro de inteligencia (sin captura): el NPS de clientes y socios, cómo se
 * mueve, qué atender primero y una conversación sobre ello. Todo sale de una
 * sola carga, que se repite al guardar un seguimiento. Diseño propio, por
 * validar con Allan.
 */
export function PantallaCentroDeInteligencia() {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const { datos, cargando, error } = useConsulta(
    ["copiloto", "inteligencia", hoyReal(), sucursalActivaId, solucionesActivas],
    cargarContextoDeInteligencia,
  );
  const [porAtender, setPorAtender] = useState<EncuestaDeSatisfaccion | undefined>(
    undefined,
  );

  return (
    <MarcoDelCopiloto
      titulo="Centro de inteligencia"
      descripcion="Satisfacción, tendencias e insights de clientes y socios"
    >
      {error ? null : datos === undefined ? (
        <Esqueleto />
      ) : (
        <>
          <Indicadores {...datos} />
          {datos.encuestas.length === 0 ? (
            <SectionCard>
              <EmptyState
                icono={MessageCircleQuestion}
                titulo="No hay respuestas en el periodo"
                descripcion="Cuando tus clientes y socios contesten encuestas, aquí verás su satisfacción y qué atender primero."
              />
            </SectionCard>
          ) : (
            <>
              <Graficas {...datos} />
              <Insights {...datos} />
              <TablaDeEncuestas contexto={datos} onDarSeguimiento={setPorAtender} />
            </>
          )}
        </>
      )}
      <Conversacion
        key={sucursalActivaId}
        intenciones={intencionesVisibles(
          INTENCIONES_DE_INTELIGENCIA,
          "COMERCIAL",
          (permiso) => puede(rol, permiso),
        )}
        contexto={datos}
        cargando={cargando}
        error={error}
        saludo="Pregunta por la satisfacción de tus clientes y socios. Te digo qué cambió y qué atender primero."
      />
      <DialogoSeguimiento
        encuesta={porAtender}
        cliente={porAtender ? (datos?.nombreDeCliente(porAtender.clienteId) ?? "") : ""}
        onCerrar={() => setPorAtender(undefined)}
      />
    </MarcoDelCopiloto>
  );
}
