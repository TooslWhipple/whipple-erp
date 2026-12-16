"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Receipt } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMomento, formatMonedaCompacta } from "@/nucleo/formato";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";

import { ETIQUETA_FORMA_DE_COBRO, FORMAS_DE_COBRO } from "../dominio/cobro";
import type { TicketDeCobro } from "../dominio/ticket";
import { repoCuentasBancarias, repoCuentasPorCobrar } from "../datos/repositorios";
import { repoTickets } from "../datos/repositorios-cobranza";
import { reimprimirTicket } from "../datos/servicios-cobranza";
import { cobradoHoyPorForma, ticketsDelDia } from "./agregados";
import { FormularioCobro } from "./formulario-cobro";
import { PanelImpresora } from "./panel-impresora";
import { TicketImprimible } from "./ticket-imprimible";

/**
 * Cobranza multiforma (diseño propio, por validar con Allan): cobro rápido en
 * efectivo, transferencia, tarjeta o cheque con ticket, impresora Bluetooth
 * simulada y los tickets del día para reimprimir.
 */
export function PantallaCobranza() {
  const tickets = useLista(repoTickets);
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const bancos = useLista(repoCuentasBancarias);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const [elegidoId, setElegidoId] = useState<string | undefined>(undefined);

  const consultas = [tickets, cuentas, clientes, bancos, usuarios, sucursales];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const delDia = ticketsDelDia(tickets.datos, fechaHoy);
  const porForma = cobradoHoyPorForma(tickets.datos, fechaHoy);
  const elegido =
    tickets.datos.find((ticket) => ticket.id === elegidoId) ?? delDia[0] ?? undefined;
  const cuentaDelTicket = elegido
    ? cuentas.datos.find((cuenta) => cuenta.id === elegido.cuentaId)
    : undefined;

  const reimprimir = useMutacion({
    ejecutar: (id: string) => reimprimirTicket(id),
    exito: (ticket) => `Ticket ${ticket.folio} listo para reimprimir.`,
  });

  const columnas: ColumnDef<TicketDeCobro>[] = [
    {
      id: "folio",
      header: "Ticket",
      accessorFn: (ticket) => ticket.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "hora",
      header: "Hora",
      accessorFn: (ticket) => ticket.emitidoEn,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatMomento(row.original.emitidoEn)}</span>
      ),
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (ticket) => nombreCliente.get(ticket.clienteId) ?? ticket.clienteId,
    },
    {
      id: "forma",
      header: "Forma",
      accessorFn: (ticket) => ETIQUETA_FORMA_DE_COBRO[ticket.forma],
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (ticket) => ticket.monto,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.monto} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <SoloConPermiso permiso="finanzas.cobranza.cobrar">
            <Button
              variant="outline"
              size="sm"
              disabled={reimprimir.pendiente}
              onClick={(evento) => {
                evento.stopPropagation();
                setElegidoId(row.original.id);
                void reimprimir.ejecutar(row.original.id);
              }}
            >
              Reimprimir
            </Button>
          </SoloConPermiso>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Cobranza multiforma"
        descripcion="Cobro rápido en efectivo, transferencia, tarjeta o cheque con ticket impreso por Bluetooth. Diseño propio, por validar con Allan."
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
            {FORMAS_DE_COBRO.map((forma) => (
              <KpiCard
                key={forma}
                etiqueta={`${ETIQUETA_FORMA_DE_COBRO[forma]} hoy`}
                valor={formatMonedaCompacta(porForma[forma])}
                subtexto="Cobrado en caja"
                cargando={cargando}
              />
            ))}
          </KpiRow>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard titulo="Cobro rápido">
              <SoloConPermiso
                permiso="finanzas.cobranza.cobrar"
                alterno={
                  <p className="text-sm text-texto-secundario">
                    Tu rol solo consulta la cobranza del día.
                  </p>
                }
              >
                <FormularioCobro
                  clientes={clientes.datos}
                  cuentas={cuentas.datos}
                  bancos={bancos.datos}
                  onCobrado={(ticket) => setElegidoId(ticket.id)}
                />
              </SoloConPermiso>
            </SectionCard>
            <div className="flex flex-col gap-4">
              <PanelImpresora folio={elegido?.folio} />
              {elegido ? (
                <TicketImprimible
                  ticket={elegido}
                  datos={{
                    sucursal:
                      sucursales.datos.find((s) => s.id === elegido.sucursalId)?.nombre ??
                      "",
                    cliente: nombreCliente.get(elegido.clienteId) ?? elegido.clienteId,
                    folioCuenta: cuentaDelTicket?.folio ?? elegido.cuentaId,
                    cobrador:
                      usuarios.datos.find((u) => u.id === elegido.cobradoPor)?.nombre ??
                      elegido.cobradoPor,
                    saldoRestante: cuentaDelTicket?.saldo ?? 0,
                  }}
                />
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Tickets del día</h2>
            <DataTable
              columnas={columnas}
              datos={delDia}
              cargando={cargando}
              idDeFila={(ticket) => ticket.id}
              onFilaClick={(ticket) => setElegidoId(ticket.id)}
              filaActivaId={elegido?.id}
              exportar={{ nombreArchivo: "tickets-del-dia" }}
              ocultarEnMovil={["hora", "forma"]}
              vacio={
                <EmptyState
                  icono={Receipt}
                  titulo="Aún no hay cobros hoy"
                  descripcion="Cada cobro rápido genera su ticket y aparece aquí."
                />
              }
            />
          </div>
        </>
      )}
    </>
  );
}
