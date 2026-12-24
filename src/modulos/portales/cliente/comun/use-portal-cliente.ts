"use client";

import { useConsulta } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";

import { leerDatosDelPortalCliente } from "../datos/lectura";
import type { EstadoDelPortalCliente, OpcionesDelPortalCliente } from "../dominio/tipos";

/**
 * Los datos del portal del cliente de la sesión (decisión 10). La clave lleva
 * el cliente, el día y las soluciones prendidas: prender o apagar una recarga.
 * Sin cliente (ni ligado ni por supervisar) no se lee nada.
 */
export function usePortalCliente(): EstadoDelPortalCliente {
  const titular = useTitularDePortal("cliente");
  const clienteId = titular.titularId;
  const erpDePlazas = useSolucionActiva("erp-de-plazas");
  const cobranzaDeRentas = useSolucionActiva("cobranza-de-rentas");
  const altaDeEspacio = useSolucionActiva("alta-de-espacio");
  const opciones: OpcionesDelPortalCliente = {
    locales: erpDePlazas,
    oficinas: altaDeEspacio,
    rentas: cobranzaDeRentas || altaDeEspacio,
    pagos: useSolucionActiva("pagos-y-conciliacion"),
    casos: erpDePlazas,
    salas: useSolucionActiva("plano-de-espacios"),
    estadoDeCuenta: useSolucionActiva("credito-y-estado-de-cuenta"),
  };
  const hoy = hoyReal();
  const consulta = useConsulta(
    ["app-del-cliente", clienteId ?? "", hoy, ...Object.values(opciones)],
    async () => (clienteId ? leerDatosDelPortalCliente(clienteId, hoy, opciones) : null),
  );
  return {
    sinCliente: titular.sinTitular,
    cargando: titular.cargando || (clienteId !== undefined && consulta.cargando),
    error: consulta.error,
    hoy,
    ...(consulta.datos ? { datos: consulta.datos } : {}),
    opciones,
  };
}
