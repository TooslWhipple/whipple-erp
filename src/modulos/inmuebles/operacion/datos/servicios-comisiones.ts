import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type EntidadDeSucursal, type FechaISO } from "@/nucleo/tipos";

import { repoCotizaciones } from "../../comercializacion/datos/repositorios";
import { repoContratos } from "../../datos/repositorios";
import { ORIGENES_DE_PROSPECTO } from "../dominio/campanas";
import {
  ESQUEMA_INICIAL_DE_COMISIONES,
  comisionesDeFirma,
  esquemaDe,
  filaDeEsquema,
  type ReglasDeComisiones,
} from "../dominio/comisiones";
import type { Campana, Comision, EsquemaDeComisiones } from "../dominio/tipos";
import { repoCampanas, repoComisiones, repoEsquemasDeComisiones } from "./repositorios";

/*
 * Comisiones del equipo comercial y campañas (decisiones 13 a 15 del sub-plan
 * 12). Las comisiones se generan al firmar un contrato con cotización; el
 * esquema es una fila por sucursal que edita el gerente comercial.
 */

const MENSAJE_SIN_SUCURSAL = "Elige una sucursal";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(`${MENSAJE_SIN_SUCURSAL} para continuar.`);
  }
  return sucursalActivaId;
}

/**
 * Las comisiones de un contrato firmado (decisión 14), con el esquema de su
 * sucursal. Solo con cotización, vendedor del equipo comercial y sin ser una
 * renovación. Idempotente por (contrato, concepto, usuario). Calcula todo
 * antes de escribir y, si una creación falla, borra las que ya creó.
 */
export async function generarComisionesDeContrato(
  contratoId: string,
): Promise<Comision[]> {
  const contrato = (await repoContratos.listarTodas()).find((c) => c.id === contratoId);
  if (!contrato) throw new ErrorDeNegocio("No se encontró el contrato.");
  const cotizacion =
    contrato.cotizacionId === undefined
      ? undefined
      : (await repoCotizaciones.listarTodas()).find(
          (c) => c.id === contrato.cotizacionId,
        );
  const vendedores = new Set(
    (await repoUsuarios.listarTodas())
      .filter((usuario) => usuario.esVendedor)
      .map((usuario) => usuario.id),
  );
  const calculadas = comisionesDeFirma(
    contrato,
    cotizacion,
    (usuarioId) => vendedores.has(usuarioId),
    await repoAutorizaciones.listarTodas(),
    esquemaDe(await repoEsquemasDeComisiones.listarTodas(), contrato.sucursalId),
  );
  const existentes = (await repoComisiones.listarTodas()).filter(
    (comision) => comision.contratoId === contrato.id,
  );
  const nuevas = calculadas.filter(
    (calculada) =>
      !existentes.some(
        (existente) =>
          existente.concepto === calculada.concepto &&
          existente.usuarioId === calculada.usuarioId,
      ),
  );
  const generadaEl = contextoDatos().hoy;

  return conContextoDatos({ sucursalActivaId: contrato.sucursalId }, async () => {
    const creadas: Comision[] = [];
    try {
      for (const comision of nuevas) {
        creadas.push(await repoComisiones.crear({ ...comision, generadaEl }));
      }
    } catch (error) {
      for (const creada of creadas) await repoComisiones.eliminar(creada.id);
      throw error;
    }
    return creadas;
  });
}

/** El esquema de la sucursal activa (decisión 13); si aún no tiene fila, la crea con el inicial. */
export async function esquemaDeComisiones(): Promise<EsquemaDeComisiones> {
  const fila = filaDeEsquema(await repoEsquemasDeComisiones.listar(), sucursalActiva());
  return (
    fila ??
    repoEsquemasDeComisiones.crear({
      ...ESQUEMA_INICIAL_DE_COMISIONES,
      mandosMedios: [...ESQUEMA_INICIAL_DE_COMISIONES.mandosMedios],
    })
  );
}

function exigirPorcentaje(valor: number, que: string): void {
  if (!Number.isFinite(valor) || valor < 0 || valor > 100) {
    throw new ErrorDeNegocio(`${que} va de 0 a 100%.`);
  }
}

/**
 * Guarda el esquema de la sucursal activa. Los porcentajes van de 0 a 100 y al
 * menos uno debe ser mayor que cero; los mandos medios deben ser usuarios. Las
 * comisiones ya generadas no cambian: son una foto fija.
 */
export async function guardarEsquemaDeComisiones(
  cambios: ReglasDeComisiones,
): Promise<EsquemaDeComisiones> {
  sucursalActiva();
  exigirPorcentaje(cambios.asesorPct, "El porcentaje del asesor");
  exigirPorcentaje(cambios.bonoSinExcepcionPct, "El bono sin excepción");
  exigirPorcentaje(cambios.mandoMedioPct, "El porcentaje del mando medio");
  if (cambios.asesorPct + cambios.bonoSinExcepcionPct + cambios.mandoMedioPct <= 0) {
    throw new ErrorDeNegocio("Captura al menos un porcentaje mayor que cero.");
  }
  const usuarios = new Set((await repoUsuarios.listarTodas()).map((u) => u.id));
  const mandosMedios = [...new Set(cambios.mandosMedios)];
  if (mandosMedios.some((id) => !usuarios.has(id))) {
    throw new ErrorDeNegocio("Un mando medio elegido ya no existe.");
  }
  const actual = await esquemaDeComisiones();
  return repoEsquemasDeComisiones.actualizar(actual.id, {
    asesorPct: cambios.asesorPct,
    bonoSinExcepcionPct: cambios.bonoSinExcepcionPct,
    mandoMedioPct: cambios.mandoMedioPct,
    mandosMedios,
  });
}

/** Marca pagada una comisión pendiente, en una fecha que no sea anterior a cuando se generó. */
export async function marcarComisionPagada(
  comisionId: string,
  fecha: FechaISO,
): Promise<Comision> {
  const comision = (await repoComisiones.listarTodas()).find((c) => c.id === comisionId);
  if (!comision) throw new ErrorDeNegocio("No se encontró la comisión.");
  if (comision.pagadaEl !== undefined) {
    throw new ErrorDeNegocio("La comisión ya está pagada.");
  }
  if (!fecha) throw new ErrorDeNegocio("Elige la fecha de pago.");
  if (fecha < comision.generadaEl) {
    throw new ErrorDeNegocio(
      "La fecha de pago no puede ser anterior a la de generación.",
    );
  }
  return conContextoDatos({ sucursalActivaId: comision.sucursalId }, () =>
    repoComisiones.actualizar(comision.id, { pagadaEl: fecha }),
  );
}

/**
 * Da de alta (sin `id`) o edita una campaña de la sucursal activa: nombre,
 * canal de la lista, inicio, fin no anterior al inicio e inversión no negativa.
 */
export async function guardarCampana(
  entrada: Omit<Campana, keyof EntidadDeSucursal>,
  id?: string,
): Promise<Campana> {
  const nombre = entrada.nombre.trim();
  if (!nombre) throw new ErrorDeNegocio("Escribe el nombre de la campaña.");
  if (!ORIGENES_DE_PROSPECTO.includes(entrada.canal)) {
    throw new ErrorDeNegocio("Elige el canal de la campaña.");
  }
  if (!entrada.inicio) throw new ErrorDeNegocio("Elige el inicio de la campaña.");
  if (entrada.fin !== undefined && entrada.fin < entrada.inicio) {
    throw new ErrorDeNegocio("El fin de la campaña no puede ser anterior a su inicio.");
  }
  if (!Number.isFinite(entrada.inversion) || entrada.inversion < 0) {
    throw new ErrorDeNegocio("La inversión no puede ser negativa.");
  }
  const datos = { ...entrada, nombre };
  if (id === undefined) {
    sucursalActiva();
    return repoCampanas.crear(datos);
  }
  const actual = (await repoCampanas.listarTodas()).find((c) => c.id === id);
  if (!actual) throw new ErrorDeNegocio("No se encontró la campaña.");
  // `fin` va siempre, aunque sea indefinido: así quitarlo deja la campaña abierta.
  return conContextoDatos({ sucursalActivaId: actual.sucursalId }, () =>
    repoCampanas.actualizar(id, { ...datos, fin: entrada.fin }),
  );
}
