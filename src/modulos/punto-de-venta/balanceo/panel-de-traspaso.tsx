"use client";

import { useId, useState } from "react";

import {
  DialogoConfirmar,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_UNIDAD, type Producto } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";

import type { SugerenciaDeBalanceo } from "../dominio/balanceo";
import { enviarTraspaso } from "../datos/servicios-balanceo";
import { puedeEnviar, textoDeCobertura } from "./agregados";

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

/**
 * Detalle de una sugerencia: existencia, consumo y cobertura de las dos
 * tiendas, la cantidad sugerida (sin editar) y «Enviar traspaso».
 */
export function PanelDeTraspaso({
  sugerencia,
  producto,
  nombreDeSucursal,
  sucursalActivaId,
  onCerrar,
}: {
  sugerencia: SugerenciaDeBalanceo | undefined;
  producto: Producto | undefined;
  nombreDeSucursal: (id: string) => string;
  sucursalActivaId: string | null;
  onCerrar: () => void;
}) {
  const idMotivo = useId();
  const [confirmando, setConfirmando] = useState(false);
  const enviar = useMutacion({
    ejecutar: (elegida: SugerenciaDeBalanceo) =>
      enviarTraspaso({
        productoId: elegida.productoId,
        sucursalDestinoId: elegida.destinoSucursalId,
        cantidad: elegida.cantidad,
      }),
    exito: (traspaso) => `Traspaso ${traspaso.folio} enviado: queda en tránsito.`,
  });
  const unidad = producto ? ETIQUETA_UNIDAD[producto.unidad] : "";
  const validacion = sugerencia ? puedeEnviar(sugerencia, sucursalActivaId) : undefined;

  const tienda = (
    id: string,
    existencia: number,
    consumo: number,
    cobertura: number | null,
  ) => (
    <dl className="flex flex-col gap-1">
      <Dato etiqueta="Sucursal" valor={nombreDeSucursal(id)} />
      <Dato etiqueta="Existencia" valor={`${formatNumero(existencia)} ${unidad}`} />
      <Dato etiqueta="Consumo diario" valor={`${formatNumero(consumo)} ${unidad}`} />
      <Dato etiqueta="Cobertura" valor={textoDeCobertura(cobertura)} />
    </dl>
  );

  return (
    <PanelDetalle
      abierto={sugerencia !== undefined}
      onCerrar={onCerrar}
      titulo={producto?.descripcion ?? "Sugerencia de traspaso"}
      subtitulo={
        sugerencia
          ? `${nombreDeSucursal(sugerencia.origenSucursalId)} → ${nombreDeSucursal(sugerencia.destinoSucursalId)}`
          : undefined
      }
      secciones={
        sugerencia
          ? [
              {
                titulo: "Origen",
                contenido: tienda(
                  sugerencia.origenSucursalId,
                  sugerencia.existenciaOrigen,
                  sugerencia.consumoOrigen,
                  sugerencia.diasOrigen,
                ),
              },
              {
                titulo: "Destino",
                contenido: tienda(
                  sugerencia.destinoSucursalId,
                  sugerencia.existenciaDestino,
                  sugerencia.consumoDestino,
                  sugerencia.diasDestino,
                ),
              },
              {
                titulo: "Traspaso sugerido",
                contenido: (
                  <p className="text-sm">
                    <span className="text-lg font-semibold tabular-nums">
                      {formatNumero(sugerencia.cantidad)} {unidad}
                    </span>
                    <span className="block text-xs text-texto-secundario">
                      Lo que le falta al destino sin pasar de lo que le sobra al origen;
                      ya descuenta lo que viene en camino.
                    </span>
                  </p>
                ),
              },
            ]
          : []
      }
      acciones={
        sugerencia && validacion ? (
          <SoloConPermiso permiso="punto-de-venta.balanceo.traspasar">
            <div className="flex flex-col items-end gap-1">
              <Button
                disabled={!validacion.valido || enviar.pendiente}
                aria-describedby={validacion.valido ? undefined : idMotivo}
                onClick={() => setConfirmando(true)}
              >
                Enviar traspaso
              </Button>
              {validacion.valido ? null : (
                <MotivoDeshabilitado id={idMotivo} motivo={validacion.motivo} />
              )}
            </div>
            <DialogoConfirmar
              abierto={confirmando}
              onAbiertoChange={setConfirmando}
              titulo="Enviar traspaso"
              descripcion={`Salen ${formatNumero(sugerencia.cantidad)} ${unidad} de ${nombreDeSucursal(sugerencia.origenSucursalId)} hacia ${nombreDeSucursal(sugerencia.destinoSucursalId)}. Quedan en tránsito hasta que el destino los reciba.`}
              textoConfirmar="Enviar"
              onConfirmar={async () => {
                const resultado = await enviar.ejecutar(sugerencia);
                setConfirmando(false);
                if (resultado.ok) onCerrar();
              }}
            />
          </SoloConPermiso>
        ) : undefined
      }
    />
  );
}
