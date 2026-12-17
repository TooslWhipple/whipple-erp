import { describe, expect, it } from "vitest";

import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";

import {
  causaPrincipal,
  participacionesDelPeriodo,
  resumenDeCumplimiento,
} from "../dominio/cumplimiento";
import { CARGAS_SOCIALES_POR_OMISION, esUsuarioInterno } from "../dominio/plantilla";
import { certificacionesPorVencer } from "../dominio/vigencias";
import {
  semillaCursos,
  semillaEmpleados,
  semillaParametros,
  semillaParticipaciones,
} from "./semillas";

const FECHAS = ["2026-12-07", "2027-03-01", "2026-07-31", "2028-02-29"];

describe.each(FECHAS)("semillas de personal sembradas el %s", (hoy) => {
  const empleados = semillaEmpleados(hoy);
  const cursos = semillaCursos(hoy);
  const participaciones = semillaParticipaciones(hoy);
  const parametros = semillaParametros(hoy);

  it("caben en el presupuesto y no repiten ids ni números de empleado", () => {
    expect(empleados.length).toBeGreaterThanOrEqual(38);
    expect(empleados.length).toBeLessThanOrEqual(42);
    expect(cursos).toHaveLength(8);
    expect(participaciones.length).toBeGreaterThanOrEqual(240);
    expect(participaciones.length).toBeLessThanOrEqual(280);
    for (const filas of [empleados, cursos, participaciones, parametros]) {
      expect(filas.length).toBeLessThanOrEqual(300);
      expect(new Set(filas.map((f) => f.id)).size).toBe(filas.length);
    }
    expect(new Set(empleados.map((e) => e.numero)).size).toBe(empleados.length);
  });

  it("liga a los usuarios internos que existen, y solo a ellos", () => {
    const usuarios = semillaUsuarios(hoy);
    const ligados = empleados.flatMap((e) => (e.usuarioId ? [e.usuarioId] : []));
    expect(new Set(ligados).size).toBe(ligados.length);
    for (const usuarioId of ligados) {
      const usuario = usuarios.find((u) => u.id === usuarioId);
      expect(usuario).toBeDefined();
      expect(usuario && esUsuarioInterno(usuario)).toBe(true);
    }
    expect(ligados).toHaveLength(usuarios.filter(esUsuarioInterno).length);
  });

  it("reparte la plantilla en las dos sucursales con ocho departamentos y tres zonas por sucursal", () => {
    expect(new Set(empleados.map((e) => e.departamento)).size).toBe(8);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      const deLaSucursal = empleados.filter((e) => e.sucursalId === sucursalId);
      expect(deLaSucursal.length).toBeGreaterThan(0);
      expect(new Set(deLaSucursal.map((e) => e.zona)).size).toBe(3);
    }
    for (const empleado of empleados) {
      expect(empleado.sueldoMensual).toBeGreaterThanOrEqual(12_000);
      expect(empleado.sueldoMensual).toBeLessThanOrEqual(85_000);
      expect(empleado.ingreso < hoy).toBe(true);
    }
  });

  it("el cumplimiento sembrado está entre 65 % y 80 %, con la reprogramación como causa principal", () => {
    const total = resumenDeCumplimiento(participaciones, hoy);
    expect(total.porcentaje).toBeGreaterThanOrEqual(0.65);
    expect(total.porcentaje).toBeLessThanOrEqual(0.8);
    expect(causaPrincipal(participaciones)).toBe("REPROGRAMACION");
    const { delPeriodo, futuras } = participacionesDelPeriodo(participaciones, hoy);
    const delPeriodoResumen = resumenDeCumplimiento(delPeriodo, hoy);
    expect(delPeriodoResumen.porcentaje).toBeGreaterThanOrEqual(0.65);
    expect(delPeriodoResumen.porcentaje).toBeLessThanOrEqual(0.8);
    expect(delPeriodoResumen.porRegistrar).toBeGreaterThan(0);
    expect(futuras.length).toBeGreaterThan(0);
  });

  it("cada sucursal tiene sus certificaciones por vencer y vencidas, dentro del tope", () => {
    const lista = certificacionesPorVencer(empleados, cursos, participaciones, hoy);
    const cuenta = (sucursalId: string, estado: "POR_VENCER" | "VENCIDA") =>
      lista.filter((c) => c.empleado.sucursalId === sucursalId && c.estado === estado)
        .length;
    const [matriz, guadalajara] = IDS_SUCURSALES_DEMO;
    expect(cuenta(matriz, "POR_VENCER")).toBeGreaterThanOrEqual(2);
    expect(cuenta(matriz, "VENCIDA")).toBeGreaterThanOrEqual(1);
    expect(cuenta(guadalajara, "POR_VENCER")).toBeGreaterThanOrEqual(1);
    for (const sucursalId of IDS_SUCURSALES_DEMO) {
      expect(cuenta(sucursalId, "POR_VENCER")).toBeLessThanOrEqual(5);
      expect(cuenta(sucursalId, "VENCIDA")).toBeLessThanOrEqual(3);
    }
  });

  it("ninguna participación apunta a un empleado o curso inexistente, y es de la sucursal del empleado", () => {
    for (const participacion of participaciones) {
      const empleado = empleados.find((e) => e.id === participacion.empleadoId);
      expect(empleado?.sucursalId).toBe(participacion.sucursalId);
      expect(cursos.some((c) => c.id === participacion.cursoId)).toBe(true);
      expect(participacion.programadaPara >= (empleado?.ingreso ?? "")).toBe(true);
    }
  });

  it("hay exactamente una fila de parámetros y vale 0.32", () => {
    expect(parametros).toHaveLength(1);
    expect(parametros[0].cargasSociales).toBe(CARGAS_SOCIALES_POR_OMISION);
    expect(CARGAS_SOCIALES_POR_OMISION).toBe(0.32);
  });
});
