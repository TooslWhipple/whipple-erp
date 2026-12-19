import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { alternarReporteProgramado } from "./datos/servicios";
import { TIPO_DIARIO_DE_DIRECCION, type ReporteProgramado } from "./dominio";
import {
  RESUMEN_MODULO_APAGADO,
  RESUMEN_NO_TOCA_HOY,
  tareaDeReporte,
  tareasDeReportesProgramados,
} from "./tareas";

/** Lunes. */
const HOY = "2026-12-07";
const original = storeConfiguracion.getState();

beforeEach(() => prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: "suc-001" }));
afterEach(() =>
  storeConfiguracion.setState({
    solucionesActivas: original.solucionesActivas,
    modulosActivos: original.modulosActivos,
  }),
);

function reporte(parcial: Partial<ReporteProgramado>): ReporteProgramado {
  return {
    id: "rpg-0100",
    nombre: "Cartera de prueba",
    tipo: "antiguedad-cobrar",
    frecuencia: "DIARIA",
    hora: "08:00",
    destinatarioIds: ["usr-001", "usr-003"],
    activo: true,
    creadoEn: `${HOY}T00:00:00-06:00`,
    actualizadoEn: `${HOY}T00:00:00-06:00`,
    ...parcial,
  };
}

async function mensajesDe(id: string) {
  return (await repoMensajes.listarTodas()).filter((m) => m.origen.id === id);
}

describe("tareas de reportes programados", () => {
  it("un semanal que no toca hoy no envía nada y dice «No toca hoy»", async () => {
    const tarea = tareaDeReporte(reporte({ frecuencia: "SEMANAL", diaDeSemana: 2 }), {
      forzar: false,
    });
    expect(await tarea.ejecutar(HOY)).toBe(RESUMEN_NO_TOCA_HOY);
    expect(await mensajesDe("rpg-0100")).toEqual([]);
  });

  it("forzar un semanal que no toca hoy sí envía", async () => {
    const tarea = tareaDeReporte(reporte({ frecuencia: "SEMANAL", diaDeSemana: 2 }), {
      forzar: true,
    });
    expect(await tarea.ejecutar(HOY)).toBe("2 enviados");
    expect(await mensajesDe("rpg-0100")).toHaveLength(2);
  });

  it("un diario de finanzas envía un correo por destinatario con la sucursal en el asunto", async () => {
    const tarea = tareaDeReporte(reporte({}), { forzar: false });
    expect(tarea.clave).toBe("tablero.reporte-rpg-0100");
    expect(tarea.solucion).toBe("reportes-programados");
    expect(await tarea.ejecutar(HOY)).toBe("2 enviados");
    const mensajes = await mensajesDe("rpg-0100");
    expect(mensajes.map((m) => m.estado)).toEqual(["ENVIADO", "ENVIADO"]);
    for (const mensaje of mensajes) {
      expect(mensaje.canal).toBe("CORREO");
      expect(mensaje.automatico).toBe(true);
      expect(mensaje.origen).toEqual({
        modulo: "tablero",
        id: "rpg-0100",
        etiqueta: "Cartera de prueba",
      });
      expect(mensaje.asunto).toContain("Matriz Monterrey");
      expect(mensaje.sucursalId).toBe("suc-001");
    }
  });

  it("un destinatario sin correo cuenta como fallido sin detener a los demás", async () => {
    await repoUsuarios.actualizar("usr-003", { correo: "" });
    const tarea = tareaDeReporte(reporte({ destinatarioIds: ["usr-003", "usr-001"] }), {
      forzar: false,
    });
    expect(await tarea.ejecutar(HOY)).toBe("1 enviado · 1 fallido");
    const mensajes = await mensajesDe("rpg-0100");
    expect(mensajes.map((m) => m.estado).sort()).toEqual(["ENVIADO", "FALLIDO"]);
  });

  it("un destinatario cuyo rol no tiene el permiso del reporte cuenta como «sin permiso» y no recibe correo", async () => {
    const tarea = tareaDeReporte(reporte({ destinatarioIds: ["usr-001", "usr-010"] }), {
      forzar: false,
    });
    expect(await tarea.ejecutar(HOY)).toBe("1 enviado · 1 fallido (1 sin permiso)");
    const mensajes = await mensajesDe("rpg-0100");
    expect(mensajes.map((m) => m.destinatario.nombre)).toEqual([
      "Alejandro Garza Treviño",
    ]);
  });

  it("el cuerpo no queda FALLIDO por variables aunque un cliente o el nombre traigan llaves", async () => {
    for (const cliente of await repoClientes.listarTodas()) {
      await repoClientes.actualizar(cliente.id, {
        nombre: `${cliente.nombre} {{nombre}}`,
      });
    }
    const tarea = tareaDeReporte(
      reporte({
        nombre: "Ventas {{x}}",
        tipo: "ventas-por-cliente",
        destinatarioIds: ["usr-001"],
      }),
      { forzar: false },
    );
    expect(await tarea.ejecutar(HOY)).toBe("1 enviado");
    const [mensaje] = await mensajesDe("rpg-0100");
    expect(mensaje.estado).toBe("ENVIADO");
    expect(mensaje.cuerpo).toContain("{ {nombre} }");
    expect(mensaje.cuerpo).not.toContain("{{");
    expect(mensaje.asunto).not.toContain("{{");
  });

  it("un reporte cuyo módulo está apagado dice «Módulo apagado» y no envía", async () => {
    storeConfiguracion.setState({
      modulosActivos: original.modulosActivos.filter((m) => m !== "finanzas"),
    });
    const tarea = tareaDeReporte(reporte({}), { forzar: true });
    expect(await tarea.ejecutar(HOY)).toBe(RESUMEN_MODULO_APAGADO);
    expect(await mensajesDe("rpg-0100")).toEqual([]);
  });

  it("el diario de dirección siempre está disponible y llega a quien ve los reportes programados", async () => {
    storeConfiguracion.setState({
      solucionesActivas: original.solucionesActivas.filter((s) => s !== "app-de-reparto"),
    });
    const tarea = tareaDeReporte(
      reporte({
        tipo: TIPO_DIARIO_DE_DIRECCION,
        destinatarioIds: ["usr-001", "usr-003"],
      }),
      { forzar: false },
    );
    expect(await tarea.ejecutar(HOY)).toBe("1 enviado · 1 fallido (1 sin permiso)");
    const [mensaje] = await mensajesDe("rpg-0100");
    expect(mensaje.cuerpo).toContain("Entregas a tiempo (empresa): Sin dato");
  });

  it("una definición desactivada no genera tarea", async () => {
    const antes = await tareasDeReportesProgramados();
    expect(antes.map((t) => t.clave)).toContain("tablero.reporte-rpg-0001");
    await alternarReporteProgramado("rpg-0001");
    const despues = await tareasDeReportesProgramados();
    expect(despues).toHaveLength(antes.length - 1);
    expect(despues.map((t) => t.clave)).not.toContain("tablero.reporte-rpg-0001");
  });
});
