"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, FileX } from "lucide-react";

import {
  BotonImprimir,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  HojaDocumento,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  repoCuentasPorCobrar,
  repoPagos,
} from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useElemento, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { repoEmpresas, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { PartidasDeDocumento } from "../comun/hoja-partidas";
import { CargandoDocumento, VolverA, useAlcanceVentas } from "../comun/piezas";
import { repoFacturasVenta, repoPedidos } from "../datos/repositorios";
import { cancelarFactura } from "../datos/servicios";
import {
  ETIQUETA_ESTADO_FACTURA,
  TONO_ESTADO_FACTURA,
  cuentasPorFactura,
} from "../dominio/documentos";
import { datosFiscales } from "../dominio/fiscal";
import { visiblesPara } from "../dominio/visibilidad";
import { estadoDeCobro } from "./agregados";

/** Detalle imprimible de una factura, con su cuenta por cobrar y la cancelación. */
export function DetalleFactura({ facturaId }: { facturaId: string }) {
  const clienteConsultas = useQueryClient();
  const consulta = useElemento(repoFacturasVenta, facturaId);
  const cuentas = useLista(repoCuentasPorCobrar);
  const pagos = useLista(repoPagos);
  const pedidos = useLista(repoPedidos);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const empresas = useLista(repoEmpresas);
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeCancelar = usePermiso("ventas.facturas.cancelar");
  const hoy = hoyReal();
  const [confirmando, setConfirmando] = useState(false);

  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarFactura(id),
    exito: (factura) =>
      `Factura ${factura.folio} cancelada. Su cuenta por cobrar se canceló y el pedido volvió a abierto.`,
  });

  const error =
    consulta.error ??
    cuentas.error ??
    pagos.error ??
    pedidos.error ??
    clientes.error ??
    usuarios.error ??
    sucursales.error ??
    empresas.error;
  const cargando =
    consulta.cargando ||
    cuentas.cargando ||
    pagos.cargando ||
    pedidos.cargando ||
    clientes.cargando ||
    usuarios.cargando ||
    sucursales.cargando ||
    empresas.cargando;

  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  if (cargando) {
    return <CargandoDocumento />;
  }
  const factura = consulta.dato
    ? visiblesPara([consulta.dato], usuarioId, verEquipo)[0]
    : undefined;
  if (!factura) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FileX}
          titulo="No encontramos esta factura"
          descripcion="Puede que no exista, que sea de otra sucursal o de otro vendedor. Revisa la sucursal elegida en la barra superior."
          accion={<VolverA href="/ventas/facturas" texto="Volver a facturación" />}
        />
      </div>
    );
  }

  const porFactura = cuentasPorFactura(cuentas.datos);
  const cuenta = porFactura.get(factura.id);
  const cobro = estadoDeCobro(factura, porFactura, hoy);
  const cliente = clientes.datos.find((c) => c.id === factura.clienteId);
  const vendedor = usuarios.datos.find((u) => u.id === factura.vendedorId);
  const pedido = pedidos.datos.find((p) => p.id === factura.pedidoId);
  const sucursal = sucursales.datos.find((s) => s.id === factura.sucursalId);
  const empresa =
    empresas.datos.find((e) => e.id === sucursal?.empresaId) ?? empresas.datos[0];
  const fiscales = datosFiscales(
    cliente,
    cuenta,
    pagos.datos.filter((pago) => pago.cuentaId === cuenta?.id),
  );
  const vigente = factura.estado === "VIGENTE";

  return (
    <>
      <div data-no-imprimir>
        <PageHeader
          titulo={`Factura ${factura.folio}`}
          descripcion={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>{cliente?.nombre ?? "Cliente no encontrado"}</span>
              <StatusChip
                tono={TONO_ESTADO_FACTURA[factura.estado]}
                etiqueta={ETIQUETA_ESTADO_FACTURA[factura.estado]}
              />
              {cobro ? (
                <StatusChip
                  tono={TONO_ESTADO_CUENTA[cobro]}
                  etiqueta={`Cobro: ${ETIQUETA_ESTADO_CUENTA[cobro]}`}
                />
              ) : null}
            </span>
          }
          acciones={
            <>
              <VolverA href="/ventas/facturas" texto="Facturación" />
              <BotonImprimir />
              {vigente && puedeCancelar ? (
                <Button variant="destructive" onClick={() => setConfirmando(true)}>
                  <Ban aria-hidden />
                  Cancelar factura
                </Button>
              ) : null}
            </>
          }
        />
        {cuenta ? (
          <SoloConPermiso permiso="finanzas.cuentas-por-cobrar.ver">
            <p className="mt-3 text-sm text-texto-secundario">
              Cuenta por cobrar{" "}
              <Link
                href="/finanzas/cuentas-por-cobrar"
                className="font-mono text-marca underline-offset-4 hover:underline"
              >
                {cuenta.folio}
              </Link>{" "}
              en Finanzas.
            </p>
          </SoloConPermiso>
        ) : null}
      </div>

      <HojaDocumento
        titulo="Factura"
        subtitulo={empresa ? `${empresa.razonSocial} · RFC ${empresa.rfc}` : undefined}
        meta={[
          {
            etiqueta: "Serie y folio",
            valor: <span className="font-mono">{factura.folio}</span>,
          },
          { etiqueta: "Fecha", valor: formatFecha(factura.fecha) },
          { etiqueta: "Vendedor", valor: vendedor?.nombre ?? "—" },
          { etiqueta: "Método de pago", valor: fiscales.metodoPago },
          { etiqueta: "Forma de pago", valor: fiscales.formaPago },
          ...(pedido
            ? [
                {
                  etiqueta: "Pedido",
                  valor: <span className="font-mono">{pedido.folio}</span>,
                },
              ]
            : []),
        ]}
        pie={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Folio fiscal <span className="font-mono">{factura.uuid}</span>
            </span>
            <span className="font-medium">Timbrado simulado</span>
          </div>
        }
      >
        <div className="flex flex-col gap-6">
          {factura.estado === "CANCELADA" ? (
            <p className="rounded-md border border-borde px-3 py-2 font-medium">
              Factura cancelada: sin efectos fiscales.
            </p>
          ) : null}
          <section className="space-y-1">
            <h2 className="text-xs font-medium text-texto-secundario">Receptor</h2>
            <p className="font-medium">{cliente?.nombre ?? "Cliente no encontrado"}</p>
            {cliente ? (
              <p className="font-mono text-xs text-texto-secundario">RFC {cliente.rfc}</p>
            ) : null}
            <p className="text-xs text-texto-secundario">Uso CFDI: {fiscales.usoCfdi}</p>
            <p className="text-xs text-texto-secundario">
              Régimen fiscal: {fiscales.regimenReceptor}
            </p>
          </section>
          <PartidasDeDocumento documento={factura} />
          <section className="space-y-1">
            <h2 className="text-xs font-medium text-texto-secundario">Timbrado</h2>
            <p>
              UUID <span className="font-mono">{factura.uuid}</span>
            </p>
            <p className="text-texto-secundario">
              Timbrado simulado: este documento no tiene validez fiscal.
            </p>
          </section>
        </div>
      </HojaDocumento>

      <DialogoConfirmar
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        destructivo
        titulo={`¿Cancelar la factura ${factura.folio}?`}
        descripcion="Se cancela también su cuenta por cobrar y el pedido vuelve a abierto. Si la cuenta ya tiene cobros, no se podrá cancelar."
        textoConfirmar="Cancelar factura"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(factura.id);
          if (resultado.ok) {
            setConfirmando(false);
          }
        }}
      />
    </>
  );
}
