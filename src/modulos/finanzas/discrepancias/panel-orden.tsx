"use client";

import { useState, type ReactNode } from "react";
import { FilePlus2, Mail, X } from "lucide-react";

import {
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_TIPO_DOCUMENTO,
  UMBRAL_DISCREPANCIA,
  documentosLigables,
  type DocumentoDeProveedor,
} from "../dominio/discrepancias";
import type { FacturaSat } from "../dominio/tipos";
import {
  ligarFacturaAOrden,
  quitarDocumento,
  solicitarNotaDeCredito,
} from "../datos/servicios-discrepancias";
import {
  ETIQUETA_ESTATUS,
  TONO_ESTATUS,
  ordenParaDocumento,
  type FilaDiscrepancia,
} from "./agregados";
import { DialogoDocumento } from "./dialogo-documento";

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/**
 * Detalle de una orden en Discrepancias: el resumen de lo recibido contra lo
 * facturado, sus documentos, las facturas del Buzón SAT que se pueden ligar,
 * la captura de una nota de crédito y «Solicitar nota de crédito».
 */
export function PanelOrden({
  abierto,
  onCerrar,
  fila,
  facturas,
  documentos,
  proveedor,
}: {
  abierto: boolean;
  onCerrar: () => void;
  fila: FilaDiscrepancia | undefined;
  facturas: readonly FacturaSat[];
  documentos: readonly DocumentoDeProveedor[];
  proveedor: Proveedor | undefined;
}) {
  const [capturando, setCapturando] = useState(false);
  const puedeEditar = usePermiso("finanzas.discrepancias.editar");
  const ligar = useMutacion({
    ejecutar: (entrada: { fila: FilaDiscrepancia; facturaId: string }) =>
      ligarFacturaAOrden(ordenParaDocumento(entrada.fila.orden), entrada.facturaId),
    exito: (documento) => `Factura ${documento.folio} ligada a la orden.`,
  });
  const quitar = useMutacion({
    ejecutar: (id: string) => quitarDocumento(id),
    exito: "Documento quitado de la orden.",
  });
  const solicitar = useMutacion({
    ejecutar: (entrada: FilaDiscrepancia) =>
      solicitarNotaDeCredito(
        ordenParaDocumento(entrada.orden),
        entrada.resumen.discrepancia,
      ),
    exito: (mensaje) =>
      mensaje.estado === "ENVIADO"
        ? `Solicitud enviada por correo a ${mensaje.destinatario.nombre}.`
        : `No salió: ${mensaje.motivoFalla ?? "revisa el correo del proveedor"}.`,
  });

  if (!fila) {
    return (
      <PanelDetalle abierto={abierto} onCerrar={onCerrar} titulo="Orden" secciones={[]} />
    );
  }

  const ligables = proveedor ? documentosLigables(facturas, documentos, proveedor) : [];
  const { resumen } = fila;
  const deMas = resumen.discrepancia > UMBRAL_DISCREPANCIA;

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={`Orden ${fila.orden.folio}`}
        subtitulo={fila.proveedor}
        estado={
          <StatusChip
            tono={TONO_ESTATUS[fila.estatus]}
            etiqueta={ETIQUETA_ESTATUS[fila.estatus]}
          />
        }
        secciones={[
          {
            titulo: "Resumen",
            contenido: (
              <dl className="flex flex-col gap-1.5">
                <Renglon etiqueta="Última recepción">
                  {fila.ultimaRecepcion ? formatFecha(fila.ultimaRecepcion) : "—"}
                </Renglon>
                <Renglon etiqueta="Total de artículos recibidos">
                  <MoneyAmount valor={fila.totalArticulos} />
                </Renglon>
                <Renglon etiqueta="Total facturado">
                  <MoneyAmount valor={resumen.totalFacturado} />
                </Renglon>
                <Renglon etiqueta="Notas de crédito">
                  <MoneyAmount valor={-resumen.totalNotasDeCredito} />
                </Renglon>
                <Renglon etiqueta="Discrepancia">
                  <MoneyAmount
                    valor={resumen.discrepancia}
                    conSigno
                    className={
                      fila.estatus === "PENDIENTE" ? "font-medium text-atencion" : ""
                    }
                  />
                </Renglon>
              </dl>
            ),
          },
          {
            titulo: "Documentos de la orden",
            contenido:
              fila.documentos.length === 0 ? (
                <p className="text-texto-secundario">
                  Sin documentos. Liga la factura del proveedor desde el Buzón SAT.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {fila.documentos.map((documento) => (
                    <li
                      key={documento.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">
                          {ETIQUETA_TIPO_DOCUMENTO[documento.tipo]}{" "}
                          <span className="font-mono text-xs">{documento.folio}</span>
                        </span>
                        <span className="text-xs text-texto-secundario">
                          {formatFecha(documento.fecha)}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <MoneyAmount
                          valor={
                            documento.tipo === "NOTA_DE_CREDITO"
                              ? -documento.total
                              : documento.total
                          }
                        />
                        {puedeEditar ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Quitar ${documento.folio}`}
                            disabled={quitar.pendiente}
                            onClick={() => void quitar.ejecutar(documento.id)}
                          >
                            <X aria-hidden />
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ),
          },
          {
            titulo: "Facturas del Buzón SAT que se pueden ligar",
            contenido:
              ligables.length === 0 ? (
                <p className="text-texto-secundario">
                  No hay facturas recibidas de este proveedor sin ligar.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {ligables.map((factura) => (
                    <li
                      key={factura.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="font-mono text-xs">{factura.folio}</span>
                        <span className="text-xs text-texto-secundario">
                          {formatFecha(factura.fecha)}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <MoneyAmount valor={factura.total} moneda={factura.moneda} />
                        <SoloConPermiso permiso="finanzas.discrepancias.editar">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={ligar.pendiente}
                            onClick={() =>
                              void ligar.ejecutar({ fila, facturaId: factura.id })
                            }
                          >
                            Ligar
                          </Button>
                        </SoloConPermiso>
                      </span>
                    </li>
                  ))}
                </ul>
              ),
          },
          ...(deMas
            ? [
                {
                  titulo: "Solicitud al proveedor",
                  contenido: (
                    <div className="flex flex-col gap-2">
                      <p className="text-texto-secundario">
                        Se facturó <MoneyAmount valor={resumen.discrepancia} /> de más.
                        Pide al proveedor una nota de crédito por correo.
                      </p>
                      <span>
                        <Badge variant="outline">Conexión de demostración</Badge>
                      </span>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            <SoloConPermiso permiso="finanzas.discrepancias.editar">
              <Button
                variant="outline"
                disabled={fila.documentos.every((d) => d.tipo !== "FACTURA")}
                onClick={() => setCapturando(true)}
              >
                <FilePlus2 aria-hidden />
                Nota de crédito
              </Button>
            </SoloConPermiso>
            {deMas ? (
              <SoloConPermiso permiso="finanzas.discrepancias.solicitar">
                <Button
                  disabled={solicitar.pendiente}
                  onClick={() => void solicitar.ejecutar(fila)}
                >
                  <Mail aria-hidden />
                  Solicitar nota de crédito
                </Button>
              </SoloConPermiso>
            ) : null}
          </div>
        }
      />
      <DialogoDocumento
        abierto={capturando}
        onAbiertoChange={setCapturando}
        orden={ordenParaDocumento(fila.orden)}
        sugerido={deMas ? resumen.discrepancia : undefined}
      />
    </>
  );
}
