"use client";

import { useState, type ReactNode } from "react";

import {
  GaleriaEvidencia,
  ListaDesplegable,
  MotivoDeshabilitado,
  PanelDetalle,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
  type OpcionSelector,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMutacion } from "@/nucleo/datos/hooks";
import {
  formatCantidad,
  formatFecha,
  formatFechaLarga,
  formatMomento,
  formatNumero,
} from "@/nucleo/formato";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { Dato } from "../comun/piezas";
import { apartarOficina, liberarApartado } from "../datos/servicios";
import { reservarSala } from "../datos/servicios-reservas";
import { ETIQUETA_TIPO_DE_ESPACIO, textoDeTarifa } from "../dominio/oficinas";
import {
  HORAS_DE_FIN,
  HORAS_DE_INICIO,
  diasParaReservar,
  franjasLibres,
  puedeReservar,
  textoDeFranjas,
  textoDeHora,
} from "../dominio/salas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  ReservaDeSala,
  TarifaDeEspacio,
} from "../dominio/tipos";
import type { LugarDelPlano } from "./agregados";
import { estadoDelLugar } from "./plano-svg";

const PERMISO_APARTAR = "espacios.plano.apartar";
const PERMISO_RESERVAR = "espacios.plano.reservar";

/** «Apartar para prospecto»: nombre y contacto. */
function FormularioApartado({
  espacioId,
  motivoSinSucursal,
}: {
  espacioId: string;
  motivoSinSucursal?: string;
}) {
  const [nombre, setNombre] = useState("");
  const [contacto, setContacto] = useState("");
  const apartar = useMutacion({
    ejecutar: () => apartarOficina(espacioId, { nombre, contacto }),
    exito: (apartado) => `Oficina apartada para ${apartado.prospecto.nombre}.`,
  });
  const motivo =
    motivoSinSucursal ?? (nombre.trim() ? undefined : "Escribe el nombre del prospecto.");
  const idMotivo = `motivo-apartar-${espacioId}`;
  return (
    <form
      className="grid gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        void apartar.ejecutar(undefined).then((resultado) => {
          if (resultado.ok) {
            setNombre("");
            setContacto("");
          }
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`apartado-nombre-${espacioId}`}>Prospecto</Label>
        <Input
          id={`apartado-nombre-${espacioId}`}
          value={nombre}
          maxLength={120}
          onChange={(evento) => setNombre(evento.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`apartado-contacto-${espacioId}`}>Contacto (opcional)</Label>
        <Input
          id={`apartado-contacto-${espacioId}`}
          value={contacto}
          maxLength={120}
          placeholder="Teléfono o correo"
          onChange={(evento) => setContacto(evento.target.value)}
        />
      </div>
      <div className="flex flex-col items-start gap-1">
        <Button
          type="submit"
          disabled={motivo !== undefined || apartar.pendiente}
          aria-describedby={motivo ? idMotivo : undefined}
        >
          {apartar.pendiente ? "Apartando…" : "Apartar para prospecto"}
        </Button>
        {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
      </div>
    </form>
  );
}

/** Reserva de la sala para un cliente con oficina en la sede. */
function FormularioReserva({
  salaId,
  reservas,
  titulares,
  hoy,
  ahora,
  fecha,
  onFecha,
  motivoSinSucursal,
}: {
  salaId: string;
  reservas: readonly ReservaDeSala[];
  titulares: readonly OpcionSelector[];
  hoy: FechaISO;
  ahora: MomentoISO;
  fecha: FechaISO;
  onFecha: (fecha: FechaISO) => void;
  motivoSinSucursal?: string;
}) {
  const [clienteId, setClienteId] = useState<string | undefined>(undefined);
  const [inicio, setInicio] = useState(HORAS_DE_INICIO[0]);
  const [fin, setFin] = useState(HORAS_DE_FIN[0]);
  const reservar = useMutacion({
    ejecutar: (cliente: string) =>
      reservarSala({
        espacioId: salaId,
        clienteId: cliente,
        fecha,
        horaInicio: inicio,
        horaFin: fin,
      }),
    exito: (reserva) =>
      `Sala reservada el ${formatFecha(reserva.fecha)} de ${textoDeHora(reserva.horaInicio)} a ${textoDeHora(reserva.horaFin)}.`,
  });
  const motivo =
    motivoSinSucursal ??
    (clienteId ? undefined : "Elige el cliente.") ??
    puedeReservar(reservas, salaId, fecha, inicio, fin, ahora) ??
    undefined;
  const idMotivo = `motivo-reservar-${salaId}`;
  return (
    <form
      className="grid gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (clienteId) void reservar.ejecutar(clienteId);
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`reserva-cliente-${salaId}`}>Cliente</Label>
        <SelectorBuscable
          id={`reserva-cliente-${salaId}`}
          opciones={titulares}
          valor={clienteId}
          onChange={setClienteId}
          marcador="Buscar cliente"
          vacio="Ningún cliente tiene contrato de oficina vigente en esta sede."
        />
        <p className="text-xs text-texto-terciario">
          Solo clientes con contrato de oficina vigente en esta sede.
        </p>
      </div>
      <ListaDesplegable
        id={`reserva-dia-${salaId}`}
        etiqueta="Día"
        opciones={diasParaReservar(hoy).map((dia) => ({
          valor: dia,
          etiqueta: formatFechaLarga(dia),
        }))}
        valor={fecha}
        onChange={onFecha}
      />
      <div className="grid grid-cols-2 gap-3">
        <ListaDesplegable
          id={`reserva-inicio-${salaId}`}
          etiqueta="Desde"
          opciones={HORAS_DE_INICIO.map((hora) => ({
            valor: hora,
            etiqueta: textoDeHora(hora),
          }))}
          valor={inicio}
          onChange={setInicio}
        />
        <ListaDesplegable
          id={`reserva-fin-${salaId}`}
          etiqueta="Hasta"
          opciones={HORAS_DE_FIN.map((hora) => ({
            valor: hora,
            etiqueta: textoDeHora(hora),
          }))}
          valor={fin}
          onChange={setFin}
        />
      </div>
      <div className="flex flex-col items-start gap-1">
        <Button
          type="submit"
          disabled={motivo !== undefined || reservar.pendiente}
          aria-describedby={motivo ? idMotivo : undefined}
        >
          {reservar.pendiente ? "Reservando…" : "Reservar sala"}
        </Button>
        {motivo ? <MotivoDeshabilitado id={idMotivo} motivo={motivo} /> : null}
      </div>
    </form>
  );
}

/**
 * Detalle de un espacio del plano: fotos, datos, servicios y tarifa; en una
 * oficina, su apartado o su contrato y «Apartar para prospecto» o «Liberar»;
 * en una sala, sus franjas del día y la reserva para un cliente de la sede.
 */
export function PanelEspacio({
  lugar,
  onCerrar,
  ubicacion,
  tarifa,
  contrato,
  apartado,
  nombreDeCliente,
  reservas,
  titulares,
  hoy,
  ahora,
  motivoSinSucursal,
}: {
  lugar: LugarDelPlano | undefined;
  onCerrar: () => void;
  ubicacion: string;
  tarifa?: TarifaDeEspacio;
  contrato?: ContratoDeOficina;
  apartado?: ApartadoDeOficina;
  nombreDeCliente: (clienteId: string) => string;
  reservas: readonly ReservaDeSala[];
  titulares: readonly OpcionSelector[];
  hoy: FechaISO;
  ahora: MomentoISO;
  motivoSinSucursal?: string;
}) {
  const [fecha, setFecha] = useState(hoy);
  const liberar = useMutacion({
    ejecutar: (apartadoId: string) => liberarApartado(apartadoId),
    exito: "Apartado liberado.",
  });
  if (!lugar) {
    return (
      <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="Espacio" secciones={[]} />
    );
  }
  const { espacio } = lugar;
  const { tono, etiqueta } = estadoDelLugar(lugar);

  const datos = (
    <dl>
      <Dato etiqueta="Tipo">{ETIQUETA_TIPO_DE_ESPACIO[espacio.tipo]}</Dato>
      <Dato etiqueta="Capacidad">
        {formatCantidad(espacio.capacidad, "persona", "personas")}
      </Dato>
      <Dato etiqueta="Superficie">{`${formatNumero(espacio.superficieM2)} m²`}</Dato>
      <Dato etiqueta="Tarifa">
        {tarifa ? textoDeTarifa(tarifa) : "Sin tarifa en la sede"}
      </Dato>
    </dl>
  );
  const servicios =
    espacio.servicios.length > 0 ? (
      <ul className="flex flex-wrap gap-1.5">
        {espacio.servicios.map((servicio) => (
          <li
            key={servicio}
            className="rounded-full border border-borde bg-superficie-hundida px-2 py-0.5 text-xs"
          >
            {servicio}
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-texto-secundario">Sin servicios incluidos.</p>
    );

  const secciones: { titulo: string; contenido: ReactNode }[] = [
    {
      titulo: "Fotos",
      contenido: <GaleriaEvidencia adjuntos={espacio.fotos} vacio="Sin fotos." />,
    },
    { titulo: "Datos", contenido: datos },
    { titulo: "Servicios incluidos", contenido: servicios },
  ];

  if (lugar.tipo === "SALA") {
    const delDia = reservas
      .filter(
        (r) =>
          r.espacioId === espacio.id && r.fecha === fecha && r.estado !== "CANCELADA",
      )
      .toSorted((a, b) => a.horaInicio - b.horaInicio);
    secciones.push(
      {
        titulo: `Disponibilidad del ${formatFecha(fecha)}`,
        contenido: (
          <div className="space-y-2">
            <p className="font-medium">
              {textoDeFranjas(franjasLibres(reservas, espacio.id, fecha))}
            </p>
            {delDia.length > 0 ? (
              <ul className="space-y-1 text-texto-secundario">
                {delDia.map((reserva) => (
                  <li key={reserva.id} className="tabular-nums">
                    {`${textoDeHora(reserva.horaInicio)}–${textoDeHora(reserva.horaFin)} · ${nombreDeCliente(reserva.clienteId)}`}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ),
      },
      {
        titulo: "Reservar",
        contenido: (
          <SoloConPermiso
            permiso={PERMISO_RESERVAR}
            alterno={<p className="text-texto-secundario">Tu rol no reserva salas.</p>}
          >
            <FormularioReserva
              key={espacio.id}
              salaId={espacio.id}
              reservas={reservas}
              titulares={titulares}
              hoy={hoy}
              ahora={ahora}
              fecha={fecha}
              onFecha={setFecha}
              motivoSinSucursal={motivoSinSucursal}
            />
          </SoloConPermiso>
        ),
      },
    );
  } else if (lugar.estado === "RENTADA" && contrato) {
    secciones.push({
      titulo: "Contrato",
      contenido: (
        <dl>
          <Dato etiqueta="Folio">{contrato.folio}</Dato>
          <Dato etiqueta="Cliente">{nombreDeCliente(contrato.clienteId)}</Dato>
          <Dato etiqueta="Vigencia">
            {`${formatFecha(contrato.inicio)} al ${formatFecha(contrato.fin)}`}
          </Dato>
        </dl>
      ),
    });
  } else if (lugar.estado === "APARTADA" && apartado) {
    const idMotivo = `motivo-liberar-${apartado.id}`;
    secciones.push({
      titulo: "Apartado",
      contenido: (
        <div className="space-y-3">
          <dl>
            <Dato etiqueta="Prospecto">{apartado.prospecto.nombre}</Dato>
            {apartado.prospecto.contacto ? (
              <Dato etiqueta="Contacto">{apartado.prospecto.contacto}</Dato>
            ) : null}
            <Dato etiqueta="Vence">{formatMomento(apartado.venceEl)}</Dato>
          </dl>
          <SoloConPermiso permiso={PERMISO_APARTAR}>
            <div className="flex flex-col items-start gap-1">
              <Button
                variant="outline"
                disabled={motivoSinSucursal !== undefined || liberar.pendiente}
                aria-describedby={motivoSinSucursal ? idMotivo : undefined}
                onClick={() => void liberar.ejecutar(apartado.id)}
              >
                {liberar.pendiente ? "Liberando…" : "Liberar"}
              </Button>
              {motivoSinSucursal ? (
                <MotivoDeshabilitado id={idMotivo} motivo={motivoSinSucursal} />
              ) : null}
            </div>
          </SoloConPermiso>
        </div>
      ),
    });
  } else {
    secciones.push({
      titulo: "Apartar",
      contenido: (
        <SoloConPermiso
          permiso={PERMISO_APARTAR}
          alterno={<p className="text-texto-secundario">Tu rol no aparta oficinas.</p>}
        >
          <FormularioApartado
            key={espacio.id}
            espacioId={espacio.id}
            motivoSinSucursal={motivoSinSucursal}
          />
        </SoloConPermiso>
      ),
    });
  }

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={espacio.nombre}
      subtitulo={ubicacion}
      estado={<StatusChip tono={tono} etiqueta={etiqueta} />}
      secciones={secciones}
    />
  );
}
