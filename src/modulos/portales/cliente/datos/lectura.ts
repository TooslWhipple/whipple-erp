import { repoClientes } from "@/modulos/catalogos";
import {
  repoContratosDeOficina,
  repoEspacios,
  repoReservasDeSala,
  repoSedesDeEspacios,
} from "@/modulos/espacios";
import {
  estadoDeCuentaDeCliente,
  repoCuentasPorCobrar,
  repoLigasDePago,
  repoPagos,
} from "@/modulos/finanzas";
import {
  rentasDeCliente,
  repoCasosDeServicio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "@/modulos/inmuebles";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { casosDelCliente } from "../dominio/casos";
import {
  localesDelCliente,
  oficinasDelCliente,
  sedesDelCliente,
} from "../dominio/inmuebles";
import { filasDeRenta } from "../dominio/rentas";
import type { DatosDelPortalCliente, OpcionesDelPortalCliente } from "../dominio/tipos";
import { salasReservables } from "../salas/agregados";

/*
 * Lectura del portal del cliente (decisión 16 del sub-plan 12b): todo con
 * `listarTodas`, porque los locales, oficinas y rentas del cliente pueden
 * vivir en otra sucursal que la de su usuario, y recortado al cliente antes de
 * llegar a las pantallas. Una solución apagada ni se lee: sus campos llegan
 * vacíos.
 */

const NINGUNO = Promise.resolve([]);

export async function leerDatosDelPortalCliente(
  clienteId: string,
  hoy: FechaISO,
  opciones: OpcionesDelPortalCliente,
): Promise<DatosDelPortalCliente> {
  const cliente = await repoClientes.obtener(clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("Tu cliente ya no está en el catálogo de la empresa.");
  }
  const conEspacios = opciones.oficinas || opciones.salas;
  const [locales, contratos, plazas, espacios, contratosDeOficina, sedes] =
    await Promise.all([
      opciones.locales ? repoLocales.listarTodas() : NINGUNO,
      opciones.locales ? repoContratos.listarTodas() : NINGUNO,
      opciones.locales ? repoPlazas.listarTodas() : NINGUNO,
      conEspacios ? repoEspacios.listarTodas() : NINGUNO,
      conEspacios ? repoContratosDeOficina.listarTodas() : NINGUNO,
      conEspacios ? repoSedesDeEspacios.listarTodas() : NINGUNO,
    ]);
  const [rentas, ligas, cuentas, pagos, casos, reservas] = await Promise.all([
    opciones.rentas ? rentasDeCliente(clienteId) : NINGUNO,
    opciones.rentas && opciones.pagos ? repoLigasDePago.listarTodas() : NINGUNO,
    opciones.estadoDeCuenta ? repoCuentasPorCobrar.listarTodas() : NINGUNO,
    opciones.estadoDeCuenta ? repoPagos.listarTodas() : NINGUNO,
    opciones.casos ? repoCasosDeServicio.listarTodas() : NINGUNO,
    opciones.salas ? repoReservasDeSala.listarTodas() : NINGUNO,
  ]);

  const oficinas = oficinasDelCliente(
    clienteId,
    espacios,
    contratosDeOficina,
    sedes,
    hoy,
  );
  const cuentasDelCliente = cuentas.filter((cuenta) => cuenta.clienteId === clienteId);
  const cuentasPropias = new Set(cuentasDelCliente.map((cuenta) => cuenta.id));

  return {
    cliente: { id: cliente.id, nombre: cliente.nombre },
    inmuebles: [
      ...localesDelCliente(clienteId, locales, contratos, plazas, hoy),
      ...(opciones.oficinas ? oficinas : []),
    ],
    rentas: filasDeRenta(
      rentas,
      ligas.filter((liga) => liga.clienteId === clienteId),
      hoy,
    ),
    ...(opciones.estadoDeCuenta
      ? {
          estadoDeCuenta: estadoDeCuentaDeCliente(
            cuentasDelCliente,
            pagos.filter((pago) => cuentasPropias.has(pago.cuentaId)),
            hoy,
          ),
        }
      : {}),
    casos: casosDelCliente(clienteId, casos),
    reservas: reservas
      .filter((reserva) => reserva.clienteId === clienteId)
      .toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio - b.horaInicio),
    salasReservables: opciones.salas
      ? salasReservables(
          espacios,
          sedes,
          reservas,
          sedesDelCliente(oficinas, espacios),
          hoy,
        )
      : [],
  };
}
