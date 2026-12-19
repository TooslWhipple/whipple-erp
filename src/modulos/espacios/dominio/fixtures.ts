import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  PisoDeSede,
  ReservaDeSala,
  TarifaDeEspacio,
} from "./tipos";

/* Constructores de las pruebas del dominio de espacios. */

const CREADO = "2026-12-07T08:00:00-06:00";

export const PISO_DE_PRUEBA: PisoDeSede = {
  id: "sed-0001-p1",
  nombre: "Piso 1",
  lugares: [
    { id: "l1", x: 0, y: 0, w: 100, h: 80 },
    { id: "l2", x: 110, y: 0, w: 100, h: 80 },
    { id: "l3", x: 220, y: 0, w: 100, h: 80 },
  ],
};

export function espacio(cambios: Partial<Espacio> = {}): Espacio {
  return {
    id: "esp-0001",
    sucursalId: "suc-001",
    creadoEn: CREADO,
    actualizadoEn: CREADO,
    sedeId: "sed-0001",
    pisoId: PISO_DE_PRUEBA.id,
    lugarId: "l1",
    tipo: "OFICINA_PRIVADA",
    nombre: "Oficina 101",
    capacidad: 4,
    superficieM2: 18,
    servicios: ["Internet"],
    fotos: [
      {
        id: "foto-1",
        nombre: "Oficina",
        tipo: "image/webp",
        tamano: 1000,
        origen: "CATALOGO",
        ruta: "/demo/fotos/oficina.webp",
        creadoEn: CREADO,
      },
    ],
    publicacion: {
      enDisponibilidad: true,
      enLinkProspectos: true,
      reservableEnApp: false,
    },
    estado: "PUBLICADO",
    ...cambios,
  };
}

export function tarifa(cambios: Partial<TarifaDeEspacio> = {}): TarifaDeEspacio {
  return {
    id: "tar-0001",
    sucursalId: "suc-001",
    creadoEn: CREADO,
    actualizadoEn: CREADO,
    sedeId: "sed-0001",
    tipo: "OFICINA_PRIVADA",
    monto: 12_000,
    unidad: "MES",
    ...cambios,
  };
}

export function contratoDeOficina(
  cambios: Partial<ContratoDeOficina> = {},
): ContratoDeOficina {
  return {
    id: "cof-0001",
    sucursalId: "suc-001",
    creadoEn: CREADO,
    actualizadoEn: CREADO,
    folio: "COF-2026-0001",
    espacioId: "esp-0001",
    clienteId: "cli-0002",
    inicio: "2026-11-03",
    fin: "2027-11-03",
    rentaMensual: 12_000,
    depositoMeses: 1,
    estado: "VIGENTE",
    ...cambios,
  };
}

export function apartado(cambios: Partial<ApartadoDeOficina> = {}): ApartadoDeOficina {
  return {
    id: "apo-0001",
    sucursalId: "suc-001",
    creadoEn: CREADO,
    actualizadoEn: CREADO,
    espacioId: "esp-0001",
    prospecto: { nombre: "Prospecto de prueba" },
    apartadoEl: "2026-12-06T10:00:00-06:00",
    venceEl: "2026-12-09T10:00:00-06:00",
    ...cambios,
  };
}

export function reserva(cambios: Partial<ReservaDeSala> = {}): ReservaDeSala {
  return {
    id: "res-0001",
    sucursalId: "suc-001",
    creadoEn: CREADO,
    actualizadoEn: CREADO,
    espacioId: "esp-0010",
    clienteId: "cli-0002",
    fecha: "2026-12-07",
    horaInicio: 10,
    horaFin: 12,
    estado: "RESERVADA",
    ...cambios,
  };
}
