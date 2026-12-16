import {
  coincidenciasPendientes,
  repoClientes,
  repoFuentesDeCliente,
} from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";

import {
  armarAgenda,
  type AgendaDelDia,
  type AlcanceDeAgenda,
  type ClienteDeAgenda,
} from "../dominio/agenda";
import {
  diasSinContactoDeCliente,
  fechasDeContacto,
  ultimoContactoDeCliente,
} from "../dominio/contactos";
import { cicloDeRecompra } from "../dominio/recompra";
import { visiblesPara } from "../dominio/visibilidad";
import {
  repoCotizaciones,
  repoFacturasVenta,
  repoPedidos,
  repoProspectos,
} from "./repositorios";
import {
  repoActividadesHechas,
  repoAvisos,
  repoContactosDeCliente,
} from "./repositorios-comercial";

/*
 * Carga de la agenda del día (sub-plan 08 del catálogo 88). Pedidos,
 * cotizaciones y prospectos se leen de la sucursal activa, para que sus
 * enlaces abran; clientes, contactos, avisos, facturas y fuentes son de toda
 * la empresa. Un vendedor ve lo suyo y quien ve al equipo, todo (decisión 7
 * de ventas). Recompra y seguimiento de clientes salen solo con `cliente-360`
 * prendida, e identidad solo con `identidad-unica-de-cliente` y `verIdentidad`.
 */
export async function agendaDelDia(alcance: AlcanceDeAgenda): Promise<AgendaDelDia> {
  const { hoy } = contextoDatos();
  const { usuarioId, verEquipo } = alcance;
  const [conCliente360, conIdentidad] = await Promise.all([
    solucionPrendida("cliente-360"),
    solucionPrendida("identidad-unica-de-cliente"),
  ]);
  const verCruces = conIdentidad && alcance.verIdentidad;
  const [
    pedidos,
    cotizaciones,
    prospectos,
    todosLosProspectos,
    clientes,
    contactos,
    avisos,
    facturas,
    fuentes,
    hechas,
  ] = await Promise.all([
    repoPedidos.listar(),
    repoCotizaciones.listar(),
    repoProspectos.listar(),
    repoProspectos.listarTodas(),
    repoClientes.listarTodas(),
    repoContactosDeCliente.listarTodas(),
    repoAvisos.listarTodas(),
    repoFacturasVenta.listarTodas(),
    verCruces ? repoFuentesDeCliente.listarTodas() : Promise.resolve([]),
    repoActividadesHechas.listarTodas(),
  ]);

  const clientesDeAgenda: ClienteDeAgenda[] = conCliente360
    ? clientes
        .filter(
          (cliente) =>
            cliente.activo &&
            (verEquipo || (usuarioId !== undefined && cliente.vendedorId === usuarioId)),
        )
        .map((cliente) => {
          const compras = facturas
            .filter((f) => f.clienteId === cliente.id && f.estado === "VIGENTE")
            .map((f) => f.fecha);
          const ultimo = ultimoContactoDeCliente(
            fechasDeContacto(cliente.id, {
              contactos,
              prospectos: todosLosProspectos,
              avisos,
            }),
          );
          return {
            id: cliente.id,
            nombre: cliente.nombre,
            compras: compras.length,
            ciclo: cicloDeRecompra(compras, hoy),
            diasSinContacto: diasSinContactoDeCliente(ultimo, hoy),
          };
        })
    : [];

  const actividades = armarAgenda(
    {
      pedidos: visiblesPara(pedidos, usuarioId, verEquipo),
      cotizaciones: visiblesPara(cotizaciones, usuarioId, verEquipo),
      prospectos: visiblesPara(prospectos, usuarioId, verEquipo),
      clientes: clientesDeAgenda,
      cruces: verCruces ? coincidenciasPendientes(fuentes, clientes) : [],
      nombres: new Map(clientes.map((cliente) => [cliente.id, cliente.nombre])),
    },
    hoy,
  );

  return {
    actividades,
    hechas: hechas
      .filter((hecha) => hecha.fecha === hoy && hecha.usuarioId === usuarioId)
      .map((hecha) => hecha.clave),
  };
}
