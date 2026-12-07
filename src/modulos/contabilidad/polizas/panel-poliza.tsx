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
import { formatFecha } from "@/nucleo/formato";

import { aplicarPoliza, cancelarPoliza } from "../datos/servicios";
import {
  ETIQUETA_ESTADO_POLIZA,
  ETIQUETA_ORIGEN_POLIZA,
  ETIQUETA_TIPO_POLIZA,
  TONO_ESTADO_POLIZA,
  erroresDePoliza,
  totalesDePoliza,
} from "../dominio/polizas";
import type { CuentaContable, OrigenTipoPoliza, Poliza } from "../dominio/tipos";

const ETIQUETA_ORIGEN_TIPO: Record<OrigenTipoPoliza, string> = {
  CXC: "Cuenta por cobrar",
  CXP: "Cuenta por pagar",
  COBRO: "Cobro",
  PAGO: "Pago",
};

type Confirmacion = "aplicar" | "cancelar" | null;

/**
 * Inspector de una póliza: sus datos y movimientos. Un borrador se edita o se
 * aplica; un borrador o una aplicada se cancela, con confirmación.
 */
export function PanelPoliza({
  abierto,
  onCerrar,
  poliza,
  cuentas,
  onEditar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  poliza: Poliza | undefined;
  cuentas: readonly CuentaContable[];
  onEditar: (poliza: Poliza) => void;
}) {
  const [confirmando, setConfirmando] = useState<Confirmacion>(null);
  const aplicar = useMutacion({
    ejecutar: (id: string) => aplicarPoliza(id),
    exito: (salida) => `Póliza ${salida.folio} aplicada.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarPoliza(id),
    exito: (salida) => `Póliza ${salida.folio} cancelada.`,
  });

  if (!poliza) {
    return null;
  }

  const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const totales = totalesDePoliza(poliza);
  const motivoSinAplicar = erroresDePoliza(poliza, cuentas)[0];
  const esBorrador = poliza.estado === "BORRADOR";

  const datos: [string, ReactNode][] = [
    ["Tipo", ETIQUETA_TIPO_POLIZA[poliza.tipo]],
    ["Fecha", formatFecha(poliza.fecha)],
    ["Origen", ETIQUETA_ORIGEN_POLIZA[poliza.origen]],
  ];
  if (poliza.origenTipo) {
    datos.push(["Operación", ETIQUETA_ORIGEN_TIPO[poliza.origenTipo]]);
  }

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={poliza.folio}
        subtitulo={poliza.concepto}
        estado={
          <StatusChip
            tono={TONO_ESTADO_POLIZA[poliza.estado]}
            etiqueta={ETIQUETA_ESTADO_POLIZA[poliza.estado]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5">
                {datos.map(([etiqueta, valor]) => (
                  <div key={etiqueta} className="contents">
                    <dt className="text-texto-secundario">{etiqueta}</dt>
                    <dd>{valor}</dd>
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
          poliza.estado === "CANCELADA" ? undefined : (
            <div className="flex w-full flex-col gap-2">
              {esBorrador && motivoSinAplicar ? (
                <p className="text-xs text-texto-secundario">
                  Para aplicarla: {motivoSinAplicar.toLowerCase()}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <SoloConPermiso permiso="contabilidad.polizas.cancelar">
                  <Button
                    variant="destructive"
                    onClick={() => setConfirmando("cancelar")}
                  >
                    <Ban aria-hidden />
                    Cancelar póliza
                  </Button>
                </SoloConPermiso>
                {esBorrador ? (
                  <SoloConPermiso permiso="contabilidad.polizas.editar">
                    <Button variant="outline" onClick={() => onEditar(poliza)}>
                      <Pencil aria-hidden />
                      Editar
                    </Button>
                  </SoloConPermiso>
                ) : null}
                {esBorrador ? (
                  <SoloConPermiso permiso="contabilidad.polizas.aplicar">
                    <Button
                      disabled={motivoSinAplicar !== undefined}
                      onClick={() => setConfirmando("aplicar")}
                    >
                      <CheckCheck aria-hidden />
                      Aplicar
                    </Button>
                  </SoloConPermiso>
                ) : null}
              </div>
            </div>
          )
        }
      />

      <DialogoConfirmar
        abierto={confirmando === "aplicar"}
        onAbiertoChange={(abrir) => !abrir && setConfirmando(null)}
        titulo={`¿Aplicar la póliza ${poliza.folio}?`}
        descripcion="Contará en la balanza y en los estados financieros. Una póliza aplicada ya no se edita: para corregirla se cancela y se captura otra."
        textoConfirmar="Aplicar póliza"
        onConfirmar={async () => {
          const resultado = await aplicar.ejecutar(poliza.id);
          if (resultado.ok) setConfirmando(null);
        }}
      />
      <DialogoConfirmar
        abierto={confirmando === "cancelar"}
        onAbiertoChange={(abrir) => !abrir && setConfirmando(null)}
        destructivo
        titulo={`¿Cancelar la póliza ${poliza.folio}?`}
        descripcion={
          esBorrador
            ? "El borrador queda cancelado y no se puede recuperar."
            : "Dejará de contar en la balanza y en los estados financieros. Si es automática, podrás volver a generarla."
        }
        textoConfirmar="Cancelar póliza"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(poliza.id);
          if (resultado.ok) setConfirmando(null);
        }}
      />
    </>
  );
}
