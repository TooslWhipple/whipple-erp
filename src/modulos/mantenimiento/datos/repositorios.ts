import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";

import type {
  Activo,
  CentroDeMantenimiento,
  IngresoATaller,
  OrdenDeMantenimiento,
  PlanPreventivo,
  PresupuestoDeMantenimiento,
  Recall,
  Sede,
  TipoDeEquipo,
} from "../dominio/tipos";
import {
  semillaActivos,
  semillaCentros,
  semillaIngresos,
  semillaOrdenes,
  semillaPlanes,
  semillaPresupuestos,
  semillaRecalls,
  semillaSedes,
  semillaTiposDeEquipo,
} from "./semillas";

/* Los tipos de equipo son de empresa; todo lo demás es de sucursal. */

export const repoTiposDeEquipo: Repositorio<TipoDeEquipo> =
  crearRepositorio<TipoDeEquipo>({
    coleccion: "mantenimiento.tiposDeEquipo",
    etiqueta: "Tipos de equipo",
    prefijoId: "teq",
    semilla: semillaTiposDeEquipo,
    describir: (tipo) => `${tipo.clave} · ${tipo.nombre}`,
  });

export const repoSedes: Repositorio<Sede> = crearRepositorio<Sede>({
  coleccion: "mantenimiento.sedes",
  etiqueta: "Talleres y almacenes",
  prefijoId: "sed",
  porSucursal: true,
  semilla: semillaSedes,
  describir: (sede) => sede.nombre,
});

export const repoActivos: Repositorio<Activo> = crearRepositorio<Activo>({
  coleccion: "mantenimiento.activos",
  etiqueta: "Activos",
  prefijoId: "act",
  porSucursal: true,
  semilla: semillaActivos,
  describir: (activo) => `${activo.serie} · ${activo.descripcion}`,
});

export const repoIngresos: Repositorio<IngresoATaller> = crearRepositorio<IngresoATaller>(
  {
    coleccion: "mantenimiento.ingresosATaller",
    etiqueta: "Ingresos a taller",
    prefijoId: "itl",
    porSucursal: true,
    semilla: semillaIngresos,
    describir: (ingreso) => `Ingreso de ${ingreso.activoId} el ${ingreso.fechaEntrada}`,
  },
);

export const repoCentros: Repositorio<CentroDeMantenimiento> =
  crearRepositorio<CentroDeMantenimiento>({
    coleccion: "mantenimiento.centros",
    etiqueta: "Centros de mantenimiento",
    prefijoId: "cmt",
    porSucursal: true,
    semilla: semillaCentros,
    describir: (centro) => centro.nombre,
  });

export const repoPresupuestos: Repositorio<PresupuestoDeMantenimiento> =
  crearRepositorio<PresupuestoDeMantenimiento>({
    coleccion: "mantenimiento.presupuestos",
    etiqueta: "Presupuestos de mantenimiento",
    prefijoId: "pmt",
    porSucursal: true,
    semilla: semillaPresupuestos,
    describir: (p) => `Presupuesto ${p.anio} del centro ${p.centroId}`,
  });

export const repoPlanes: Repositorio<PlanPreventivo> = crearRepositorio<PlanPreventivo>({
  coleccion: "mantenimiento.planesPreventivos",
  etiqueta: "Planes preventivos",
  prefijoId: "ppv",
  porSucursal: true,
  semilla: semillaPlanes,
  describir: (plan) => plan.titulo,
});

export const repoOrdenes: Repositorio<OrdenDeMantenimiento> =
  crearRepositorio<OrdenDeMantenimiento>({
    coleccion: "mantenimiento.ordenes",
    etiqueta: "Órdenes de mantenimiento",
    prefijoId: "omt",
    porSucursal: true,
    semilla: semillaOrdenes,
    describir: (orden) => `${orden.folio} · ${orden.titulo}`,
  });

export const repoRecalls: Repositorio<Recall> = crearRepositorio<Recall>({
  coleccion: "mantenimiento.recalls",
  etiqueta: "Recalls",
  prefijoId: "rcl",
  porSucursal: true,
  semilla: semillaRecalls,
  describir: (recall) => recall.titulo,
});
