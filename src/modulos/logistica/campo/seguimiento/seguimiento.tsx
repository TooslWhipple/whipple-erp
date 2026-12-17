"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { MessageCircle, Send, Truck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  PageHeader,
  PanelDetalle,
  SectionCard,
  StatusChip,
  Timeline,
  VistaTelefono,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { rutaDeEstadoDeCuenta } from "@/modulos/finanzas";
import { repoFacturasVenta, repoPedidos } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFechaLarga,
  formatMomento,
  formatNumero,
} from "@/nucleo/formato";
import { repoMensajes, type MensajeEnviado } from "@/nucleo/mensajeria";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoRutas, repoUnidadesDeReparto } from "../../datos/repositorios";
import { paradaResuelta } from "../../dominio/monitor";
import { avisarAlCliente, avisarRuta } from "../datos/servicios-avisos";
import {
  ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE,
  ETIQUETA_MOMENTO_DE_AVISO,
  MOMENTOS_DE_AVISO,
  TONO_ESTADO_DE_AVISO_AL_CLIENTE,
  mensajesDeAviso,
  type MomentoDeAviso,
} from "../dominio/avisos";
import {
  filasDeSeguimiento,
  lineaDeTiempo,
  resumenDeSeguimiento,
  type FilaDeSeguimiento,
} from "./agregados";

function ChipDeAviso({
  momento,
  fila,
}: {
  momento: MomentoDeAviso;
  fila: FilaDeSeguimiento;
}) {
  const estado = fila.avisos[momento];
  return (
    <StatusChip
      tono={TONO_ESTADO_DE_AVISO_AL_CLIENTE[estado]}
      etiqueta={ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE[estado]}
    />
  );
}

const COLUMNAS: ColumnDef<FilaDeSeguimiento>[] = [
  {
    id: "cliente",
    header: "Cliente",
    accessorFn: (f) => f.cliente,
    cell: ({ row }) => (
      <span className="block min-w-0">
        <span className="block truncate text-texto">{row.original.cliente}</span>
        <span className="text-xs text-texto-secundario">
          {row.original.pedido ?? "—"}
        </span>
      </span>
    ),
  },
  {
    id: "unidad",
    header: "Unidad",
    accessorFn: (f) => f.unidad,
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => f.etiqueta,
    cell: ({ row }) => (
      <StatusChip tono={row.original.tono} etiqueta={row.original.etiqueta} />
    ),
  },
  {
    id: "hora",
    header: "Hora estimada",
    accessorFn: (f) => f.hora ?? "",
    cell: ({ row }) => <span className="tabular-nums">{row.original.hora ?? "—"}</span>,
  },
  ...MOMENTOS_DE_AVISO.map((momento): ColumnDef<FilaDeSeguimiento> => ({
    id: `aviso-${momento}`,
    header: ETIQUETA_MOMENTO_DE_AVISO[momento],
    accessorFn: (f) => f.avisos[momento],
    cell: ({ row }) => <ChipDeAviso momento={momento} fila={row.original} />,
  })),
];

/**
 * Seguimiento al cliente (decisión 8 del sub-plan 11b, captura p23-2): las
 * paradas de reparto de hoy con sus tres avisos y, al elegir una, el WhatsApp
 * del cliente y lo que él ve de su entrega. WhatsApp simulado.
 */
export function PantallaSeguimiento({
  rutaInicial,
  paradaInicial,
}: {
  rutaInicial?: string;
  paradaInicial?: string;
}) {
  const clienteConsultas = useQueryClient();
  const rutas = useLista(repoRutas);
  const unidades = useLista(repoUnidadesDeReparto);
  const clientes = useLista(repoClientes);
  const pedidos = useLista(repoPedidos);
  const facturas = useLista(repoFacturasVenta);
  const mensajes = useLista(repoMensajes);
  const [elegida, setElegida] = useState<string | null>(
    rutaInicial && paradaInicial ? `${rutaInicial}:${paradaInicial}` : null,
  );

  const fechaHoy = hoy();
  const nombres = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const rutasDeHoy = useMemo(
    () =>
      rutas.datos.filter(
        (r) =>
          r.fecha === fechaHoy || (rutaInicial !== undefined && r.id === rutaInicial),
      ),
    [rutas.datos, fechaHoy, rutaInicial],
  );
  const filas = filasDeSeguimiento({
    rutas: rutasDeHoy,
    unidades: unidades.datos,
    nombreDeCliente: (id) => nombres.get(id) ?? id,
    pedidos: pedidos.datos,
    mensajes: mensajes.datos,
  });
  const resumen = resumenDeSeguimiento(filas);
  const fila = filas.find((f) => f.clave === elegida);

  const listas = [rutas, unidades, clientes, pedidos, facturas, mensajes];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const facturaDe = (f: FilaDeSeguimiento) => {
    const pedido = pedidos.datos.find((p) => p.id === f.pedidoId);
    return facturas.datos.find((x) => x.id === pedido?.facturaId)?.folio;
  };

  return (
    <>
      <PageHeader
        titulo="Seguimiento al cliente"
        conteo={filas.length}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            {formatFechaLarga(fechaHoy)} · avisos por WhatsApp en tres momentos
            <InsigniaDemostracion />
          </span>
        }
      />
      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Entregas del día"
              valor={formatCantidad(resumen.entregas, "parada", "paradas")}
              subtexto={`${formatCantidad(resumen.entregadas, "entregada", "entregadas")}`}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Avisadas"
              valor={formatCantidad(resumen.avisadas, "parada", "paradas")}
              subtexto="con al menos un aviso enviado"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Con aviso fallido"
              valor={formatCantidad(resumen.conAvisoFallido, "parada", "paradas")}
              subtexto="revisa el teléfono del cliente"
              tono={resumen.conAvisoFallido > 0 ? "peligro" : undefined}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <DataTable
              columnas={COLUMNAS}
              datos={filas}
              cargando={cargando}
              busqueda={{ marcador: "Buscar cliente, unidad o pedido" }}
              idDeFila={(f) => f.clave}
              filaActivaId={elegida ?? undefined}
              onFilaClick={(f) => setElegida(f.clave)}
              ocultarEnMovil={["aviso-SURTIENDO", "aviso-SALIO", "aviso-ENTREGADO"]}
              vacio={
                <EmptyState
                  icono={Truck}
                  titulo="No hay entregas hoy"
                  descripcion="Las paradas de las rutas de reparto de hoy aparecen aquí con sus avisos."
                />
              }
            />
          </SectionCard>
        </div>
      )}
      <PanelDetalle
        abierto={fila !== undefined}
        onCerrar={() => setElegida(null)}
        titulo={fila ? fila.cliente : ""}
        subtitulo={
          fila ? `${fila.pedido ?? "Sin pedido"} · ${fila.folioRuta}` : undefined
        }
        estado={
          fila ? <StatusChip tono={fila.tono} etiqueta={fila.etiqueta} /> : undefined
        }
        secciones={
          fila
            ? [
                {
                  titulo: "WhatsApp del cliente",
                  contenido: <WhatsappDelCliente fila={fila} mensajes={mensajes.datos} />,
                },
                {
                  titulo: "Seguimiento del cliente",
                  contenido: (
                    <SeguimientoDelCliente fila={fila} factura={facturaDe(fila)} />
                  ),
                },
              ]
            : []
        }
      />
    </>
  );
}

/** Qué momento admite un envío manual según cómo va la parada. */
function puedeAvisar(fila: FilaDeSeguimiento, momento: MomentoDeAviso): boolean {
  if (fila.avisos[momento] === "ENVIADO") return false;
  if (momento === "ENTREGADO") return fila.estado === "ENTREGADA";
  if (momento === "SALIO") return fila.salidaReal !== undefined && !paradaResuelta(fila);
  return !paradaResuelta(fila);
}

function WhatsappDelCliente({
  fila,
  mensajes,
}: {
  fila: FilaDeSeguimiento;
  mensajes: readonly MensajeEnviado[];
}) {
  const puedeEnviar = usePermiso("logistica.seguimiento.avisar");
  const avisar = useMutacion({
    ejecutar: (momento: MomentoDeAviso) =>
      avisarAlCliente(fila.rutaId, fila.paradaId, momento),
    exito: (m) =>
      m.estado === "ENVIADO"
        ? "Aviso enviado."
        : `El aviso no salió: ${m.motivoFalla ?? "sin motivo"}`,
  });
  const avisarTodos = useMutacion({
    ejecutar: () => avisarRuta(fila.rutaId, "SURTIENDO"),
    exito: (enviados) =>
      `Aviso de surtido a ${formatCantidad(enviados.length, "parada", "paradas")} de la ruta.`,
  });
  const delCliente = MOMENTOS_DE_AVISO.flatMap((m) =>
    mensajesDeAviso(mensajes, fila.rutaId, fila.paradaId, m).map((mensaje) => ({
      momento: m,
      mensaje,
    })),
  ).sort((a, b) => a.mensaje.enviadoEn.localeCompare(b.mensaje.enviadoEn));

  return (
    <div className="grid gap-3">
      <VistaTelefono titulo={`WhatsApp · ${fila.cliente}`}>
        {delCliente.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-texto-secundario">
            <MessageCircle aria-hidden className="size-4" />
            Todavía no se le ha avisado.
          </p>
        ) : (
          <ol className="grid gap-2">
            {delCliente.map(({ momento, mensaje }) => (
              <li
                key={mensaje.id}
                className="grid gap-1 rounded-lg border border-borde bg-superficie p-2 text-xs"
              >
                <span className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-medium">
                    {ETIQUETA_MOMENTO_DE_AVISO[momento]}
                  </span>
                  <StatusChip
                    tono={TONO_ESTADO_DE_AVISO_AL_CLIENTE[mensaje.estado]}
                    etiqueta={ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE[mensaje.estado]}
                  />
                </span>
                <span className="break-words">{mensaje.cuerpo}</span>
                {mensaje.motivoFalla ? (
                  <span className="text-peligro">{mensaje.motivoFalla}</span>
                ) : null}
                <span className="text-texto-secundario">
                  {formatMomento(mensaje.enviadoEn)}
                  {mensaje.automatico ? " · automático" : ""}
                </span>
              </li>
            ))}
          </ol>
        )}
      </VistaTelefono>
      {puedeEnviar ? (
        <div className="flex flex-wrap gap-2">
          {MOMENTOS_DE_AVISO.filter((m) => puedeAvisar(fila, m)).map((m) => (
            <Button
              key={m}
              size="sm"
              variant="outline"
              disabled={avisar.pendiente}
              onClick={() => void avisar.ejecutar(m)}
            >
              <Send aria-hidden />
              Enviar aviso: {ETIQUETA_MOMENTO_DE_AVISO[m].toLowerCase()}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            disabled={avisarTodos.pendiente}
            onClick={() => void avisarTodos.ejecutar(undefined)}
          >
            Avisar que estamos surtiendo a toda la ruta
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SeguimientoDelCliente({
  fila,
  factura,
}: {
  fila: FilaDeSeguimiento;
  factura: string | undefined;
}) {
  const eventos = lineaDeTiempo(fila, factura);
  return (
    <VistaTelefono titulo="Sigue tu entrega">
      <div className="grid gap-1">
        <p className="font-medium">Pedido {fila.pedido ?? "—"}</p>
        <p className="text-xs text-texto-secundario">
          Unidad {fila.unidad} · parada {formatNumero(fila.orden)}
          {fila.estado === "PENDIENTE" && fila.hora ? ` · llega ~${fila.hora}` : ""}
        </p>
      </div>
      {eventos.length > 0 ? (
        <Timeline eventos={eventos} />
      ) : (
        <p className="text-xs text-texto-secundario">Tu pedido está en preparación.</p>
      )}
      {fila.estado === "ENTREGADA" ? (
        <div className="grid gap-1 text-xs">
          <p>{factura ? `Factura ${factura}` : "La factura llegará por separado."}</p>
          <Link
            href={rutaDeEstadoDeCuenta(fila.clienteId)}
            className="text-marca underline-offset-2 hover:underline"
          >
            Ver estado de cuenta
          </Link>
        </div>
      ) : null}
    </VistaTelefono>
  );
}
