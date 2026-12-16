"use client";

import { useState } from "react";
import { ArrowLeft, Ban, CircleCheck, Pencil, Play, Send } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_SEMAFORO,
  TONO_SEMAFORO,
  type LineaDeCredito,
} from "../dominio/credito";
import {
  ETIQUETA_RESULTADO_DE_VALIDACION,
  TONO_RESULTADO_DE_VALIDACION,
} from "../dominio/estado-de-cuenta";
import { enviarEstadoDeCuenta } from "../datos/servicios-credito";
import { reactivarLinea, suspenderLinea } from "../datos/servicios-solicitudes";
import type { VistaDeCliente } from "./agregados";
import { EstadoImprimible } from "./estado-imprimible";
import { MedidorDeLinea } from "./medidor-de-linea";

const NOMBRE_CANAL = { WHATSAPP: "WhatsApp", CORREO: "correo" } as const;

/**
 * La vista de un cliente (captura p22-1): medidor de su línea, si está
 * autorizado para vender, las cuatro validaciones automáticas y su estado de
 * cuenta imprimible. Sin línea muestra solo su cartera.
 */
export function PanelCredito({
  vista,
  hoy,
  onVolver,
  onEditarLinea,
}: {
  vista: VistaDeCliente;
  hoy: FechaISO;
  onVolver: () => void;
  onEditarLinea: (linea: LineaDeCredito) => void;
}) {
  const { cliente, resumen, estado, validaciones, autorizacion } = vista;
  const { linea } = resumen;
  const [cambiandoEstado, setCambiandoEstado] = useState(false);

  const enviar = useMutacion({
    ejecutar: () => enviarEstadoDeCuenta(cliente.id),
    exito: (mensaje) =>
      mensaje.estado === "ENVIADO"
        ? `Estado de cuenta enviado por ${NOMBRE_CANAL[mensaje.canal]}.`
        : `El envío falló: ${mensaje.motivoFalla ?? "sin motivo"}`,
  });
  const alternarLinea = useMutacion({
    ejecutar: (actual: LineaDeCredito) =>
      actual.estado === "ACTIVA" ? suspenderLinea(actual.id) : reactivarLinea(actual.id),
    exito: (cambiada) =>
      cambiada.estado === "ACTIVA" ? "Línea reactivada." : "Línea suspendida.",
  });

  return (
    <div className="flex flex-col gap-4">
      <div data-no-imprimir className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onVolver}>
            <ArrowLeft aria-hidden />
            Líneas de crédito
          </Button>
          <h2 className="text-lg font-semibold">{cliente.nombre}</h2>
          <StatusChip
            tono={TONO_SEMAFORO[resumen.semaforo]}
            etiqueta={ETIQUETA_SEMAFORO[resumen.semaforo]}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {linea ? (
            <SoloConPermiso permiso="finanzas.credito.editar">
              <Button variant="outline" onClick={() => setCambiandoEstado(true)}>
                {linea.estado === "ACTIVA" ? <Ban aria-hidden /> : <Play aria-hidden />}
                {linea.estado === "ACTIVA" ? "Suspender" : "Reactivar"}
              </Button>
              <Button variant="outline" onClick={() => onEditarLinea(linea)}>
                <Pencil aria-hidden />
                Editar línea
              </Button>
            </SoloConPermiso>
          ) : null}
          <SoloConPermiso permiso="finanzas.credito.enviar">
            <Button
              disabled={enviar.pendiente}
              onClick={() => void enviar.ejecutar(undefined)}
            >
              <Send aria-hidden />
              Enviar
            </Button>
          </SoloConPermiso>
        </div>
      </div>

      <div data-no-imprimir className="grid gap-4 lg:grid-cols-2">
        <SectionCard titulo="Línea de crédito">
          <div className="flex flex-col gap-3 text-sm">
            {linea ? (
              <MedidorDeLinea resumen={resumen} />
            ) : (
              <p className="text-texto-secundario">
                Sin línea de crédito. Saldo por cobrar:{" "}
                <MoneyAmount valor={resumen.saldo} />.
              </p>
            )}
            <p
              className={
                autorizacion.autorizado
                  ? "flex items-center gap-1.5 text-exito"
                  : "flex items-center gap-1.5 text-peligro"
              }
            >
              {autorizacion.autorizado ? (
                <CircleCheck aria-hidden className="size-4" />
              ) : (
                <Ban aria-hidden className="size-4" />
              )}
              {autorizacion.texto}
            </p>
            <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1">
              <dt className="text-texto-secundario">Plazo</dt>
              <dd>{linea?.plazoDias ?? cliente.diasCredito} días</dd>
              {linea ? (
                <>
                  <dt className="text-texto-secundario">Vigente desde</dt>
                  <dd>{formatFecha(linea.vigenteDesde)}</dd>
                </>
              ) : null}
            </dl>
            <p className="text-xs text-texto-terciario">
              Medidor: (límite − usado) / límite. Diseño propio, por validar con Allan.
            </p>
          </div>
        </SectionCard>
        <SectionCard
          titulo="Validaciones automáticas"
          extra={<Badge variant="outline">Conexión de demostración</Badge>}
        >
          <ul className="flex flex-col gap-2 text-sm">
            {validaciones.map((validacion) => (
              <li
                key={validacion.clave}
                className="flex items-start justify-between gap-3"
              >
                <div className="flex flex-col">
                  <span className="font-medium">{validacion.etiqueta}</span>
                  <span className="text-xs text-texto-secundario">
                    {validacion.detalle}
                  </span>
                </div>
                <StatusChip
                  tono={TONO_RESULTADO_DE_VALIDACION[validacion.resultado]}
                  etiqueta={ETIQUETA_RESULTADO_DE_VALIDACION[validacion.resultado]}
                />
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <EstadoImprimible
        cliente={cliente.nombre}
        rfc={cliente.rfc}
        estado={estado}
        hoy={hoy}
      />

      {linea ? (
        <DialogoConfirmar
          abierto={cambiandoEstado}
          onAbiertoChange={setCambiandoEstado}
          destructivo={linea.estado === "ACTIVA"}
          titulo={
            linea.estado === "ACTIVA"
              ? `¿Suspender la línea de ${cliente.nombre}?`
              : `¿Reactivar la línea de ${cliente.nombre}?`
          }
          descripcion={
            linea.estado === "ACTIVA"
              ? "Su límite efectivo queda en cero: toda venta a crédito pedirá una excepción."
              : "Vuelve a valer su límite para vender a crédito."
          }
          textoConfirmar={
            linea.estado === "ACTIVA" ? "Suspender línea" : "Reactivar línea"
          }
          onConfirmar={async () => {
            const resultado = await alternarLinea.ejecutar(linea);
            if (resultado.ok) setCambiandoEstado(false);
          }}
        />
      ) : null}
    </div>
  );
}
