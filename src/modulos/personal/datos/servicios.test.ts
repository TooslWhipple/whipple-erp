import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import type { DatosDeEmpleado } from "../dominio/tipos";
import { repoCursos, repoEmpleados, repoParticipaciones } from "./repositorios";
import {
  darDeBajaEmpleado,
  guardarCurso,
  guardarEmpleado,
  programarParticipacion,
  reactivarEmpleado,
  registrarResultado,
} from "./servicios";

const HOY = "2026-12-07";

function datos(parcial: Partial<DatosDeEmpleado> = {}): DatosDeEmpleado {
  return {
    nombre: "Lorena Garza Salinas",
    puesto: "Auxiliar de almacén",
    departamento: "Compras y almacén",
    zona: "San Nicolás",
    sueldoMensual: 16_000,
    ingreso: "2026-11-02",
    ...parcial,
  };
}

async function unEmpleadoActivo() {
  return (await repoEmpleados.listar()).find((e) => e.activo && !e.usuarioId);
}

async function unCursoActivo() {
  return (await repoCursos.listar()).find((c) => c.activo);
}

describe("servicios de personal", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("el empleado nuevo recibe el número siguiente y queda en la sucursal activa", async () => {
    const numeros = (await repoEmpleados.listarTodas()).map((e) => Number(e.numero));
    const nuevo = await guardarEmpleado(datos());
    expect(Number(nuevo.numero)).toBe(Math.max(...numeros) + 1);
    expect(nuevo.numero).toHaveLength(4);
    expect(nuevo.sucursalId).toBe("suc-001");
    expect(nuevo.activo).toBe(true);
  });

  it("rechaza un sueldo en cero y un ingreso futuro", async () => {
    await expect(guardarEmpleado(datos({ sueldoMensual: 0 }))).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(guardarEmpleado(datos({ ingreso: sumarDias(HOY, 1) }))).rejects.toThrow(
      ErrorDeNegocio,
    );
  });

  it("dar de baja conserva la fila, y reactivar la vuelve a activar", async () => {
    const nuevo = await guardarEmpleado(datos());
    const baja = await darDeBajaEmpleado(nuevo.id);
    expect(baja.activo).toBe(false);
    expect(await repoEmpleados.obtener(nuevo.id)).toBeDefined();
    await expect(darDeBajaEmpleado(nuevo.id)).rejects.toThrow(ErrorDeNegocio);
    expect((await reactivarEmpleado(nuevo.id)).activo).toBe(true);
  });

  it("no liga un usuario ya ligado a otro empleado ni a uno de un proveedor", async () => {
    const ligado = (await repoEmpleados.listarTodas()).find((e) => e.usuarioId);
    await expect(
      guardarEmpleado(datos({ usuarioId: ligado?.usuarioId })),
    ).rejects.toThrow(/ya está ligado/);
    await expect(guardarEmpleado(datos({ usuarioId: "usr-016" }))).rejects.toThrow(
      /no es personal de la empresa/,
    );
  });

  it("al editar conserva el usuario propio", async () => {
    const ligado = (await repoEmpleados.listar()).find((e) => e.usuarioId);
    if (!ligado) throw new Error("La semilla trae empleados ligados.");
    const editado = await guardarEmpleado(
      datos({ usuarioId: ligado.usuarioId, sueldoMensual: 30_000 }),
      ligado.id,
    );
    expect(editado.usuarioId).toBe(ligado.usuarioId);
    expect(editado.numero).toBe(ligado.numero);
  });

  it("un curso con clave repetida se rechaza y una vigencia con decimales también", async () => {
    const curso = await unCursoActivo();
    await expect(
      guardarCurso({
        clave: ` ${curso?.clave.toLowerCase()} `,
        nombre: "Otro",
        obligatorio: false,
        activo: true,
      }),
    ).rejects.toThrow(/ya es del curso/);
    await expect(
      guardarCurso({
        clave: "NV-01",
        nombre: "Nuevo",
        obligatorio: false,
        vigenciaMeses: 1.5,
        activo: true,
      }),
    ).rejects.toThrow(ErrorDeNegocio);
    const nuevo = await guardarCurso({
      clave: "NV-01",
      nombre: "Nuevo",
      obligatorio: false,
      vigenciaMeses: 12,
      activo: true,
    });
    expect(nuevo.vigenciaMeses).toBe(12);
  });

  it("programar para ayer se rechaza; para hoy queda en la sucursal del empleado y no se duplica", async () => {
    const empleado = await unEmpleadoActivo();
    const curso = await unCursoActivo();
    if (!empleado || !curso) throw new Error("La semilla trae empleados y cursos.");
    const entrada = { empleadoId: empleado.id, cursoId: curso.id, programadaPara: HOY };
    await expect(
      programarParticipacion({ ...entrada, programadaPara: sumarDias(HOY, -1) }),
    ).rejects.toThrow(ErrorDeNegocio);
    const nueva = await programarParticipacion(entrada);
    expect(nueva.sucursalId).toBe(empleado.sucursalId);
    await expect(programarParticipacion(entrada)).rejects.toThrow(/ya tiene programado/);
  });

  it("no programa a un empleado dado de baja", async () => {
    const nuevo = await guardarEmpleado(datos());
    await darDeBajaEmpleado(nuevo.id);
    const curso = await unCursoActivo();
    if (!curso) throw new Error("La semilla trae cursos.");
    await expect(
      programarParticipacion({
        empleadoId: nuevo.id,
        cursoId: curso.id,
        programadaPara: HOY,
      }),
    ).rejects.toThrow(/dado de baja/);
  });

  it("registrar no cumplida exige causa, la cumplida no la lleva y una futura no se registra", async () => {
    const empleado = await unEmpleadoActivo();
    const curso = await unCursoActivo();
    if (!empleado || !curso) throw new Error("La semilla trae empleados y cursos.");
    const deHoy = await programarParticipacion({
      empleadoId: empleado.id,
      cursoId: curso.id,
      programadaPara: HOY,
    });
    await expect(
      registrarResultado({ id: deHoy.id, resultado: "NO_CUMPLIDA" }),
    ).rejects.toThrow(/causa/);
    await expect(
      registrarResultado({ id: deHoy.id, resultado: "CUMPLIDA", causa: "OTRA" }),
    ).rejects.toThrow(/no lleva causa/);
    const registrada = await registrarResultado({
      id: deHoy.id,
      resultado: "NO_CUMPLIDA",
      causa: "REPROGRAMACION",
    });
    expect(registrada.causa).toBe("REPROGRAMACION");
    expect(registrada.registradaEn).toBeDefined();
    await expect(
      registrarResultado({ id: deHoy.id, resultado: "CUMPLIDA" }),
    ).rejects.toThrow(/ya tiene su resultado/);

    const futura = await programarParticipacion({
      empleadoId: empleado.id,
      cursoId: curso.id,
      programadaPara: sumarDias(HOY, 5),
    });
    await expect(
      registrarResultado({ id: futura.id, resultado: "CUMPLIDA" }),
    ).rejects.toThrow(/aún no llega/);
    expect((await repoParticipaciones.obtener(futura.id))?.resultado).toBeUndefined();
  });
});
