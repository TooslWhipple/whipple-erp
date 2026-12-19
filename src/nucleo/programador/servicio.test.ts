import { Circle } from "lucide-react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { crearAlmacenMemoria, type Almacen } from "../datos/almacen";
import type { ContextoDatos } from "../datos/contexto";
import type { EventoBitacora } from "../datos/eventos";
import type { IdSolucion } from "../modulos/soluciones";
import type { IdModulo, ManifiestoModulo } from "../modulos/tipos";

import type { TareaProgramada } from "./tipos";

const CONTEXTO: ContextoDatos = {
  usuarioId: "usr-001",
  sucursalActivaId: "suc-001",
  hoy: "2026-12-07",
  ahora: "2026-12-07T10:00:00-06:00",
};

let almacen: Almacen;

/** Cada carga recarga los módulos (como abrir la aplicación de nuevo) sobre el mismo almacén. */
async function cargar(contexto: ContextoDatos = CONTEXTO) {
  vi.resetModules();
  const datos = await import("../datos/almacen");
  datos.configurarAlmacen(almacen);
  const ctx = await import("../datos/contexto");
  ctx.configurarContextoDatos(() => contexto);
  const servicio = await import("./servicio");
  const mensajeria = await import("../mensajeria/servicio");
  return { ...servicio, repoMensajes: mensajeria.repoMensajes };
}

function manifiesto(
  tareas: readonly TareaProgramada[],
  id: IdModulo = "finanzas",
): ManifiestoModulo {
  return {
    id,
    nombre: id,
    descripcion: "",
    icono: Circle,
    area: "Plataforma",
    esencial: false,
    requiere: [],
    navegacion: [],
    recursos: [],
    soluciones: [],
    tareas: async () => tareas,
  };
}

function tarea(
  clave: string,
  ejecutar: TareaProgramada["ejecutar"],
  solucion?: IdSolucion,
): TareaProgramada {
  return {
    clave,
    etiqueta: clave,
    modulo: "finanzas",
    ...(solucion ? { solucion } : {}),
    ejecutar,
  };
}

const TODAS: IdSolucion[] = ["cuentas-por-cobrar-y-pagar", "buzon-sat"];

function bitacora(): EventoBitacora[] {
  return almacen.leer<EventoBitacora>("nucleo.bitacora") ?? [];
}

beforeEach(() => {
  almacen = crearAlmacenMemoria();
});

describe("ejecutarPendientes", () => {
  it("una tarea corre una vez al día, aunque la aplicación se abra otra vez", async () => {
    let corridas = 0;
    const t = tarea("finanzas.a", async () => {
      corridas += 1;
      return "listo";
    });

    const primera = await cargar();
    const hechas = await primera.ejecutarPendientes(
      [manifiesto([t])],
      ["finanzas"],
      TODAS,
    );
    expect(hechas).toHaveLength(1);
    expect(hechas[0]).toMatchObject({
      clave: "finanzas.a",
      fecha: "2026-12-07",
      automatica: true,
    });
    expect(hechas[0].resumen).toBe(
      "Matriz Monterrey: listo; Sucursal Guadalajara: listo",
    );
    const porSucursal = corridas;
    expect(porSucursal).toBe(2);

    const segunda = await cargar();
    expect(
      await segunda.ejecutarPendientes([manifiesto([t])], ["finanzas"], TODAS),
    ).toEqual([]);
    expect(corridas).toBe(porSucursal);
  });

  it("una tarea que lanza no impide la siguiente y deja el error como resumen", async () => {
    const mala = tarea("finanzas.a", async () => {
      throw new Error("se cayó");
    });
    let buena = 0;
    const siguiente = tarea("finanzas.b", async () => {
      buena += 1;
      return "ok";
    });
    const { ejecutarPendientes } = await cargar();
    const hechas = await ejecutarPendientes(
      [manifiesto([siguiente, mala])],
      ["finanzas"],
      TODAS,
    );
    expect(hechas.map((h) => h.clave)).toEqual(["finanzas.a", "finanzas.b"]);
    expect(hechas[0].resumen).toContain("error: se cayó");
    expect(buena).toBe(2);
  });

  it("dos llamadas simultáneas ejecutan la tarea una sola vez", async () => {
    let corridas = 0;
    const t = tarea("finanzas.a", async () => {
      corridas += 1;
      return "ok";
    });
    const { ejecutarPendientes } = await cargar();
    const modulos = [manifiesto([t])];
    const [a, b] = await Promise.all([
      ejecutarPendientes(modulos, ["finanzas"], TODAS),
      ejecutarPendientes(modulos, ["finanzas"], TODAS),
    ]);
    expect(a).toBe(b);
    expect(corridas).toBe(2);
  });

  it("sin tareas devuelve vacío y no escribe", async () => {
    const { ejecutarPendientes, repoEjecuciones } = await cargar();
    expect(await ejecutarPendientes([manifiesto([])], ["finanzas"], TODAS)).toEqual([]);
    expect(await repoEjecuciones.listarTodas()).toEqual([]);
    expect(bitacora()).toEqual([]);
  });

  it("una tarea de una solución apagada no corre", async () => {
    let corridas = 0;
    const t = tarea(
      "finanzas.a",
      async () => {
        corridas += 1;
        return "ok";
      },
      "buzon-sat",
    );
    const { ejecutarPendientes } = await cargar();
    expect(
      await ejecutarPendientes(
        [manifiesto([t])],
        ["finanzas"],
        ["cuentas-por-cobrar-y-pagar"],
      ),
    ).toEqual([]);
    expect(corridas).toBe(0);
  });

  it("una tarea que lee con listar ve solo la sucursal fijada en cada pasada", async () => {
    const { ejecutarPendientes, repoMensajes } = await cargar();
    const base = {
      canal: "WHATSAPP",
      destinatario: { nombre: "A" },
      cuerpo: "",
      origen: { modulo: "ventas", id: "x", etiqueta: "x" },
      automatico: false,
      estado: "ENVIADO",
      enviadoEn: CONTEXTO.ahora,
      creadoEn: CONTEXTO.ahora,
      actualizadoEn: CONTEXTO.ahora,
    };
    almacen.escribir("nucleo.mensajes", [
      { ...base, id: "msj-0001", sucursalId: "suc-001" },
      { ...base, id: "msj-0002", sucursalId: "suc-001" },
      { ...base, id: "msj-0003", sucursalId: "suc-002" },
    ]);
    const t = tarea("finanzas.a", async () =>
      String((await repoMensajes.listar()).length),
    );
    const [hecha] = await ejecutarPendientes([manifiesto([t])], ["finanzas"], TODAS);
    expect(hecha.resumen).toBe("Matriz Monterrey: 2; Sucursal Guadalajara: 1");
  });

  it("si lanza en la primera sucursal sigue con la segunda", async () => {
    const { ejecutarPendientes } = await cargar();
    const t = tarea("finanzas.a", async () => {
      throw new Error("boom");
    });
    const parcial = tarea("finanzas.b", async () => {
      const { contextoDatos } = await import("../datos/contexto");
      if (contextoDatos().sucursalActivaId === "suc-001") {
        throw new Error("boom");
      }
      return "bien";
    });
    const hechas = await ejecutarPendientes(
      [manifiesto([t, parcial])],
      ["finanzas"],
      TODAS,
    );
    expect(hechas[1].resumen).toBe(
      "Matriz Monterrey: error: boom; Sucursal Guadalajara: bien",
    );
  });

  it("sin sucursales activas guarda «Sin sucursales activas»", async () => {
    const { ejecutarPendientes } = await cargar();
    almacen.escribir("nucleo.sucursales", []);
    let corridas = 0;
    const t = tarea("finanzas.a", async () => {
      corridas += 1;
      return "ok";
    });
    const [hecha] = await ejecutarPendientes([manifiesto([t])], ["finanzas"], TODAS);
    expect(hecha.resumen).toBe("Sin sucursales activas");
    expect(corridas).toBe(0);
  });

  it("la corrida automática queda a nombre de sistema", async () => {
    const { ejecutarPendientes } = await cargar();
    await ejecutarPendientes(
      [manifiesto([tarea("finanzas.a", async () => "ok")])],
      ["finanzas"],
      TODAS,
    );
    const eventos = bitacora().filter((e) => e.coleccion === "nucleo.ejecucionesTareas");
    expect(eventos).toHaveLength(1);
    expect(eventos[0].usuarioId).toBe("sistema");
  });
});

describe("ejecutarTarea", () => {
  it("un «Ejecutar ahora» queda a nombre de quien lo pulsó y no cuenta como automática", async () => {
    const { ejecutarTarea, ejecutarPendientes } = await cargar();
    const t = tarea("finanzas.a", async () => "ok");
    const manual = await ejecutarTarea(t, false);
    expect(manual.automatica).toBe(false);
    expect(
      bitacora().filter((e) => e.coleccion === "nucleo.ejecucionesTareas")[0].usuarioId,
    ).toBe("usr-001");
    expect(await ejecutarPendientes([manifiesto([t])], ["finanzas"], TODAS)).toHaveLength(
      1,
    );
  });

  it("las llamadas se serializan: una no empieza antes de que termine la anterior", async () => {
    const { ejecutarTarea } = await cargar();
    const orden: string[] = [];
    const lenta = (nombre: string) =>
      tarea(`finanzas.${nombre}`, async () => {
        orden.push(`inicio ${nombre}`);
        await new Promise((resolver) => setTimeout(resolver, 5));
        orden.push(`fin ${nombre}`);
        return "ok";
      });
    await Promise.all([
      ejecutarTarea(lenta("a"), false),
      ejecutarTarea(lenta("b"), false),
    ]);
    expect(orden).toEqual([
      "inicio a",
      "fin a",
      "inicio a",
      "fin a",
      "inicio b",
      "fin b",
      "inicio b",
      "fin b",
    ]);
  });

  it("conserva solo las 300 ejecuciones más recientes", async () => {
    const { ejecutarTarea, repoEjecuciones } = await cargar();
    const t = tarea("finanzas.a", async () => "ok");
    for (let i = 0; i < 303; i++) {
      await ejecutarTarea(t, false);
    }
    expect(await repoEjecuciones.listarTodas()).toHaveLength(300);
  });
});
