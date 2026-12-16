import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { resumenDeCredito, usoDeLinea, type LineaDeCredito } from "../dominio/credito";
import {
  lineaSugerida,
  plazoSugerido,
  simularValidacion,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { semillaCuentasPorCobrar } from "./semillas";

/*
 * Semilla de líneas y solicitudes de crédito (sub-plan 09 del catálogo 88):
 * pura y determinista por fecha. Las líneas se calculan sobre lo que cada
 * cliente ya usa, con un disponible de 15% a 90%, para que ninguna nazca
 * rebasada; a lo más dos quedan suspendidas, de clientes con vencido. Las
 * solicitudes aceptadas son ampliaciones de clientes con línea; las de
 * prospectos nuevos solo están en borrador, pendientes o rechazadas.
 */

const SEMILLA_CREDITO = 2026_12_09;

const LINEAS = 24;
const SUSPENDIDAS = 2;
const DISPONIBLE_MINIMO = 0.15;
const DISPONIBLE_MAXIMO = 0.9;
const LIMITE_MINIMO = 10_000;
const LIMITE_HABITUAL = 1_000_000;
const REDONDEO = 5_000;

/** Prospectos de las solicitudes de clientes nuevos: datos de demostración. */
const PROSPECTOS: readonly {
  nombre: string;
  rfc: string;
  telefono?: string;
  correo?: string;
  domicilio?: string;
  ventasMensuales: number;
}[] = [
  {
    nombre: "Materiales Atlas del Norte, S.A. de C.V.",
    rfc: "MAN190312QX1",
    telefono: "8183451200",
    correo: "compras@materialesatlas.mx",
    domicilio: "Av. Ruiz Cortines 2450, Monterrey, N.L.",
    ventasMensuales: 120_000,
  },
  {
    nombre: "Ferretería La Escuadra",
    rfc: "FES150708LM4",
    correo: "contacto@laescuadra.mx",
    domicilio: "Calle Zaragoza 315, Guadalupe, N.L.",
    ventasMensuales: 45_000,
  },
  {
    nombre: "Construcciones Valle Alto, S.A. de C.V.",
    rfc: "CVA170221RT8",
    telefono: "3336170044",
    ventasMensuales: 200_000,
  },
  {
    nombre: "Instalaciones Herrera Ríos",
    rfc: "HERR800514KP2",
    telefono: "8114027788",
    correo: "ventas@herrerarios.mx",
    domicilio: "Privada Los Pinos 12, San Nicolás, N.L.",
    ventasMensuales: 0,
  },
  {
    nombre: "Acabados Finos de Occidente, S.A. de C.V.",
    rfc: "AFO181102HJ6",
    telefono: "3338124590",
    correo: "pagos@acabadosfinos.mx",
    domicilio: "Av. Vallarta 5120, Zapopan, Jal.",
    ventasMensuales: 90_000,
  },
  {
    nombre: "Distribuidora Eléctrica Cumbres",
    rfc: "DEC160925NB3",
    telefono: "8180091133",
    correo: "credito@electricacumbres.mx",
    domicilio: "Blvd. Cumbres 820, Monterrey, N.L.",
    ventasMensuales: 150_000,
  },
  {
    nombre: "Obras y Pavimentos del Bajío, S.A. de C.V.",
    rfc: "OPB140630CD9",
    telefono: "4777120456",
    correo: "admon@pavimentosbajio.mx",
    domicilio: "Carretera León-Silao km 4, León, Gto.",
    ventasMensuales: 60_000,
  },
];

const MOTIVOS_RECHAZO: readonly string[] = [
  "Score de buró por debajo de la política y sin aval.",
  "Comportamiento de pago con atrasos recurrentes de más de 60 días.",
];

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

/** Límite que deja el disponible elegido sobre lo usado, redondeado hacia arriba a 5 000. */
function limiteSobreUso(uso: number, disponible: number): number {
  const exacto = uso / (1 - disponible);
  return Math.max(LIMITE_MINIMO, Math.ceil(exacto / REDONDEO) * REDONDEO);
}

/** Disponible al azar de 15% a 90%, sin pasar el límite habitual de un millón si se puede. */
function disponibleAlAzar(prng: Prng, uso: number): number {
  const tope = Math.min(
    DISPONIBLE_MAXIMO,
    Math.max(DISPONIBLE_MINIMO, 1 - uso / LIMITE_HABITUAL),
  );
  return DISPONIBLE_MINIMO + prng.siguiente() * (tope - DISPONIBLE_MINIMO);
}

interface DatosCredito {
  lineas: LineaDeCredito[];
  solicitudes: SolicitudDeCredito[];
}

function construir(hoy: FechaISO): DatosCredito {
  const prng = crearPrng(SEMILLA_CREDITO);
  const clientes = semillaClientes(hoy);
  const cuentas: readonly CuentaPorCobrar[] = semillaCuentasPorCobrar(hoy);

  const candidatos = clientes.filter(
    (cliente) =>
      cliente.activo &&
      cliente.diasCredito > 0 &&
      cuentas.some((cuenta) => cuenta.clienteId === cliente.id),
  );
  const conLinea = prng
    .barajar(candidatos)
    .slice(0, LINEAS)
    .sort((a, b) => a.id.localeCompare(b.id));

  const lineas: LineaDeCredito[] = conLinea.map((cliente, indice) => {
    const uso = usoDeLinea(cuentas, cliente.id, hoy);
    const limite = limiteSobreUso(uso, disponibleAlAzar(prng, uso));
    const desde = sumarDias(hoy, -prng.entero(60, 420));
    return {
      id: idDe("lin", indice),
      clienteId: cliente.id,
      limite,
      plazoDias: cliente.diasCredito,
      estado: "ACTIVA",
      vigenteDesde: desde,
      creadoEn: momento(desde, "09:30:00"),
      actualizadoEn: momento(desde, "09:30:00"),
    };
  });

  // Suspendidas: de clientes con vencido, a lo más dos.
  const conVencido = lineas.filter(
    (linea) => resumenDeCredito(linea, cuentas, linea.clienteId, hoy).vencido > 0,
  );
  for (const linea of prng.barajar(conVencido).slice(0, SUSPENDIDAS)) {
    linea.estado = "SUSPENDIDA";
  }

  const porId = new Map(clientes.map((cliente) => [cliente.id, cliente]));
  const solicitudes: SolicitudDeCredito[] = [];
  const folios: string[] = [];
  const agregar = (
    datos: Omit<
      SolicitudDeCredito,
      "id" | "folio" | "sucursalId" | "creadoEn" | "actualizadoEn"
    >,
    creada: FechaISO,
    actualizada: MomentoISO,
  ) => {
    const folio = siguienteFolio("SC", folios, Number(creada.slice(0, 4)));
    folios.push(folio);
    solicitudes.push({
      ...datos,
      id: idDe("sol", solicitudes.length),
      folio,
      sucursalId: IDS_SUCURSALES_DEMO[solicitudes.length % IDS_SUCURSALES_DEMO.length],
      creadoEn: momento(creada, "09:00:00"),
      actualizadoEn: actualizada,
    });
  };
  const deCliente = (cliente: Cliente, ventasMensuales: number) => ({
    tipo: "AMPLIACION" as const,
    nombre: cliente.nombre,
    rfc: cliente.rfc,
    ...(cliente.telefono ? { telefono: cliente.telefono } : {}),
    ...(cliente.correo ? { correo: cliente.correo } : {}),
    domicilio: "Domicilio fiscal registrado en el catálogo",
    ventasMensuales,
    clienteId: cliente.id,
  });
  const deProspecto = (indice: number) => {
    const { nombre, rfc, telefono, correo, domicilio, ventasMensuales } =
      PROSPECTOS[indice];
    return {
      tipo: "NUEVO" as const,
      nombre,
      rfc,
      ...(telefono ? { telefono } : {}),
      ...(correo ? { correo } : {}),
      ...(domicilio ? { domicilio } : {}),
      ventasMensuales,
    };
  };
  const evaluada = (rfc: string, ventasMensuales: number) => {
    const validacion = simularValidacion(rfc);
    return {
      validacion,
      lineaSugerida: lineaSugerida(validacion.score, ventasMensuales),
      plazoSugerido: plazoSugerido(validacion.score),
    };
  };

  // Aceptadas: ampliaciones de clientes con línea activa y score aprobatorio.
  const aceptables = lineas.filter(
    (linea) =>
      linea.estado === "ACTIVA" &&
      simularValidacion(porId.get(linea.clienteId)?.rfc ?? "").score >= 500,
  );
  for (const linea of aceptables.slice(0, 4)) {
    const cliente = porId.get(linea.clienteId);
    if (!cliente) continue;
    const ventas = Math.round(linea.limite / 2 / 1_000) * 1_000;
    const resuelta = linea.vigenteDesde;
    const enviada = sumarDias(resuelta, -prng.entero(1, 4));
    agregar(
      {
        ...deCliente(cliente, ventas),
        estado: "ACEPTADA",
        ...evaluada(cliente.rfc, ventas),
        montoAprobado: linea.limite,
        enviadaEn: momento(enviada, "11:00:00"),
        resueltaEn: momento(resuelta, "09:30:00"),
        lineaId: linea.id,
      },
      sumarDias(enviada, -1),
      momento(resuelta, "09:30:00"),
    );
    linea.solicitudId = solicitudes[solicitudes.length - 1].id;
  }

  const sinLinea = clientes.filter(
    (cliente) =>
      cliente.activo && !lineas.some((linea) => linea.clienteId === cliente.id),
  );

  // Pendientes: enviadas hace 0, 3 y 6 días (la alerta avisa desde 2 y urge desde 5).
  [0, 3, 6].forEach((dias, indice) => {
    const enviada = sumarDias(hoy, -dias);
    const cliente = sinLinea[indice];
    const datos =
      indice === 2 && cliente
        ? deCliente(cliente, 70_000)
        : deProspecto(indice === 0 ? 0 : 5);
    agregar(
      {
        ...datos,
        estado: "PENDIENTE",
        ...evaluada(datos.rfc, datos.ventasMensuales),
        enviadaEn: momento(enviada, "12:00:00"),
      },
      sumarDias(enviada, -1),
      momento(enviada, "12:00:00"),
    );
  });

  // Rechazadas, con su motivo.
  [
    { datos: deProspecto(6), dias: 12 },
    ...(sinLinea[3] ? [{ datos: deCliente(sinLinea[3], 40_000), dias: 35 }] : []),
  ].forEach(({ datos, dias }, indice) => {
    const resuelta = sumarDias(hoy, -dias);
    agregar(
      {
        ...datos,
        estado: "RECHAZADA",
        ...evaluada(datos.rfc, datos.ventasMensuales),
        motivoRechazo: MOTIVOS_RECHAZO[indice % MOTIVOS_RECHAZO.length],
        enviadaEn: momento(sumarDias(resuelta, -2), "10:30:00"),
        resueltaEn: momento(resuelta, "16:00:00"),
      },
      sumarDias(resuelta, -3),
      momento(resuelta, "16:00:00"),
    );
  });

  // Borradores: los que aún no se envían; a algunos les falta un dato.
  [
    deProspecto(1),
    deProspecto(2),
    deProspecto(3),
    deProspecto(4),
    ...(sinLinea[4] ? [deCliente(sinLinea[4], 55_000)] : []),
  ].forEach((datos, indice) => {
    const creada = sumarDias(hoy, -indice * 2);
    agregar({ ...datos, estado: "BORRADOR" }, creada, momento(creada, "09:00:00"));
  });

  return { lineas, solicitudes };
}

export function semillaLineasDeCredito(hoy: FechaISO): LineaDeCredito[] {
  return construir(hoy).lineas;
}

export function semillaSolicitudesDeCredito(hoy: FechaISO): SolicitudDeCredito[] {
  return construir(hoy).solicitudes;
}
