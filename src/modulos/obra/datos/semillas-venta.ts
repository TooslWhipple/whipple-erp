import { semillaProductos } from "@/modulos/catalogos";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  OPORTUNIDADES_SIMULADAS,
  licitacionDeOportunidad,
  resumenPorPortal,
} from "../dominio/escaneo";
import type {
  DecisionDeLicitacion,
  EscaneoDeLicitaciones,
  LicitacionDeVenta,
} from "../dominio/licitaciones-de-venta";
import { idDe } from "./semillas";

/*
 * Semillas de las licitaciones de venta (sub-plan 13b del catálogo 88,
 * decisión 12): cinco licitaciones por validar con las cinco primeras
 * oportunidades del fondo, detectadas en los escaneos de los tres días
 * anteriores, y tres ajustes en la bitácora. El escaneo de hoy no se siembra:
 * lo hace la tarea al abrir la aplicación o el botón «Escanear ahora».
 */

/** Quién ajustó las licitaciones sembradas: la Gerente comercial de la demo. */
const USUARIO_DE_LOS_AJUSTES = "usr-009";

/** Cada licitación sembrada: su oportunidad (en orden) y hace cuántos días se detectó. */
const DIAS_DE_DETECCION: readonly number[] = [3, 3, 2, 2, 1];

/** Los ajustes de la bitácora: a qué licitación, cuándo y con qué nota. */
const AJUSTES_SEMBRADOS: readonly {
  licitacion: number;
  diasAtras: number;
  hora: string;
  nota: string;
}[] = [
  {
    licitacion: 0,
    diasAtras: 2,
    hora: "10:15",
    nota: "Se suman las refacciones de sellos que pide el anexo técnico.",
  },
  {
    licitacion: 1,
    diasAtras: 1,
    hora: "12:40",
    nota: "Cantidades confirmadas con el área técnica.",
  },
  {
    licitacion: 2,
    diasAtras: 1,
    hora: "17:05",
    nota: "El alcance se limita a la nave norte.",
  },
];

/** Momento de la demo con el desfase fijo de la zona de las sucursales. */
function momentoDe(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}:00-06:00`;
}

export function semillaLicitacionesDeVenta(hoy: FechaISO): LicitacionDeVenta[] {
  const productos = semillaProductos(hoy);
  const licitaciones: LicitacionDeVenta[] = [];
  DIAS_DE_DETECCION.forEach((diasAtras, indice) => {
    const detectadaEn = sumarDias(hoy, -diasAtras);
    const datos = licitacionDeOportunidad(
      OPORTUNIDADES_SIMULADAS[indice],
      detectadaEn,
      productos,
    );
    const ajuste = AJUSTES_SEMBRADOS.findLast((a) => a.licitacion === indice);
    const momento = momentoDe(detectadaEn, "06:00");
    licitaciones.push({
      ...datos,
      prePropuesta: ajuste
        ? { ...datos.prePropuesta, notaDeAjuste: ajuste.nota }
        : datos.prePropuesta,
      id: idDe("lv", indice),
      folio: siguienteFolio(
        "LV",
        licitaciones.map((l) => l.folio),
        anioDe(detectadaEn),
      ),
      creadoEn: momento,
      actualizadoEn: ajuste
        ? momentoDe(sumarDias(hoy, -ajuste.diasAtras), ajuste.hora)
        : momento,
    });
  });
  return licitaciones;
}

export function semillaDecisionesDeLicitacion(hoy: FechaISO): DecisionDeLicitacion[] {
  return AJUSTES_SEMBRADOS.map((ajuste, indice) => {
    const fecha = momentoDe(sumarDias(hoy, -ajuste.diasAtras), ajuste.hora);
    return {
      id: idDe("dlv", indice),
      creadoEn: fecha,
      actualizadoEn: fecha,
      licitacionId: idDe("lv", ajuste.licitacion),
      accion: "AJUSTAR",
      usuarioId: USUARIO_DE_LOS_AJUSTES,
      fecha,
      nota: ajuste.nota,
    };
  });
}

/** Un escaneo por cada día con detecciones, con su resumen por portal. */
export function semillaEscaneosDeLicitaciones(hoy: FechaISO): EscaneoDeLicitaciones[] {
  const licitaciones = semillaLicitacionesDeVenta(hoy);
  const fechas = [...new Set(licitaciones.map((l) => l.detectadaEn))].sort();
  return fechas.map((fecha, indice) => {
    const delDia = licitaciones.filter((l) => l.detectadaEn === fecha);
    const momento = momentoDe(fecha, "06:00");
    return {
      id: idDe("esl", indice),
      creadoEn: momento,
      actualizadoEn: momento,
      fecha,
      porPortal: resumenPorPortal(delDia),
      nuevas: delDia.length,
    };
  });
}
