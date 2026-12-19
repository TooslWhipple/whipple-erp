import { beforeEach, describe, expect, it } from "vitest";

import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias, sumarMeses } from "@/nucleo/fechas";

import { HITOS_DE_TRAZABILIDAD } from "../dominio/trazabilidad";
import {
  CLIENTE_GENERADOR_DEMO_ID,
  CLIENTES_GENERADORES_DEMO,
  SERVICIO_PENDIENTE_DEMO_ID,
} from "./demo";
import { leerTableroDeRecoleccion, mesAlAbrir, mesEnElTablero } from "./lectura";
import { tareaAsignarRecoleccion } from "../tareas";
import { iniciarRecoleccion, programarServicio } from "./servicios";

const HOY = "2026-12-07";
const MES = "2026-12";

describe("leerTableroDeRecoleccion", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("el cliente demo trae el recolectado de ayer con cuatro hitos, indicadores del mes y un mes anterior", async () => {
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(tablero.cliente?.nombre).toMatch(/Valle Oriente/);
    expect(tablero.ultimo?.servicio.estado).toBe("EN_PLANTA");
    expect(tablero.ultimo?.eventos).toHaveLength(HITOS_DE_TRAZABILIDAD.length);
    expect(tablero.ultimo?.eventos.at(-1)?.fecha).toBe(sumarDias(HOY, -1));
    expect(tablero.indicadores.kg).toBeGreaterThan(0);
    expect(tablero.indicadores.co2eKg).toBeGreaterThan(0);
    expect(tablero.meses).toContain(sumarMeses(HOY, -1).slice(0, 7));
    expect(tablero.meses.at(-1)).toBe(MES);
    expect(tablero.acumulado.at(-1)?.kg).toBe(tablero.indicadores.kg);
    expect(
      tablero.serviciosDelMes.some((f) => f.servicio.id === SERVICIO_PENDIENTE_DEMO_ID),
    ).toBe(true);
    expect(tablero.activo).toBeUndefined();
  });

  it("sin cliente elegido abre el demo si está en la sucursal y, si no, el primero", async () => {
    expect((await leerTableroDeRecoleccion(undefined, MES, HOY)).cliente?.id).toBe(
      CLIENTE_GENERADOR_DEMO_ID,
    );
    prepararDatosDePrueba({ sucursalActivaId: "suc-002" });
    const tablero = await leerTableroDeRecoleccion(undefined, MES, HOY);
    expect(tablero.cliente?.id).toBe(tablero.clientes[0].id);
    expect(tablero.indicadores.kg).toBeGreaterThan(0);
  });

  it("solo lista los clientes generadores de la sucursal activa", async () => {
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    const deLaMatriz = CLIENTES_GENERADORES_DEMO.filter(
      (c) => c.sucursalId === "suc-001",
    );
    expect(tablero.clientes.map((c) => c.id).sort()).toEqual(
      deLaMatriz.map((c) => c.clienteId).sort(),
    );
  });

  it("con la sucursal suc-002 activa no aparecen los clientes que solo tienen servicios en suc-001", async () => {
    prepararDatosDePrueba({ sucursalActivaId: "suc-002" });
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(tablero.clientes.some((c) => c.id === CLIENTE_GENERADOR_DEMO_ID)).toBe(false);
    expect(tablero.clientes).toHaveLength(3);
    expect(tablero.cliente).toBeUndefined();
    expect(tablero.indicadores.kg).toBe(0);
  });

  it("un cliente sin servicios trae ceros y sin error", async () => {
    const tablero = await leerTableroDeRecoleccion("cli-0001", MES, HOY);
    expect(tablero.indicadores).toEqual({
      kg: 0,
      toneladas: 0,
      co2eKg: 0,
      variacion: undefined,
    });
    expect(tablero.meses).toEqual([MES]);
    expect(tablero.activo).toBeUndefined();
    expect(tablero.ultimo).toBeUndefined();
    expect(tablero.serviciosDelMes).toEqual([]);
  });

  it("un mes sin recolecciones trae listas vacías", async () => {
    const tablero = await leerTableroDeRecoleccion(
      CLIENTE_GENERADOR_DEMO_ID,
      "2026-01",
      HOY,
    );
    expect(tablero.acumulado).toEqual([]);
    expect(tablero.barras).toEqual([]);
    expect(tablero.distribucion).toEqual({ MANEJO_ESPECIAL: [], PELIGROSO: [] });
    expect(tablero.serviciosDelMes).toEqual([]);
    expect(tablero.indicadores.kg).toBe(0);
  });

  it("un pendiente programado para el mes siguiente se ve en la tabla del mes de hoy, con su fecha programada", async () => {
    const siguiente = await programarServicio({
      clienteId: CLIENTE_GENERADOR_DEMO_ID,
      fecha: sumarMeses(HOY, 1),
      tiposDeResiduo: ["carton"],
    });
    const tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(tablero.meses.at(-1)).toBe(MES);
    expect(
      tablero.serviciosDelMes.find((f) => f.servicio.id === siguiente.id)?.fecha,
    ).toBe(sumarMeses(HOY, 1));
  });

  it("el mes del tablero de una fecha no pasa del mes de hoy", () => {
    expect(mesEnElTablero(sumarMeses(HOY, 1), HOY)).toBe(MES);
    expect(mesEnElTablero(HOY, HOY)).toBe(MES);
    expect(mesEnElTablero(sumarMeses(HOY, -1), HOY)).toBe(
      sumarMeses(HOY, -1).slice(0, 7),
    );
  });

  it("un cliente sin recolecciones con un pendiente del mes anterior tiene ese mes en el selector y el servicio en su tabla", async () => {
    const finDelMesAnterior = sumarDias(`${MES}-01`, -1);
    const pendiente = await conContextoDatos({ hoy: finDelMesAnterior }, () =>
      programarServicio({
        clienteId: "cli-0001",
        fecha: finDelMesAnterior,
        tiposDeResiduo: ["carton"],
      }),
    );
    const mesAnterior = finDelMesAnterior.slice(0, 7);
    const tablero = await leerTableroDeRecoleccion("cli-0001", mesAnterior, HOY);
    expect(tablero.meses).toEqual([mesAnterior, MES]);
    expect(tablero.serviciosDelMes.map((f) => f.servicio.id)).toEqual([pendiente.id]);
    expect(mesAlAbrir(pendiente.fecha, tablero.meses, HOY)).toBe(mesAnterior);
  });

  it("al abrir un servicio el mes queda dentro de los meses del tablero", () => {
    const anterior = sumarMeses(HOY, -1);
    expect(mesAlAbrir(anterior, [anterior.slice(0, 7), MES], HOY)).toBe(
      anterior.slice(0, 7),
    );
    expect(mesAlAbrir(anterior, [MES], HOY)).toBe(MES);
    expect(mesAlAbrir(sumarMeses(HOY, 1), [MES], HOY)).toBe(MES);
  });

  it("el servicio activo es el más reciente asignado o en camino, con su ruta y su llegada", async () => {
    await tareaAsignarRecoleccion.ejecutar(HOY);
    const posterior = await programarServicio({
      clienteId: CLIENTE_GENERADOR_DEMO_ID,
      fecha: sumarDias(HOY, 2),
      tiposDeResiduo: ["carton"],
    });
    let tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(tablero.activo?.servicio.id).toBe(SERVICIO_PENDIENTE_DEMO_ID);
    expect(tablero.activo?.ruta?.id).toBe(tablero.activo?.servicio.rutaId);
    expect(tablero.activo?.llegada).toMatchObject({
      orden: 1,
      hora: expect.stringMatching(/^\d\d:\d\d$/),
    });
    await iniciarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, true);
    tablero = await leerTableroDeRecoleccion(CLIENTE_GENERADOR_DEMO_ID, MES, HOY);
    expect(tablero.activo?.servicio.estado).toBe("EN_CAMINO");
    expect(
      tablero.serviciosDelMes.find((f) => f.servicio.id === posterior.id)?.ruta,
    ).toBeUndefined();
  });
});
