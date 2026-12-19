"use client";

import Link from "next/link";

import { BotonImprimir, HojaDocumento, SoloConPermiso } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { ETIQUETA_FORMA_DE_COBRO, repoCuentasPorCobrar } from "@/modulos/finanzas";
import { repoFacturasVenta } from "@/modulos/ventas";
import { useElemento } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";

import { lineasDeTicketDeVenta } from "../dominio/ticket";
import type { ResultadoDeVenta } from "../datos/servicios-venta";

/**
 * El ticket de la venta en una hoja imprimible (decisión 17 del sub-plan 14):
 * el texto de 32 columnas de la impresora térmica. Si el cobro no entró, lo
 * dice con el enlace a Cobranza multiforma.
 */
export function TicketDeVenta({
  resultado,
  onNuevaVenta,
}: {
  resultado: ResultadoDeVenta;
  onNuevaVenta: () => void;
}) {
  const { venta, ticket, motivoSinCobro } = resultado;
  const { marca } = useConfiguracion();
  const factura = useElemento(repoFacturasVenta, venta.facturaId);
  const cuenta = useElemento(repoCuentasPorCobrar, venta.cuentaId);
  const cliente = useElemento(repoClientes, venta.clienteId);
  const cajero = useElemento(repoUsuarios, venta.cajeroId);
  const sucursal = useElemento(repoSucursales, venta.sucursalId);
  const vence = cuenta.dato?.fechaVencimiento ?? venta.fecha;

  return (
    <section className="flex flex-col gap-3">
      {motivoSinCobro ? (
        <div
          role="alert"
          data-no-imprimir
          className="rounded-lg border border-atencion bg-atencion-sutil p-3 text-sm"
        >
          <p className="font-medium">
            La venta quedó facturada y por cobrar: {motivoSinCobro}
          </p>
          <SoloConPermiso
            permiso="finanzas.cobranza.ver"
            alterno={<p>Pide a Finanzas que la cobre en Cobranza multiforma.</p>}
          >
            <Link href="/finanzas/cobranza" className="font-medium text-marca underline">
              Cobrarla en Cobranza multiforma
            </Link>
          </SoloConPermiso>
        </div>
      ) : null}
      {factura.dato && cuenta.dato && cliente.dato && cajero.dato && sucursal.dato ? (
        <HojaDocumento
          titulo={`Venta ${venta.folio}`}
          subtitulo={cliente.dato.nombre}
          meta={[
            { etiqueta: "Fecha", valor: formatFecha(venta.fecha) },
            {
              etiqueta: "Pago",
              valor: ticket
                ? ETIQUETA_FORMA_DE_COBRO[ticket.forma]
                : `Por cobrar, vence ${formatFecha(vence)}`,
            },
          ]}
          pie={
            <div className="flex flex-wrap justify-end gap-2" data-no-imprimir>
              <Button variant="outline" onClick={onNuevaVenta}>
                Nueva venta
              </Button>
              <BotonImprimir etiqueta="Imprimir ticket" />
            </div>
          }
        >
          <pre className="mx-auto w-fit rounded-md bg-superficie-hundida px-4 py-3 font-mono text-xs leading-5">
            {lineasDeTicketDeVenta(
              venta,
              factura.dato.partidas,
              ticket ? { cobro: ticket } : { vence },
              {
                empresa: marca.nombre,
                sucursal: sucursal.dato.nombre,
                cliente: cliente.dato.nombre,
                cajero: cajero.dato.nombre,
                tasaIva: factura.dato.tasaIva,
              },
            ).join("\n")}
          </pre>
        </HojaDocumento>
      ) : null}
    </section>
  );
}
