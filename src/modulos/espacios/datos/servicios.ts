import { repoClientes } from "@/modulos/catalogos";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { sumarHoras } from "@/modulos/inmuebles";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { sumarMeses } from "@/nucleo/fechas";
import { ErrorDeNegocio, type EntidadDeSucursal, type FechaISO } from "@/nucleo/tipos";

import {
  DEPOSITO_MAXIMO_MESES,
  HORAS_DE_APARTADO,
  MENSAJE_DEPOSITO,
  MENSAJE_PLAZO,
  PLAZO_MAXIMO_MESES,
  PLAZO_MINIMO_MESES,
  apartadoVigente,
  apartadoVigenteDe,
  contratoVigenteDeOficina,
  esSala,
  estadoDeOficina,
  lugaresLibres,
  motivoSinTarifa,
  problemasDePublicacion,
  siguienteFolioDeContrato,
  tarifaDe,
} from "../dominio/oficinas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  SedeDeEspacios,
  TarifaDeEspacio,
} from "../dominio/tipos";
import {
  repoApartados,
  repoContratosDeOficina,
  repoEspacios,
  repoSedesDeEspacios,
  repoTarifas,
} from "./repositorios";

/*
 * Servicios del plano, el alta y el contrato de oficina (decisiones 2 a 7 del
 * sub-plan 12b). Operan en la sucursal activa: la sede de otra sucursal no se
 * ve ni se escribe (decisión 25). No consultan permisos: los aplica la
 * pantalla.
 */

/** Lo que captura el alta de un espacio: el estado lo deciden guardar y publicar. */
export type EntradaDeEspacio = Omit<Espacio, keyof EntidadDeSucursal | "estado">;

export interface EntradaDeContratoDeOficina {
  espacioId: string;
  clienteId: string;
  inicio: FechaISO;
  plazoMeses: number;
  depositoMeses: number;
}

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar los espacios.";

function exigirSucursal(): void {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
}

async function sedeVisible(sedeId: string): Promise<SedeDeEspacios> {
  const sede = await repoSedesDeEspacios.obtener(sedeId);
  if (!sede) throw new ErrorDeNegocio("No se encontró la sede en esta sucursal.");
  return sede;
}

async function espacioVisible(espacioId: string): Promise<Espacio> {
  const espacio = await repoEspacios.obtener(espacioId);
  if (!espacio) throw new ErrorDeNegocio("No se encontró el espacio en esta sucursal.");
  return espacio;
}

async function oficinaVisible(espacioId: string): Promise<Espacio> {
  const espacio = await espacioVisible(espacioId);
  if (esSala(espacio.tipo)) {
    throw new ErrorDeNegocio("Una sala de juntas no se aparta ni se renta: se reserva.");
  }
  return espacio;
}

async function tarifaDelEspacio(
  espacio: Pick<Espacio, "sedeId" | "tipo">,
): Promise<TarifaDeEspacio | undefined> {
  return tarifaDe(await repoTarifas.listarTodas(), espacio.sedeId, espacio.tipo);
}

/** Rechaza con todos los motivos de `problemasDePublicacion`. */
async function exigirPublicable(
  espacio: Omit<Espacio, keyof EntidadDeSucursal>,
): Promise<void> {
  const problemas = problemasDePublicacion(espacio, await tarifaDelEspacio(espacio));
  if (problemas.length > 0) {
    throw new ErrorDeNegocio(`No se puede publicar: ${problemas.join(" ")}`);
  }
}

async function eventoDeEstado(
  coleccion: string,
  etiqueta: string,
  entidadId: string,
  descripcion: string,
): Promise<void> {
  await registrarEvento({
    accion: "ESTADO",
    coleccion,
    etiqueta,
    entidadId,
    descripcion,
  });
}

/**
 * Guarda un espacio. Uno nuevo nace como borrador y exige solo sede, piso,
 * lugar libre y nombre. Editar un publicado lo conserva publicado y vuelve a
 * exigir lo de `problemasDePublicacion`; con contrato vigente no cambian sede,
 * piso, lugar ni tipo.
 */
export async function guardarEspacio(
  entrada: EntradaDeEspacio,
  id?: string,
): Promise<Espacio> {
  exigirSucursal();
  const nombre = entrada.nombre.trim();
  if (!nombre) throw new ErrorDeNegocio("Escribe el nombre o número del espacio.");
  const sede = await sedeVisible(entrada.sedeId);
  const piso = sede.pisos.find((p) => p.id === entrada.pisoId);
  if (!piso) throw new ErrorDeNegocio("El piso no es de la sede elegida.");
  if (!piso.lugares.some((lugar) => lugar.id === entrada.lugarId)) {
    throw new ErrorDeNegocio("El lugar no es del piso elegido.");
  }
  const todos = await repoEspacios.listarTodas();
  if (!lugaresLibres(piso, todos, id).some((lugar) => lugar.id === entrada.lugarId)) {
    throw new ErrorDeNegocio("Ese lugar del plano ya lo ocupa otro espacio.");
  }
  const datos: EntradaDeEspacio = {
    ...entrada,
    nombre,
    servicios: [...new Set(entrada.servicios.map((s) => s.trim()).filter(Boolean))],
  };

  if (id === undefined) {
    return repoEspacios.crear({
      ...datos,
      sucursalId: sede.sucursalId,
      estado: "BORRADOR",
    });
  }

  const actual = await espacioVisible(id);
  const contrato = contratoVigenteDeOficina(
    id,
    await repoContratosDeOficina.listarTodas(),
    contextoDatos().hoy,
  );
  if (
    contrato &&
    (datos.sedeId !== actual.sedeId ||
      datos.pisoId !== actual.pisoId ||
      datos.lugarId !== actual.lugarId ||
      datos.tipo !== actual.tipo)
  ) {
    throw new ErrorDeNegocio(
      `La oficina tiene el contrato ${contrato.folio} vigente: no cambian su sede, piso, lugar ni tipo.`,
    );
  }
  if (actual.estado === "PUBLICADO") {
    await exigirPublicable({ ...datos, estado: actual.estado });
  }
  return repoEspacios.actualizar(id, { ...datos, sucursalId: sede.sucursalId });
}

/**
 * Cambia las fotos de un espacio guardado al momento de subir o quitar una,
 * para que la ficha nunca apunte a un archivo borrado. Un publicado conserva
 * al menos una foto.
 */
export async function actualizarFotosDeEspacio(
  espacioId: string,
  fotos: readonly ArchivoAdjunto[],
): Promise<Espacio> {
  exigirSucursal();
  const espacio = await espacioVisible(espacioId);
  if (espacio.estado === "PUBLICADO" && fotos.length === 0) {
    throw new ErrorDeNegocio("Un espacio publicado necesita al menos una foto.");
  }
  return repoEspacios.actualizar(espacioId, { fotos: [...fotos] });
}

/** Publica un espacio si cumple `problemasDePublicacion`; si no, da todos los motivos. */
export async function publicarEspacio(id: string): Promise<Espacio> {
  exigirSucursal();
  const espacio = await espacioVisible(id);
  await exigirPublicable(espacio);
  const publicado = await repoEspacios.actualizar(id, { estado: "PUBLICADO" });
  await eventoDeEstado(
    repoEspacios.coleccion,
    "Espacios",
    id,
    `${espacio.nombre}: publicado`,
  );
  return publicado;
}

/**
 * Aparta una oficina publicada y libre a nombre de un prospecto por
 * `HORAS_DE_APARTADO` horas. Una sala, una rentada o una ya apartada no.
 */
export async function apartarOficina(
  espacioId: string,
  prospecto: ApartadoDeOficina["prospecto"],
): Promise<ApartadoDeOficina> {
  exigirSucursal();
  const nombre = prospecto.nombre.trim();
  if (!nombre) throw new ErrorDeNegocio("Escribe el nombre del prospecto.");
  const espacio = await oficinaVisible(espacioId);
  if (espacio.estado !== "PUBLICADO") {
    throw new ErrorDeNegocio("Publica la oficina antes de apartarla.");
  }
  const { hoy, ahora } = contextoDatos();
  const estado = estadoDeOficina(
    espacioId,
    await repoContratosDeOficina.listarTodas(),
    await repoApartados.listarTodas(),
    hoy,
    ahora,
  );
  if (estado === "RENTADA") throw new ErrorDeNegocio(`${espacio.nombre} está rentada.`);
  if (estado === "APARTADA")
    throw new ErrorDeNegocio(`${espacio.nombre} ya está apartada.`);
  const contacto = prospecto.contacto?.trim();
  return repoApartados.crear({
    sucursalId: espacio.sucursalId,
    espacioId,
    prospecto: { nombre, ...(contacto ? { contacto } : {}) },
    apartadoEl: ahora,
    venceEl: sumarHoras(ahora, HORAS_DE_APARTADO),
  });
}

/** Libera a mano un apartado que sigue vigente. */
export async function liberarApartado(apartadoId: string): Promise<ApartadoDeOficina> {
  exigirSucursal();
  const apartado = await repoApartados.obtener(apartadoId);
  if (!apartado) throw new ErrorDeNegocio("No se encontró el apartado en esta sucursal.");
  const { ahora } = contextoDatos();
  if (!apartadoVigente(apartado, ahora)) {
    throw new ErrorDeNegocio("El apartado ya no está vigente.");
  }
  return repoApartados.actualizar(apartadoId, { liberadoEl: ahora });
}

/**
 * Genera y firma el contrato de una oficina publicada sin contrato vigente
 * (decisión 7): con un cliente del catálogo, un inicio desde hoy y un plazo de
 * 6 a 36 meses. La renta sale de la tarifa de la sede y el tipo. Si la oficina
 * estaba apartada, el apartado se libera solo.
 */
export async function generarContratoDeOficina(
  entrada: EntradaDeContratoDeOficina,
): Promise<ContratoDeOficina> {
  exigirSucursal();
  const { hoy, ahora } = contextoDatos();
  const espacio = await oficinaVisible(entrada.espacioId);
  if (espacio.estado !== "PUBLICADO") {
    throw new ErrorDeNegocio("Publica la oficina antes de rentarla.");
  }
  const contratos = await repoContratosDeOficina.listarTodas();
  const vigente = contratoVigenteDeOficina(espacio.id, contratos, hoy);
  if (vigente) {
    throw new ErrorDeNegocio(
      `${espacio.nombre} ya tiene el contrato ${vigente.folio} vigente.`,
    );
  }
  if (entrada.inicio < hoy) {
    throw new ErrorDeNegocio("El contrato no puede empezar antes de hoy.");
  }
  const { plazoMeses, depositoMeses } = entrada;
  if (
    !Number.isInteger(plazoMeses) ||
    plazoMeses < PLAZO_MINIMO_MESES ||
    plazoMeses > PLAZO_MAXIMO_MESES
  ) {
    throw new ErrorDeNegocio(MENSAJE_PLAZO);
  }
  if (
    !Number.isInteger(depositoMeses) ||
    depositoMeses < 0 ||
    depositoMeses > DEPOSITO_MAXIMO_MESES
  ) {
    throw new ErrorDeNegocio(MENSAJE_DEPOSITO);
  }
  if (!(await repoClientes.obtener(entrada.clienteId))) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  const tarifa = await tarifaDelEspacio(espacio);
  if (!tarifa) throw new ErrorDeNegocio(motivoSinTarifa(espacio.tipo));

  const apartado = apartadoVigenteDe(
    espacio.id,
    await repoApartados.listarTodas(),
    ahora,
  );
  if (apartado) await repoApartados.actualizar(apartado.id, { liberadoEl: ahora });

  return repoContratosDeOficina.crear({
    sucursalId: espacio.sucursalId,
    folio: siguienteFolioDeContrato(
      contratos.map((contrato) => contrato.folio),
      hoy,
    ),
    espacioId: espacio.id,
    clienteId: entrada.clienteId,
    inicio: entrada.inicio,
    fin: sumarMeses(entrada.inicio, plazoMeses),
    rentaMensual: tarifa.monto,
    depositoMeses,
    estado: "VIGENTE",
  });
}

/** Termina un contrato vigente: la oficina queda libre y ya no emite mensualidades. */
export async function terminarContratoDeOficina(
  contratoId: string,
): Promise<ContratoDeOficina> {
  exigirSucursal();
  const contrato = await repoContratosDeOficina.obtener(contratoId);
  if (!contrato) throw new ErrorDeNegocio("No se encontró el contrato en esta sucursal.");
  if (contrato.estado !== "VIGENTE") {
    throw new ErrorDeNegocio(`El contrato ${contrato.folio} ya está terminado.`);
  }
  const terminado = await repoContratosDeOficina.actualizar(contratoId, {
    estado: "TERMINADO",
    terminadoEl: contextoDatos().hoy,
  });
  await eventoDeEstado(
    repoContratosDeOficina.coleccion,
    "Contratos de oficina",
    contratoId,
    `${contrato.folio}: terminado`,
  );
  return terminado;
}
