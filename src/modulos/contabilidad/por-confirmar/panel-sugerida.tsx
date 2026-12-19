"use client";

import { useState, type ReactNode } from "react";
import { Ban, CheckCheck, Pencil } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";

import {
  confirmarPolizaSugerida,
  descartarPolizaSugerida,
} from "../datos/servicios-automaticas";
import { totalesDePoliza } from "../dominio/polizas";
import type { CuentaContable } from "../dominio/tipos";
import { ETIQUETA_TIPO_SUGERIDA, type FilaPorConfirmar } from "./agregados";

/**
 * Panel de una póliza sugerida desde un CFDI: el CFDI, el tercero y los
 * movimientos con el nombre de cada cuenta. «Confirmar» la aplica con un clic;
 * «Ajustar» abre el diálogo de póliza; «Descartar» la cancela con
 * confirmación. Sin sucursal elegida, o con la cuenta cancelada, no se opera.
 */
export function PanelSugerida({
  abierto,
  onCerrar,
  fila,
  cuentas,
  sinSucursal,
  onAjustar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  fila: FilaPorConfirmar | undefined;
  cuentas: readonly CuentaContable[];
  sinSucursal: boolean;
  onAjustar: (fila: FilaPorConfirmar) => void;
}) {
  const [descartando, setDescartando] = useState(false);
  const confirmar = useMutacion({
    ejecutar: (id: string) => confirmarPolizaSugerida(id),
    exito: (salida) => `Póliza ${salida.folio} confirmada y aplicada.`,
  });
  const descartar = useMutacion({
    ejecutar: (id: string) => descartarPolizaSugerida(id),
    exito: (salida) =>
      `Póliza ${salida.folio} descartada. El CFDI se volverá a sugerir en la siguiente corrida.`,
  });

  if (!fila) {
    return null;
  }

  const { poliza, factura, motivo } = fila;
  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const totales = totalesDePoliza(poliza);
  const bloqueo = sinSucursal ? "Elige una sucursal para operar." : motivo;

  const datos: [string, ReactNode][] = [
    ["Tipo", ETIQUETA_TIPO_SUGERIDA[fila.tipo]],
    ["Fecha", formatFecha(poliza.fecha)],
    ["Tercero", fila.tercero],
    ["CFDI", factura ? factura.folio : (fila.cuenta?.folio ?? "—")],
    ["UUID", factura ? <span className="font-mono text-xs">{factura.uuid}</span> : "—"],
    [
      "Antigüedad",
      fila.antiguedad === 0 ? "Sugerida hoy" : `${formatNumero(fila.antiguedad)} días`,
    ],
  ];

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={poliza.folio}
        subtitulo={poliza.concepto}
        estado={<StatusChip tono="ambar" etiqueta="Por confirmar" />}
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5">
                {datos.map(([etiqueta, valor]) => (
                  <div key={etiqueta} className="contents">
                    <dt className="text-texto-secundario">{etiqueta}</dt>
                    <dd className="break-all">{valor}</dd>
                  </div>
                ))}
              </dl>
            ),
          },
          {
            titulo: "Movimientos",
            contenido: (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-texto-secundario">
                    <th scope="col" className="pb-1.5 text-left font-medium">
                      Cuenta
                    </th>
                    <th scope="col" className="pb-1.5 text-right font-medium">
                      Cargo
                    </th>
                    <th scope="col" className="pb-1.5 text-right font-medium">
                      Abono
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {poliza.movimientos.map((movimiento, indice) => {
                    const cuenta = porId.get(movimiento.cuentaId);
                    return (
                      <tr key={indice} className="border-t border-borde">
                        <td className="py-1.5 pr-2">
                          <span className="font-mono text-xs text-texto-secundario">
                            {cuenta?.codigo ?? "—"}
                          </span>{" "}
                          {cuenta?.nombre ?? "Cuenta sin registro"}
                        </td>
                        <td className="py-1.5 text-right">
                          {movimiento.cargo > 0 ? (
                            <MoneyAmount valor={movimiento.cargo} />
                          ) : null}
                        </td>
                        <td className="py-1.5 text-right">
                          {movimiento.abono > 0 ? (
                            <MoneyAmount valor={movimiento.abono} />
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-borde font-medium">
                    <th scope="row" className="py-1.5 text-left font-medium">
                      Totales
                    </th>
                    <td className="py-1.5 text-right">
                      <MoneyAmount valor={totales.cargos} />
                    </td>
                    <td className="py-1.5 text-right">
                      <MoneyAmount valor={totales.abonos} />
                    </td>
                  </tr>
                </tfoot>
              </table>
            ),
          },
        ]}
        acciones={
          <div className="flex w-full flex-col gap-2">
            {bloqueo ? (
              <p role="alert" className="text-xs text-peligro">
                {bloqueo}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <SoloConPermiso permiso="contabilidad.polizas.cancelar">
                <Button
                  variant="destructive"
                  disabled={sinSucursal}
                  onClick={() => setDescartando(true)}
                >
                  <Ban aria-hidden />
                  Descartar
                </Button>
              </SoloConPermiso>
              <SoloConPermiso permiso="contabilidad.polizas.editar">
                <Button
                  variant="outline"
                  disabled={bloqueo !== undefined}
                  title={bloqueo}
                  onClick={() => onAjustar(fila)}
                >
                  <Pencil aria-hidden />
                  Ajustar
                </Button>
              </SoloConPermiso>
              <SoloConPermiso permiso="contabilidad.polizas.aplicar">
                <Button
                  disabled={bloqueo !== undefined || confirmar.pendiente}
                  title={bloqueo}
                  onClick={async () => {
                    const resultado = await confirmar.ejecutar(poliza.id);
                    if (resultado.ok) onCerrar();
                  }}
                >
                  <CheckCheck aria-hidden />
                  {confirmar.pendiente ? "Confirmando…" : "Confirmar"}
                </Button>
              </SoloConPermiso>
            </div>
          </div>
        }
      />

      <DialogoConfirmar
        abierto={descartando}
        onAbiertoChange={setDescartando}
        destructivo
        titulo={`¿Descartar la póliza ${poliza.folio}?`}
        descripcion="El borrador queda cancelado. El CFDI se volverá a sugerir como borrador en la siguiente corrida de la contabilidad automática."
        textoConfirmar="Descartar póliza"
        onConfirmar={async () => {
          const resultado = await descartar.ejecutar(poliza.id);
          if (resultado.ok) {
            setDescartando(false);
            onCerrar();
          }
        }}
      />
    </>
  );
}
