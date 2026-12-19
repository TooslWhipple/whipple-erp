"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Calculator, PackageCheck, Tags } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ETIQUETA_ESTATUS_DISCREPANCIA,
  TONO_ESTATUS_DISCREPANCIA,
  repoDocumentosDeProveedor,
} from "@/modulos/finanzas";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { Dato, SinDato } from "../comun/piezas";
import { cancelarPrecaptura, capturarRecepcion } from "../datos/servicios-recepcion";
import { ETIQUETA_CONCEPTO_GASTO } from "../dominio/costeo";
import {
  ETIQUETA_ESTATUS_RECEPCION,
  TONO_ESTATUS_RECEPCION,
  type FilaRecepcion,
} from "../dominio/recepciones";
import { facturacionDeOrden, lineasDeDetalle } from "./agregados";
import { DialogoCosteo } from "./dialogo-costeo";

/**
 * Detalle de una recepción o una precaptura (captura `p10-2`): sus líneas con
 * el costeo cuando lo tiene, sus gastos, el chip de facturación de la orden
 * (solo con Discrepancias de facturas prendida) y las acciones de captura,
 * costeo y etiquetas según estatus y permiso (decisión 17).
 */
export function DetalleRecepcion({
  fila,
  onCerrar,
}: {
  fila: FilaRecepcion;
  onCerrar: () => void;
}) {
  const { sucursalActivaId } = useSesion();
  const operable = sucursalActivaId !== null;
  const puedeCapturar = usePermiso("compras.recepciones.capturar") && operable;
  const puedeCostear = usePermiso("compras.recepciones.costear") && operable;
  const conDiscrepancias = useSolucionActiva("discrepancias-de-facturas");
  const documentos = useLista(repoDocumentosDeProveedor);
  const [dialogo, setDialogo] = useState<"capturar" | "cancelar" | "costear" | null>(
    null,
  );

  const { orden, recepcion, expediente } = fila;
  const lineas = lineasDeDetalle(fila);
  const facturacion = facturacionDeOrden(orden, documentos.datos);
  const titulo = fila.folio ?? `Precaptura de ${orden.folio}`;

  const capturar = useMutacion({
    ejecutar: (id: string) => capturarRecepcion(id),
    exito: `Recepción de ${orden.folio} capturada: el inventario ya la tiene.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarPrecaptura(id),
    exito: `Precaptura de ${orden.folio} cancelada.`,
  });

  const secciones = [
    {
      titulo: "Datos",
      contenido: (
        <dl>
          <Dato etiqueta="Orden">
            <span className="font-mono">{orden.folio}</span>
          </Dato>
          <Dato etiqueta="Proveedor">{fila.proveedor}</Dato>
          <Dato etiqueta="Almacén">{fila.almacen}</Dato>
          <Dato etiqueta="Fecha">{formatFecha(fila.fecha)}</Dato>
          <Dato etiqueta="Piezas">{formatNumero(fila.piezas)}</Dato>
          <Dato etiqueta="Importe">
            <MoneyAmount valor={fila.importe} />
          </Dato>
          {expediente?.precapturadoEn ? (
            <Dato etiqueta="Precapturada">
              {formatMomento(expediente.precapturadoEn)}
            </Dato>
          ) : null}
          {expediente?.costeadoEn ? (
            <Dato etiqueta="Costeada">{formatMomento(expediente.costeadoEn)}</Dato>
          ) : null}
          {conDiscrepancias && recepcion ? (
            <Dato etiqueta="Facturación">
              <StatusChip
                tono={TONO_ESTATUS_DISCREPANCIA[facturacion.estado]}
                etiqueta={ETIQUETA_ESTATUS_DISCREPANCIA[facturacion.estado]}
              />
            </Dato>
          ) : null}
        </dl>
      ),
    },
    {
      titulo: "Líneas",
      contenido: (
        <table className="w-full text-sm">
          <thead className="text-xs text-texto-secundario">
            <tr className="border-b border-borde">
              <th className="py-2 text-left font-medium">Producto</th>
              <th className="py-2 text-right font-medium">Piezas</th>
              <th className="py-2 text-right font-medium">Costo orden</th>
              <th className="py-2 text-right font-medium">Gasto</th>
              <th className="py-2 text-right font-medium">Costo final</th>
            </tr>
          </thead>
          <tbody>
            {lineas.map((linea) => (
              <tr key={linea.partidaId} className="border-b border-borde last:border-0">
                <td className="py-2 pr-2">{linea.descripcion}</td>
                <td className="py-2 text-right tabular-nums">
                  {formatNumero(linea.cantidad)}
                </td>
                <td className="py-2 text-right">
                  <MoneyAmount valor={linea.costoOrden} />
                </td>
                <td className="py-2 text-right">
                  {linea.gasto === undefined ? (
                    <SinDato />
                  ) : (
                    <MoneyAmount valor={linea.gasto} />
                  )}
                </td>
                <td className="py-2 text-right">
                  {linea.costoFinal === undefined ? (
                    <SinDato />
                  ) : (
                    <MoneyAmount valor={linea.costoFinal} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    },
    ...(expediente && expediente.gastos.length > 0
      ? [
          {
            titulo: "Gastos del costeo",
            contenido: (
              <dl>
                {expediente.gastos.map((gasto, i) => (
                  <Dato
                    key={`${gasto.concepto}-${i}`}
                    etiqueta={ETIQUETA_CONCEPTO_GASTO[gasto.concepto]}
                  >
                    <MoneyAmount valor={gasto.importe} />
                  </Dato>
                ))}
                <p className="pt-2 text-xs text-texto-secundario">
                  El costeo es un dato de la recepción: no cambia el kardex, la orden ni
                  la cuenta por pagar.
                </p>
              </dl>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={titulo}
        subtitulo={`${fila.proveedor} · ${fila.almacen}`}
        estado={
          <StatusChip
            tono={TONO_ESTATUS_RECEPCION[fila.estatus]}
            etiqueta={ETIQUETA_ESTATUS_RECEPCION[fila.estatus]}
          />
        }
        secciones={secciones}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            {recepcion ? (
              <Link
                href={`/compras/recepciones/${recepcion.id}/etiquetas`}
                className={buttonVariants({ variant: "outline" })}
              >
                <Tags /> Etiquetas
              </Link>
            ) : null}
            {expediente && fila.estatus === "PRECAPTURADO" && puedeCapturar ? (
              <>
                <Button variant="destructive" onClick={() => setDialogo("cancelar")}>
                  <Ban /> Cancelar precaptura
                </Button>
                <Button onClick={() => setDialogo("capturar")}>
                  <PackageCheck /> Capturar
                </Button>
              </>
            ) : null}
            {recepcion && fila.estatus === "CAPTURADO" && puedeCostear ? (
              <Button onClick={() => setDialogo("costear")}>
                <Calculator /> Costear
              </Button>
            ) : null}
          </div>
        }
      />
      {expediente ? (
        <>
          <DialogoConfirmar
            abierto={dialogo === "capturar"}
            onAbiertoChange={(abrir) => setDialogo(abrir ? "capturar" : null)}
            titulo={`Capturar la recepción de ${orden.folio}`}
            descripcion="Se registra la recepción de la orden: las piezas entran al inventario del almacén al costo de la orden."
            textoConfirmar="Capturar"
            onConfirmar={async () => {
              const resultado = await capturar.ejecutar(expediente.id);
              if (resultado.ok) setDialogo(null);
            }}
          />
          <DialogoConfirmar
            abierto={dialogo === "cancelar"}
            onAbiertoChange={(abrir) => setDialogo(abrir ? "cancelar" : null)}
            titulo={`Cancelar la precaptura de ${orden.folio}`}
            descripcion="La precaptura se descarta. El inventario y la orden no cambian."
            textoConfirmar="Cancelar precaptura"
            destructivo
            onConfirmar={async () => {
              const resultado = await cancelar.ejecutar(expediente.id);
              if (resultado.ok) {
                setDialogo(null);
                onCerrar();
              }
            }}
          />
        </>
      ) : null}
      {recepcion ? (
        <DialogoCosteo
          abierto={dialogo === "costear"}
          onAbiertoChange={(abrir) => setDialogo(abrir ? "costear" : null)}
          orden={orden}
          recepcion={recepcion}
          folio={fila.folio ?? orden.folio}
        />
      ) : null}
    </>
  );
}
