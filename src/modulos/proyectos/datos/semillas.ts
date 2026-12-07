import { semillaClientes } from "@/modulos/catalogos";
import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias, sumarMeses } from "@/nucleo/fechas";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaSucursales } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { importesDeVenta, siguienteClaveProyecto } from "../dominio/reglas";
import type { EstadoProyecto, Proyecto } from "../dominio/tipos";

/*
 * Semilla de proyectos: pura y determinista. Cinco en la matriz (tres en curso,
 * uno en planeación y uno terminado) y tres en Guadalajara (dos en curso y uno
 * pausado). Los clientes salen de la semilla de catálogos, sin leer repositorios.
 */

const SEMILLA_PROYECTOS = 2026_02_05;

/** Matriz (Monterrey) y Guadalajara, en el orden de la semilla de sucursales. */
const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** Responsables posibles por sucursal: el director y el personal de obra de cada una. */
const RESPONSABLES: Record<string, readonly string[]> = {
  [SUCURSAL_MATRIZ]: ["usr-001", "usr-007", "usr-008"],
  [SUCURSAL_GUADALAJARA]: ["usr-001", "usr-013"],
};

interface DefinicionProyecto {
  sucursalId: string;
  estado: EstadoProyecto;
  nombre: string;
  ubicacion: string;
  descripcion: string;
}

const PROYECTOS: readonly DefinicionProyecto[] = [
  {
    sucursalId: SUCURSAL_MATRIZ,
    estado: "EN_CURSO",
    nombre: "Torre de oficinas Valle Oriente",
    ubicacion: "San Pedro Garza García, N.L.",
    descripcion: "Edificio de 12 niveles con dos sótanos de estacionamiento.",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    estado: "EN_CURSO",
    nombre: "Nave industrial Apodaca II",
    ubicacion: "Apodaca, N.L.",
    descripcion: "Nave de 8,500 m² con estructura metálica y andenes de carga.",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    estado: "EN_CURSO",
    nombre: "Clínica de especialidades Cumbres",
    ubicacion: "Monterrey, N.L.",
    descripcion: "Clínica de tres niveles con quirófanos y área de urgencias.",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    estado: "PLANEACION",
    nombre: "Plaza comercial Carretera Nacional",
    ubicacion: "Monterrey, N.L.",
    descripcion: "Centro comercial de 24 locales con estacionamiento a cielo abierto.",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    estado: "TERMINADO",
    nombre: "Bodega refrigerada Escobedo",
    ubicacion: "General Escobedo, N.L.",
    descripcion: "Bodega con cámaras de refrigeración y piso industrial.",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    estado: "EN_CURSO",
    nombre: "Conjunto habitacional Zapopan Norte",
    ubicacion: "Zapopan, Jal.",
    descripcion: "Cuatro torres de departamentos con amenidades.",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    estado: "EN_CURSO",
    nombre: "Centro de distribución El Salto",
    ubicacion: "El Salto, Jal.",
    descripcion: "Centro logístico con patio de maniobras y oficinas.",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    estado: "PAUSADO",
    nombre: "Escuela técnica Tlaquepaque",
    ubicacion: "San Pedro Tlaquepaque, Jal.",
    descripcion:
      "Dos edificios de aulas y talleres; en pausa por cambio de proyecto del cliente.",
  },
];

/** Inicio, fin estimado y día de alta coherentes con el estado. */
function fechasDe(
  estado: EstadoProyecto,
  hoy: FechaISO,
  prng: Prng,
): { fechaInicio: FechaISO; fechaFinEstimada: FechaISO; alta: FechaISO } {
  if (estado === "PLANEACION") {
    const fechaInicio = sumarDias(hoy, prng.entero(15, 60));
    return {
      fechaInicio,
      fechaFinEstimada: sumarMeses(fechaInicio, prng.entero(10, 14)),
      alta: sumarDias(hoy, -prng.entero(3, 25)),
    };
  }
  if (estado === "TERMINADO") {
    const fechaFinEstimada = sumarMeses(hoy, -prng.entero(1, 3));
    const fechaInicio = sumarMeses(fechaFinEstimada, -prng.entero(10, 14));
    return {
      fechaInicio,
      fechaFinEstimada,
      alta: sumarDias(fechaInicio, -prng.entero(15, 45)),
    };
  }
  // En curso: inició entre 2 y 10 meses antes de hoy. Pausado: entre 4 y 8.
  const fechaInicio =
    estado === "PAUSADO"
      ? sumarMeses(hoy, -prng.entero(4, 8))
      : sumarDias(sumarMeses(hoy, -prng.entero(2, 9)), -prng.entero(0, 25));
  return {
    fechaInicio,
    fechaFinEstimada: sumarMeses(fechaInicio, prng.entero(12, 18)),
    alta: sumarDias(fechaInicio, -prng.entero(15, 45)),
  };
}

export function semillaProyectos(hoy: FechaISO): Proyecto[] {
  const prng = crearPrng(SEMILLA_PROYECTOS);
  const codigoSucursal = new Map(
    semillaSucursales(hoy).map((sucursal) => [sucursal.id, sucursal.codigo]),
  );
  const clientes = prng.barajar(semillaClientes(hoy).filter((cliente) => cliente.activo));

  const borradores = PROYECTOS.map((definicion, indice): Omit<Proyecto, "clave"> => {
    const { fechaInicio, fechaFinEstimada, alta } = fechasDe(
      definicion.estado,
      hoy,
      prng,
    );
    const subtotalVenta = prng.entero(30, 250) * 100_000;
    const total = subtotalVenta * (prng.entero(72, 88) / 100);
    const materiales = redondearCentavos(total * (prng.entero(48, 58) / 100));
    const manoDeObra = redondearCentavos(total * (prng.entero(28, 36) / 100));
    const creadoEn = `${alta}T09:00:00`;
    return {
      id: `proy-${String(indice + 1).padStart(4, "0")}`,
      sucursalId: definicion.sucursalId,
      nombre: definicion.nombre,
      clienteId: clientes[indice].id,
      responsableId: prng.elegir(RESPONSABLES[definicion.sucursalId]),
      estado: definicion.estado,
      fechaInicio,
      fechaFinEstimada,
      ubicacion: definicion.ubicacion,
      descripcion: definicion.descripcion,
      ...importesDeVenta(subtotalVenta),
      presupuesto: {
        MATERIALES: materiales,
        MANO_DE_OBRA: manoDeObra,
        OTROS: redondearCentavos(total - materiales - manoDeObra),
      },
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });

  // Claves consecutivas por sucursal y año de alta, en el orden en que se dieron de alta.
  const conClave: Proyecto[] = [];
  const porAlta = [...borradores].sort(
    (a, b) => a.creadoEn.localeCompare(b.creadoEn) || a.id.localeCompare(b.id),
  );
  for (const borrador of porAlta) {
    const codigo = codigoSucursal.get(borrador.sucursalId);
    if (!codigo) {
      throw new Error(
        `La sucursal ${borrador.sucursalId} del proyecto ${borrador.id} no tiene código en la semilla de sucursales.`,
      );
    }
    const clave = siguienteClaveProyecto(
      codigo,
      conClave.map((proyecto) => proyecto.clave),
      Number(borrador.creadoEn.slice(0, 4)),
    );
    conClave.push({ ...borrador, clave });
  }
  return conClave.sort((a, b) => a.id.localeCompare(b.id));
}
