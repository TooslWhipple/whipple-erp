"use client";

import { useState } from "react";
import { CalendarX2, DoorClosed } from "lucide-react";

import {
  DialogoConfirmar,
  EmptyState,
  ListaDesplegable,
  MotivoDeshabilitado,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  ETIQUETA_ESTADO_DE_RESERVA,
  HORAS_DE_FIN,
  HORAS_DE_INICIO,
  TONO_ESTADO_DE_RESERVA,
  diasParaReservar,
  puedeReservar,
  reservaEmpezo,
  reservarSala,
  textoDeHora,
  type ReservaDeSala,
} from "@/modulos/espacios";
import { useMutacion } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatFechaLarga } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  MarcoDelPortalCliente,
  SolucionApagada,
  TarjetaDelPortal,
  TituloDeSeccion,
} from "../comun/piezas";
import { usePortalCliente } from "../comun/use-portal-cliente";
import { cancelarReservaDelCliente } from "../datos/servicios";
import type { DatosDelPortalCliente } from "../dominio/tipos";
import { reservasPorFecha, salasDelDia } from "./agregados";

/** El día, la sala y el rango de horas de una reserva, con el motivo si no cabe. */
function NuevaReserva({ datos, hoy }: { datos: DatosDelPortalCliente; hoy: FechaISO }) {
  const [fecha, setFecha] = useState(hoy);
  const [salaId, setSalaId] = useState(datos.salasReservables[0]?.sala.id ?? "");
  const [inicio, setInicio] = useState(HORAS_DE_INICIO[0]);
  const [fin, setFin] = useState(HORAS_DE_FIN[0]);
  const reservar = useMutacion({
    ejecutar: () =>
      reservarSala({
        espacioId: salaId,
        clienteId: datos.cliente.id,
        fecha,
        horaInicio: inicio,
        horaFin: fin,
      }),
    exito: (reserva) =>
      `Sala reservada el ${formatFecha(reserva.fecha)} de ${textoDeHora(reserva.horaInicio)} a ${textoDeHora(reserva.horaFin)}.`,
  });
  const delDia = salasDelDia(datos.salasReservables, fecha);
  const elegida = delDia.find((sala) => sala.sala.id === salaId);
  const motivo = elegida
    ? puedeReservar(elegida.ocupacion, salaId, fecha, inicio, fin, ahoraReal())
    : "Elige la sala.";

  return (
    <>
      <ListaDesplegable
        id="sala-dia"
        etiqueta="Día"
        opciones={diasParaReservar(hoy).map((dia) => ({
          valor: dia,
          etiqueta: formatFechaLarga(dia),
        }))}
        valor={fecha}
        onChange={setFecha}
      />
      <ul className="space-y-2">
        {delDia.map((sala) => (
          <li key={sala.sala.id}>
            <TarjetaDelPortal
              className={sala.sala.id === salaId ? "border-marca" : undefined}
            >
              <button
                type="button"
                aria-pressed={sala.sala.id === salaId}
                onClick={() => setSalaId(sala.sala.id)}
                className="w-full text-left"
              >
                <span className="block font-medium">{sala.sala.nombre}</span>
                <span className="block text-xs text-texto-secundario">
                  {`${sala.sedeNombre} · ${formatCantidad(sala.sala.capacidad, "persona", "personas")}`}
                </span>
                <span className="block text-xs">{sala.texto}</span>
              </button>
            </TarjetaDelPortal>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <ListaDesplegable
          id="sala-inicio"
          etiqueta="Desde"
          opciones={HORAS_DE_INICIO.map((hora) => ({
            valor: hora,
            etiqueta: textoDeHora(hora),
          }))}
          valor={inicio}
          onChange={setInicio}
        />
        <ListaDesplegable
          id="sala-fin"
          etiqueta="Hasta"
          opciones={HORAS_DE_FIN.map((hora) => ({
            valor: hora,
            etiqueta: textoDeHora(hora),
          }))}
          valor={fin}
          onChange={setFin}
        />
      </div>
      <SoloConPermiso permiso="portales.cliente-salas.reservar">
        <div className="grid gap-1">
          <Button
            disabled={motivo !== null || reservar.pendiente}
            aria-describedby={motivo ? "motivo-reservar-sala" : undefined}
            onClick={() => void reservar.ejecutar(undefined)}
          >
            {reservar.pendiente ? "Reservando…" : "Reservar"}
          </Button>
          {motivo ? (
            <MotivoDeshabilitado id="motivo-reservar-sala" motivo={motivo} />
          ) : null}
        </div>
      </SoloConPermiso>
    </>
  );
}

/**
 * Reservar sala (decisiones 5 y 14): las salas reservables de la sede de la
 * oficina del cliente, el día elegido (hoy y los seis siguientes) con sus
 * huecos, y sus reservas con «Cancelar» mientras no empiecen.
 */
export function SalasDelCliente() {
  const portal = usePortalCliente();
  const [cancelando, setCancelando] = useState<ReservaDeSala | null>(null);
  const cancelar = useMutacion({
    ejecutar: ({ clienteId, reservaId }: { clienteId: string; reservaId: string }) =>
      cancelarReservaDelCliente(clienteId, reservaId),
    exito: "Reserva cancelada.",
  });

  return (
    <MarcoDelPortalCliente
      portal={portal}
      titulo="Reservar sala"
      descripcion="Las salas de juntas de tu sede, por hora."
    >
      {(datos) => {
        if (!portal.opciones.salas) {
          return (
            <SolucionApagada soluciones={["plano-de-espacios"]} que="Reservar sala" />
          );
        }
        if (datos.salasReservables.length === 0) {
          return (
            <EmptyState
              icono={DoorClosed}
              titulo="No tienes salas para reservar"
              descripcion="Las salas las reservan los clientes con un contrato de oficina vigente en su sede."
            />
          );
        }
        const nombreDeSala = new Map(
          datos.salasReservables.map((sala) => [sala.sala.id, sala.sala.nombre]),
        );
        const ahora = ahoraReal();
        const grupos = reservasPorFecha(datos.reservas, portal.hoy);
        return (
          <>
            <NuevaReserva datos={datos} hoy={portal.hoy} />
            <TituloDeSeccion>Mis reservas</TituloDeSeccion>
            {grupos.length === 0 ? (
              <EmptyState
                icono={CalendarX2}
                titulo="No tienes reservas"
                descripcion="Tus reservas de hoy en adelante aparecen aquí."
              />
            ) : (
              grupos.map((grupo) => (
                <div key={grupo.fecha} className="space-y-2">
                  <p className="text-xs font-medium">{formatFechaLarga(grupo.fecha)}</p>
                  {grupo.reservas.map((reserva) => (
                    <TarjetaDelPortal key={reserva.id}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {nombreDeSala.get(reserva.espacioId) ?? "Sala de juntas"}
                          </span>
                          <span className="text-xs text-texto-secundario tabular-nums">
                            {`${textoDeHora(reserva.horaInicio)}–${textoDeHora(reserva.horaFin)}`}
                          </span>
                        </span>
                        <StatusChip
                          tono={TONO_ESTADO_DE_RESERVA[reserva.estado]}
                          etiqueta={ETIQUETA_ESTADO_DE_RESERVA[reserva.estado]}
                        />
                      </div>
                      {reserva.estado === "RESERVADA" &&
                      !reservaEmpezo(reserva, ahora) ? (
                        <SoloConPermiso permiso="portales.cliente-salas.reservar">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={cancelar.pendiente}
                            onClick={() => setCancelando(reserva)}
                          >
                            Cancelar
                          </Button>
                        </SoloConPermiso>
                      ) : null}
                    </TarjetaDelPortal>
                  ))}
                </div>
              ))
            )}
            {cancelando ? (
              <DialogoConfirmar
                abierto
                onAbiertoChange={(abierto) => {
                  if (!abierto) setCancelando(null);
                }}
                titulo="Cancelar la reserva"
                descripcion={`${nombreDeSala.get(cancelando.espacioId) ?? "La sala"}, ${formatFecha(cancelando.fecha)} de ${textoDeHora(cancelando.horaInicio)} a ${textoDeHora(cancelando.horaFin)}. La franja queda libre para otros.`}
                textoConfirmar="Cancelar reserva"
                destructivo
                onConfirmar={async () => {
                  const resultado = await cancelar.ejecutar({
                    clienteId: datos.cliente.id,
                    reservaId: cancelando.id,
                  });
                  if (resultado.ok) setCancelando(null);
                }}
              />
            ) : null}
          </>
        );
      }}
    </MarcoDelPortalCliente>
  );
}
