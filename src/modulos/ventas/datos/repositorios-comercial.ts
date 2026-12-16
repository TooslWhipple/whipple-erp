import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_EVENTO_DE_AVISO,
  type AvisoWhatsapp,
  type PlantillaDeAviso,
} from "../dominio/avisos";
import type { ContactoDeCliente } from "../dominio/contactos";
import { ETIQUETA_ACTIVIDAD } from "../dominio/prospectos";
import {
  semillaAvisos,
  semillaContactosDeCliente,
  semillaPlantillasDeAviso,
} from "./semillas-comercial";

/*
 * Datos comerciales del sub-plan 08 del catálogo 88: contactos con el
 * cliente, avisos por WhatsApp, sus plantillas y las actividades de la agenda
 * marcadas como hechas. En archivo propio: no se editan los repositorios de
 * ventas que ya existían.
 */

/** Una actividad de la agenda que un usuario marcó como hecha un día. */
export interface ActividadHecha extends Entidad {
  clave: string;
  fecha: FechaISO;
  usuarioId: string;
}

/** Avisos que se conservan: los más recientes. */
const MAXIMO_AVISOS = 300;

export const repoContactosDeCliente: Repositorio<ContactoDeCliente> =
  crearRepositorio<ContactoDeCliente>({
    coleccion: "ventas.contactos",
    etiqueta: "Contactos con clientes",
    prefijoId: "con",
    semilla: semillaContactosDeCliente,
    describir: (contacto) =>
      `${ETIQUETA_ACTIVIDAD[contacto.tipo]} con ${contacto.clienteId} el ${contacto.fecha}`,
  });

export const repoAvisos: Repositorio<AvisoWhatsapp> = crearRepositorio<AvisoWhatsapp>({
  coleccion: "ventas.avisos",
  etiqueta: "Avisos por WhatsApp",
  prefijoId: "avi",
  porSucursal: true,
  maximoFilas: MAXIMO_AVISOS,
  semilla: semillaAvisos,
  describir: (aviso) =>
    `${ETIQUETA_EVENTO_DE_AVISO[aviso.evento]} para ${aviso.destinatario}${
      aviso.origen.folio ? ` (${aviso.origen.folio})` : ""
    }`,
});

export const repoPlantillasDeAviso: Repositorio<PlantillaDeAviso> =
  crearRepositorio<PlantillaDeAviso>({
    coleccion: "ventas.plantillasAviso",
    etiqueta: "Plantillas de avisos",
    prefijoId: "pla",
    esencial: true,
    semilla: semillaPlantillasDeAviso,
    describir: (plantilla) => plantilla.nombre,
  });

export const repoActividadesHechas: Repositorio<ActividadHecha> =
  crearRepositorio<ActividadHecha>({
    coleccion: "ventas.agendaHechas",
    etiqueta: "Actividades hechas de la agenda",
    prefijoId: "hec",
    semilla: () => [],
    describir: (hecha) => `${hecha.clave} hecha el ${hecha.fecha}`,
  });
