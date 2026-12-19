import { semillaClientes } from "@/modulos/catalogos";
import { fotosDeCatalogo, type CategoriaFoto } from "@/nucleo/archivos";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { semillaProyectos } from "../../datos/semillas";
import { PREFIJO_FOLIO_SERVICIO, etapasIniciales } from "../dominio/servicios";
import type {
  EtapaDeServicio,
  LineaDeServicio,
  ServicioContratado,
} from "../dominio/tipos";
import { SERVICIOS_DEMO, type ServicioDemo } from "./demo";

/*
 * Semilla de servicios (decisión 14 del sub-plan 16): los 24 de `demo.ts`,
 * con folios consecutivos y fechas calculadas desde `hoy`. Las etapas
 * completas llevan su fecha real y una o dos fotos de catálogo; la primera
 * sin completar queda en curso si su fecha plan ya llegó o llega en una
 * semana. No importa `mantenimiento` (decisión 9).
 */

const SEMILLA = 2026_12_16;

/** La etapa sin completar que vence en estos días o menos ya está en curso. */
const DIAS_PARA_EN_CURSO = 7;

/** Fotos de catálogo de cada línea, para la evidencia de las etapas completas. */
const CATEGORIA_DE_LINEA: Readonly<Record<LineaDeServicio, CategoriaFoto>> = {
  RENTA_DE_EQUIPO: "mantenimiento-electrico",
  INSTALACION: "mantenimiento-plomeria",
  MANTENIMIENTO: "mantenimiento-clima",
  INSPECCION: "mantenimiento-pintura",
};

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00-06:00`;
}

function menor(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

/** Las seis etapas de un servicio demo en su estado de hoy. */
function etapasDe(
  id: string,
  demo: ServicioDemo,
  inicio: FechaISO,
  fin: FechaISO,
  hoy: FechaISO,
): EtapaDeServicio[] {
  const prng = crearPrng(semillaDeTexto(id) ^ SEMILLA);
  const primeraConRetraso = demo.completas - demo.conRetraso;
  return etapasIniciales(inicio, fin).map((etapa, i): EtapaDeServicio => {
    if (i < demo.completas) {
      const retraso = i >= primeraConRetraso ? prng.entero(1, 3) : 0;
      return {
        ...etapa,
        estado: "COMPLETA",
        fechaReal: menor(sumarDias(etapa.fechaPlan, retraso), hoy),
        evidencia: fotosDeCatalogo(
          CATEGORIA_DE_LINEA[demo.linea],
          `${id}-${etapa.etapa}`,
          prng.entero(1, 2),
        ),
      };
    }
    const enCurso =
      i === demo.completas && etapa.fechaPlan <= sumarDias(hoy, DIAS_PARA_EN_CURSO);
    return enCurso ? { ...etapa, estado: "EN_CURSO" } : etapa;
  });
}

export function semillaServicios(hoy: FechaISO): ServicioContratado[] {
  const prng = crearPrng(SEMILLA);
  const clientes = semillaClientes(hoy).filter((c) => c.activo);
  const enCurso = semillaProyectos(hoy).filter((p) => p.estado === "EN_CURSO");
  const folios: string[] = [];

  return SERVICIOS_DEMO.map((demo, i): ServicioContratado => {
    const id = `srv-${String(i + 1).padStart(4, "0")}`;
    const inicio = sumarDias(hoy, demo.inicio);
    const fin = sumarDias(inicio, demo.duracion);
    const folio = siguienteFolio(PREFIJO_FOLIO_SERVICIO, folios, anioDe(inicio));
    folios.push(folio);
    const proyectos = enCurso.filter((p) => p.sucursalId === demo.sucursalId);
    const proyecto =
      demo.tipo === "PROYECTO_BAJO_CONTRATO" && proyectos.length > 0
        ? proyectos[i % proyectos.length]
        : undefined;
    return {
      id,
      sucursalId: demo.sucursalId,
      creadoEn: momento(inicio),
      actualizadoEn: momento(menor(hoy, fin)),
      folio,
      tipo: demo.tipo,
      nombre: demo.nombre,
      clienteId: proyecto ? proyecto.clienteId : prng.elegir(clientes).id,
      zona: demo.zona,
      linea: demo.linea,
      responsableId: demo.responsableId,
      ...(proyecto ? { proyectoId: proyecto.id } : {}),
      inicio,
      fin,
      importe: demo.importe,
      activoIds: [...demo.activoIds],
      partidas: demo.partidas.map((partida, n) => ({
        id: `par-${n + 1}`,
        ...partida,
      })),
      etapas: etapasDe(id, demo, inicio, fin, hoy),
    };
  });
}
