import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type { CuentaContable, Cumplimiento, Obligacion, Poliza } from "../dominio/tipos";
import { semillaCuentasContables } from "./catalogo-de-cuentas";
import { semillaCumplimientos, semillaObligaciones, semillaPolizas } from "./semillas";

/*
 * Colecciones de contabilidad (decisión 10). El catálogo es compartido y
 * esencial; las pólizas son por sucursal; obligaciones y cumplimientos son de
 * la empresa y no esenciales.
 */

export const repoCuentasContables: Repositorio<CuentaContable> =
  crearRepositorio<CuentaContable>({
    coleccion: "contabilidad.cuentas",
    etiqueta: "Catálogo de cuentas",
    prefijoId: "cta",
    esencial: true,
    semilla: semillaCuentasContables,
    describir: (cuenta) => `${cuenta.codigo} ${cuenta.nombre}`,
  });

export const repoPolizas: Repositorio<Poliza> = crearRepositorio<Poliza>({
  coleccion: "contabilidad.polizas",
  etiqueta: "Pólizas",
  prefijoId: "pol",
  porSucursal: true,
  semilla: semillaPolizas,
  describir: (poliza) => `${poliza.folio} ${poliza.concepto}`,
});

export const repoObligaciones: Repositorio<Obligacion> = crearRepositorio<Obligacion>({
  coleccion: "contabilidad.obligaciones",
  etiqueta: "Obligaciones fiscales",
  prefijoId: "obl",
  semilla: semillaObligaciones,
  describir: (obligacion) => obligacion.nombre,
});

export const repoCumplimientos: Repositorio<Cumplimiento> =
  crearRepositorio<Cumplimiento>({
    coleccion: "contabilidad.cumplimientos",
    etiqueta: "Cumplimiento fiscal",
    prefijoId: "cum",
    semilla: semillaCumplimientos,
    describir: (cumplimiento) => `Periodo ${cumplimiento.periodo}`,
  });
