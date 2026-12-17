"use client";

import type { ReactNode } from "react";

import { BarraProgreso, MoneyAmount, SectionCard, StatusChip } from "@/components/shared";
import { repoContratos } from "@/modulos/inmuebles";
import {
  DIAS_TOPE_SIN_CONTACTO,
  ETIQUETA_ESTADO_RECOMPRA,
  fechaDeCaducidad,
  saldoDePuntos,
} from "@/modulos/ventas";
import { useConsulta } from "@/nucleo/datos/hooks";
import { anioDe, hoy } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatNumero } from "@/nucleo/formato";
import { useModuloActivo, useSolucionActiva } from "@/nucleo/modulos/configuracion";

import { contratosVigentes, textoDeRecompra, textoSinContacto } from "../agregados";
import type { FichaDeCliente } from "../dominio/ficha";
import { TarjetasDeCredito } from "./tarjeta-credito";

function Tarjeta({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-borde bg-superficie p-3">
      <p className="text-xs text-texto-secundario">{etiqueta}</p>
      <div className="text-sm text-texto">{children}</div>
    </div>
  );
}

/** Resumen de la ficha (captura p18-3): vendedor, estado, monto, contacto, recompra, cartera y contratos. */
export function ResumenFicha({
  ficha,
  nombreVendedor,
}: {
  ficha: FichaDeCliente;
  nombreVendedor: string | undefined;
}) {
  const conVentas = useModuloActivo("ventas");
  const conFinanzas = useModuloActivo("finanzas");
  const conInmuebles = useModuloActivo("inmuebles");
  const conPuntos = useSolucionActiva("programa-de-puntos");
  const { cliente, recompra, diasSinContacto } = ficha;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="grid content-start gap-3 sm:grid-cols-2">
        <Tarjeta etiqueta="Vendedor">{nombreVendedor ?? "Sin vendedor asignado"}</Tarjeta>
        <Tarjeta etiqueta="Estado">
          <StatusChip
            tono={cliente.activo ? "verde" : "neutro"}
            etiqueta={cliente.activo ? "Activo" : "Inactivo"}
          />
        </Tarjeta>
        {conVentas ? (
          <>
            <Tarjeta etiqueta="Monto histórico">
              <MoneyAmount
                valor={ficha.montoHistorico}
                className="text-base font-semibold"
              />
              <p className="text-xs text-texto-secundario">
                {formatNumero(ficha.compras)} facturas
              </p>
            </Tarjeta>
            <Tarjeta etiqueta="Sin contacto">
              <p className="font-medium tabular-nums">
                {textoSinContacto(diasSinContacto)}
              </p>
              <BarraProgreso
                valor={
                  (diasSinContacto ?? DIAS_TOPE_SIN_CONTACTO) / DIAS_TOPE_SIN_CONTACTO
                }
                tono={
                  diasSinContacto === null || diasSinContacto >= DIAS_TOPE_SIN_CONTACTO
                    ? "rojo"
                    : "ambar"
                }
                etiqueta="Días sin contacto contra el tope"
              />
              {ficha.ultimoContacto ? (
                <p className="text-xs text-texto-secundario">
                  Último contacto el {formatFecha(ficha.ultimoContacto)}
                </p>
              ) : null}
            </Tarjeta>
            <Tarjeta etiqueta="Recompra">
              <p className="font-medium tabular-nums">{textoDeRecompra(recompra)}</p>
              {recompra ? (
                <>
                  <BarraProgreso
                    valor={recompra.avance}
                    tono={recompra.estado === "ATRASADA" ? "rojo" : "marca"}
                    etiqueta="Avance del ciclo de recompra"
                  />
                  <p className="text-xs text-texto-secundario">
                    {ETIQUETA_ESTADO_RECOMPRA[recompra.estado]} · próxima compra el{" "}
                    {formatFecha(recompra.proximaCompra)}
                  </p>
                </>
              ) : null}
            </Tarjeta>
            {conPuntos ? <TarjetaPuntos clienteId={cliente.id} /> : null}
            {ficha.motivos.length > 0 ? (
              <Tarjeta etiqueta="Situación">
                <ul className="list-disc space-y-0.5 pl-4">
                  {ficha.motivos.map((motivo) => (
                    <li key={motivo}>{motivo}</li>
                  ))}
                </ul>
              </Tarjeta>
            ) : null}
          </>
        ) : (
          <Tarjeta etiqueta="Compras, contacto y recompra">
            <p className="text-texto-secundario">
              Prende el módulo Ventas para ver el monto histórico, los días sin contacto y
              el ciclo de recompra.
            </p>
          </Tarjeta>
        )}
      </div>
      <div className="grid content-start gap-3">
        {conFinanzas ? <TarjetasDeCredito clienteId={cliente.id} /> : null}
        {conInmuebles ? <TarjetaContratos clienteId={cliente.id} /> : null}
      </div>
    </div>
  );
}

/** Saldo vigente del programa de puntos (sub-plan 13), de todas las sucursales. */
function TarjetaPuntos({ clienteId }: { clienteId: string }) {
  const saldo = useConsulta(["ventas.movimientos-de-puntos", "saldo", clienteId], () =>
    saldoDePuntos(clienteId),
  );
  const vence = formatFecha(fechaDeCaducidad(anioDe(hoy())));
  return (
    <Tarjeta etiqueta="Puntos">
      {saldo.datos === undefined ? (
        <p className="text-texto-secundario">
          {saldo.error ? "No se pudo leer el saldo." : "Leyendo el saldo…"}
        </p>
      ) : (
        <>
          <p className="font-medium tabular-nums">
            {formatCantidad(saldo.datos, "punto vigente", "puntos vigentes")}
          </p>
          <p className="text-xs text-texto-secundario">vence el {vence}</p>
        </>
      )}
    </Tarjeta>
  );
}

function TarjetaContratos({ clienteId }: { clienteId: string }) {
  const contratos = useConsulta([repoContratos.coleccion, "todas"], () =>
    repoContratos.listarTodas(),
  );
  const { cantidad, rentaMensual } = contratosVigentes(contratos.datos ?? [], clienteId);
  return (
    <SectionCard titulo="Contratos de renta">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-texto-secundario">Vigentes</span>
        <span className="tabular-nums">{formatNumero(cantidad)}</span>
      </div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-texto-secundario">Renta mensual</span>
        <MoneyAmount valor={rentaMensual} />
      </div>
    </SectionCard>
  );
}
