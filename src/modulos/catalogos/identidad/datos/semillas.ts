import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import type { Cliente } from "../../dominio/tipos";
import { semillaClientes } from "../../datos/semillas";
import type {
  DecisionDeCruce,
  FuenteDeCliente,
  IdentidadDeCliente,
  RegistroDeFuente,
} from "../dominio/coincidencia";
import { siguienteUni } from "../dominio/identidad";

/*
 * Semillas de la identidad única (sub-plan 08 del catálogo 88; las fuentes son
 * simuladas). Puras y deterministas sobre la fecha de siembra y calculadas
 * solo desde los clientes: `catalogos` no importa a ningún otro módulo.
 * Facturación y CRM traen el RFC del cliente (quedan vinculados solos); los
 * registros de WhatsApp no traen RFC y, por teléfono o nombre parecido, entran
 * a la cola de revisión.
 */

/** Quien decidió los registros ya resueltos de la demo: el gerente comercial. */
const QUIEN_DECIDE = "usr-009";

/** Registros de WhatsApp por revisar: con el teléfono del cliente, con un nombre parecido o con ambos. */
const POR_REVISAR: readonly {
  clienteId: string;
  nombre: string;
  conTelefono: boolean;
}[] = [
  { clienteId: "cli-0025", nombre: "Ferretera Noreste Monterrey", conTelefono: true },
  { clienteId: "cli-0005", nombre: "Parques Industriales Apodaca", conTelefono: true },
  { clienteId: "cli-0039", nombre: "Bombeo Industrial Oficina", conTelefono: true },
  { clienteId: "cli-0013", nombre: "Ventas Fernanda", conTelefono: true },
  { clienteId: "cli-0036", nombre: "Compras CEDIS", conTelefono: true },
  {
    clienteId: "cli-0020",
    nombre: "Bodegas y Almacenes Occidente",
    conTelefono: false,
  },
  { clienteId: "cli-0030", nombre: "Gasolineras Express Norte", conTelefono: false },
  { clienteId: "cli-0017", nombre: "Alimentos La Huasteca", conTelefono: false },
];

/** Registros sin ningún cliente parecido; uno trae un RFC distinto al del cliente de igual nombre. */
const SIN_COINCIDENCIA: readonly {
  fuente: FuenteDeCliente;
  nombre: string;
  telefono?: string;
  rfc?: string;
}[] = [
  { fuente: "WHATSAPP", nombre: "Talleres Mecánicos Guerrero", telefono: "55 4120 8890" },
  {
    fuente: "WHATSAPP",
    nombre: "Eventos y Banquetes Linda Vista",
    telefono: "55 7302 1145",
  },
  { fuente: "CRM", nombre: "Grupo Industrial Valle Oriente", rfc: "GIV990101KL3" },
];

function momento(fecha: FechaISO, hora = "11:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

/** Cómo guarda WhatsApp un número: con lada de país y celular. */
function telefonoWhatsapp(telefono: string | undefined): string | undefined {
  return telefono ? `+52 1 ${telefono}` : undefined;
}

/** Nombre como lo captura un CRM: sin el sufijo de sociedad. */
function nombreComercial(nombre: string): string {
  return nombre.split(",")[0].trim();
}

function clientePorId(clientes: readonly Cliente[], id: string): Cliente {
  const cliente = clientes.find((c) => c.id === id);
  if (!cliente) {
    throw new Error(`La semilla de clientes no trae ${id}.`);
  }
  return cliente;
}

export function semillaFuentesDeCliente(hoy: FechaISO): RegistroDeFuente[] {
  const clientes = semillaClientes(hoy);
  const prng = crearPrng(semillaDeTexto("catalogos.fuentesDeCliente"));
  const filas: Omit<RegistroDeFuente, "id">[] = [];
  const creado = (diasAtras: number) => momento(sumarDias(hoy, -diasAtras));

  clientes.forEach((cliente, indice) => {
    if (!cliente.activo) {
      return;
    }
    if (indice % 4 !== 3) {
      const alta = creado(prng.entero(30, 300));
      filas.push({
        fuente: "FACTURACION",
        nombre: cliente.nombre,
        rfc: cliente.rfc,
        correo: cliente.correo,
        creadoEn: alta,
        actualizadoEn: alta,
      });
    }
    if (indice % 3 === 0) {
      const alta = creado(prng.entero(30, 300));
      filas.push({
        fuente: "CRM",
        nombre: nombreComercial(cliente.nombre).toUpperCase(),
        rfc: cliente.rfc,
        telefono: cliente.telefono,
        creadoEn: alta,
        actualizadoEn: alta,
      });
    }
  });

  for (const definicion of POR_REVISAR) {
    const cliente = clientePorId(clientes, definicion.clienteId);
    const alta = creado(prng.entero(1, 20));
    filas.push({
      fuente: "WHATSAPP",
      nombre: definicion.nombre,
      ...(definicion.conTelefono ? { telefono: telefonoWhatsapp(cliente.telefono) } : {}),
      creadoEn: alta,
      actualizadoEn: alta,
    });
  }

  for (const definicion of SIN_COINCIDENCIA) {
    const alta = creado(prng.entero(1, 20));
    filas.push({ ...definicion, creadoEn: alta, actualizadoEn: alta });
  }

  const unido = clientePorId(clientes, "cli-0008");
  const decididoUnido: DecisionDeCruce = {
    tipo: "UNIDO",
    clienteId: unido.id,
    decididoPor: QUIEN_DECIDE,
    decididoEn: creado(5),
  };
  const altaUnido = creado(12);
  filas.push({
    fuente: "WHATSAPP",
    nombre: "Logística Escobedo",
    telefono: telefonoWhatsapp(unido.telefono),
    decision: decididoUnido,
    creadoEn: altaUnido,
    actualizadoEn: decididoUnido.decididoEn,
  });

  const decididoDistinto: DecisionDeCruce = {
    tipo: "DISTINTO",
    decididoPor: QUIEN_DECIDE,
    decididoEn: creado(3),
  };
  const altaDistinto = creado(9);
  filas.push({
    fuente: "WHATSAPP",
    nombre: "Inmobiliaria Sierra",
    telefono: "33 9001 4412",
    decision: decididoDistinto,
    creadoEn: altaDistinto,
    actualizadoEn: decididoDistinto.decididoEn,
  });

  return filas.map((fila, indice) => ({
    ...fila,
    id: `fue-${String(indice + 1).padStart(4, "0")}`,
  }));
}

/** Un `UNI` consecutivo por cliente, en el orden del catálogo. */
export function semillaIdentidades(hoy: FechaISO): IdentidadDeCliente[] {
  const unis: string[] = [];
  return semillaClientes(hoy).map((cliente, indice) => {
    const uni = siguienteUni(unis);
    unis.push(uni);
    return {
      id: `idn-${String(indice + 1).padStart(4, "0")}`,
      clienteId: cliente.id,
      uni,
      creadoEn: cliente.creadoEn,
      actualizadoEn: cliente.creadoEn,
    };
  });
}
