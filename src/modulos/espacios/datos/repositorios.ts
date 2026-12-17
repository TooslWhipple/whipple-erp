import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import { ETIQUETA_TIPO_DE_ESPACIO } from "../dominio/oficinas";
import { textoDeHora } from "../dominio/salas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  ReservaDeSala,
  SedeDeEspacios,
  TarifaDeEspacio,
  VisitaDeRecepcion,
} from "../dominio/tipos";
import {
  semillaApartados,
  semillaContratosDeOficina,
  semillaEspacios,
  semillaReservasDeSala,
  semillaSedesDeEspacios,
  semillaTarifas,
  semillaVisitas,
} from "./semillas";

/* Las siete colecciones de espacios: todas de sucursal (decisión 25). */

export const repoSedesDeEspacios: Repositorio<SedeDeEspacios> =
  crearRepositorio<SedeDeEspacios>({
    coleccion: "espacios.sedes",
    etiqueta: "Sedes de espacios",
    prefijoId: "sed",
    porSucursal: true,
    semilla: semillaSedesDeEspacios,
    describir: (sede) => `${sede.nombre} · ${sede.ciudad}`,
  });

export const repoEspacios: Repositorio<Espacio> = crearRepositorio<Espacio>({
  coleccion: "espacios.espacios",
  etiqueta: "Espacios",
  prefijoId: "esp",
  porSucursal: true,
  semilla: semillaEspacios,
  describir: (espacio) => `${espacio.nombre} · ${ETIQUETA_TIPO_DE_ESPACIO[espacio.tipo]}`,
});

export const repoTarifas: Repositorio<TarifaDeEspacio> =
  crearRepositorio<TarifaDeEspacio>({
    coleccion: "espacios.tarifas",
    etiqueta: "Tarifas de espacios",
    prefijoId: "tar",
    porSucursal: true,
    semilla: semillaTarifas,
    describir: (tarifa) =>
      `${ETIQUETA_TIPO_DE_ESPACIO[tarifa.tipo]} · ${formatMoneda(tarifa.monto)}`,
  });

export const repoApartados: Repositorio<ApartadoDeOficina> =
  crearRepositorio<ApartadoDeOficina>({
    coleccion: "espacios.apartados",
    etiqueta: "Apartados de oficinas",
    prefijoId: "apo",
    porSucursal: true,
    semilla: semillaApartados,
    describir: (apartado) => `Apartado para ${apartado.prospecto.nombre}`,
  });

export const repoContratosDeOficina: Repositorio<ContratoDeOficina> =
  crearRepositorio<ContratoDeOficina>({
    coleccion: "espacios.contratos",
    etiqueta: "Contratos de oficina",
    prefijoId: "cof",
    porSucursal: true,
    semilla: semillaContratosDeOficina,
    describir: (contrato) => contrato.folio,
  });

export const repoReservasDeSala: Repositorio<ReservaDeSala> =
  crearRepositorio<ReservaDeSala>({
    coleccion: "espacios.reservas",
    etiqueta: "Reservas de sala",
    prefijoId: "rsv",
    porSucursal: true,
    semilla: semillaReservasDeSala,
    describir: (reserva) =>
      `${reserva.fecha} · ${textoDeHora(reserva.horaInicio)}–${textoDeHora(reserva.horaFin)}`,
  });

export const repoVisitas: Repositorio<VisitaDeRecepcion> =
  crearRepositorio<VisitaDeRecepcion>({
    coleccion: "espacios.visitas",
    etiqueta: "Visitas de recepción",
    prefijoId: "vis",
    porSucursal: true,
    semilla: semillaVisitas,
    describir: (visita) => `${visita.nombre} · ${visita.anfitrion}`,
  });
