import { beforeEach, describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";

import {
  cargarContextoDeInteligencia,
  type ContextoDeInteligencia,
} from "../datos/inteligencia";
import type { EncuestaDeSatisfaccion } from "../dominio/encuestas";
import { HOY, encuestasCon, textoDeRespuesta, unaEncuesta } from "../dominio/fixtures";
import { emparejar } from "../dominio/motor";
import { MAXIMO_DE_FILAS } from "../dominio/respuestas";
import { INTENCIONES_DE_INTELIGENCIA } from "./intenciones";

function contexto(encuestas: readonly EncuestaDeSatisfaccion[]): ContextoDeInteligencia {
  return {
    hoy: HOY,
    encuestas,
    nombreDeCliente: (id) => (id === "cli-0001" ? "Cliente Uno" : id),
    nombreDeSucursal: (id) => (id === "suc-001" ? "Matriz" : "Guadalajara"),
  };
}

function responder(id: string, datos: ContextoDeInteligencia) {
  const intencion = INTENCIONES_DE_INTELIGENCIA.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

const CON_CAIDA = [
  ...encuestasCon([9, 9, 9, 7, 7], { tema: "ENTREGA", fecha: "2026-10-15" }),
  ...encuestasCon([9, 7, 7, 7, 7], { tema: "ENTREGA", fecha: "2026-11-10" }),
];

describe("intenciones del centro de inteligencia", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: null }));

  it("son cinco, de los perfiles comercial y dirección", () => {
    expect(INTENCIONES_DE_INTELIGENCIA.map((i) => i.id)).toEqual([
      "satisfaccion",
      "tema",
      "detractores",
      "sucursal",
      "comentarios",
    ]);
    for (const { perfiles } of INTENCIONES_DE_INTELIGENCIA) {
      expect(perfiles).toEqual(["COMERCIAL", "DIRECCION"]);
    }
  });

  it("cada pregunta sugerida se empareja con su propia intención", () => {
    for (const intencion of INTENCIONES_DE_INTELIGENCIA) {
      expect(emparejar(intencion.pregunta, INTENCIONES_DE_INTELIGENCIA)?.id).toBe(
        intencion.id,
      );
    }
    expect(emparejar("¿qué tema preocupa?", INTENCIONES_DE_INTELIGENCIA)?.id).toBe(
      "tema",
    );
  });

  it("la satisfacción dice el NPS, los porcentajes y cada mes", () => {
    const respuesta = responder("satisfaccion", contexto(encuestasCon([9, 9, 7, 3])));
    expect(respuesta.titulo).toBe("NPS de 25 con 4 respuestas");
    expect(respuesta.resumen).toContain("50% son promotores y 25% detractores");
    expect(respuesta.filas).toHaveLength(6);
    expect(respuesta.filas[0]).toEqual({ etiqueta: "jul 2026", valor: "Sin respuestas" });
    expect(respuesta.filas[5]).toEqual({
      etiqueta: "dic 2026",
      valor: "NPS 25 · 4 respuestas",
    });
  });

  it("nombra el tema que más cae con su caída y, si ninguno baja, lo dice", () => {
    expect(responder("tema", contexto(CON_CAIDA)).titulo).toBe(
      "Entrega es el tema que más cae: 40 puntos menos",
    );
    expect(responder("tema", contexto(encuestasCon([9, 9])))).toMatchObject({
      resumen: "Ningún tema bajó el último mes completo.",
      filas: [],
    });
  });

  it("los detractores salen con su cliente y sus días, primero el más antiguo", () => {
    const detractor = (dias: number) =>
      unaEncuesta({ calificacion: 3, fecha: sumarDias(HOY, -dias) });
    const respuesta = responder("detractores", contexto([detractor(9), detractor(30)]));
    expect(respuesta.titulo).toBe("2 detractores sin seguimiento");
    expect(respuesta.filas.map((f) => [f.etiqueta, f.valor])).toEqual([
      ["Cliente Uno · Atención", "30 días"],
      ["Cliente Uno · Atención", "9 días"],
    ]);
    expect(responder("detractores", contexto([detractor(7)])).resumen).toBe(
      "Ningún detractor lleva más de 7 días sin seguimiento.",
    );
  });

  it("la peor sucursal sale por su nombre y con una sola lo dice", () => {
    const matriz = encuestasCon([9, 9]);
    expect(responder("sucursal", contexto(matriz)).resumen).toBe(
      "Solo ves una sucursal.",
    );
    const dos = [...matriz, ...encuestasCon([7], { sucursalId: "suc-002" })];
    const respuesta = responder("sucursal", contexto(dos));
    expect(respuesta.titulo).toBe("Guadalajara tiene el NPS más bajo");
    expect(respuesta.filas.map((f) => f.valor)).toEqual([
      "NPS 0 · 1 respuesta",
      "NPS 100 · 2 respuestas",
    ]);
  });

  it("trae los cinco comentarios más recientes y, sin ninguno, lo dice", () => {
    const comentadas = Array.from({ length: 7 }, (_, i) =>
      unaEncuesta({ fecha: sumarDias(HOY, -i), comentario: `Comentario ${i}` }),
    );
    const respuesta = responder("comentarios", contexto([...comentadas].reverse()));
    expect(respuesta.titulo).toBe("5 comentarios recientes");
    expect(respuesta.filas[0].etiqueta).toBe("Cliente Uno, 07 dic 2026: «Comentario 0»");
    expect(responder("comentarios", contexto([unaEncuesta()])).resumen).toBe(
      "Nadie dejó un comentario en el periodo.",
    );
  });

  it("sin respuestas en el periodo, todas lo dicen", () => {
    for (const intencion of INTENCIONES_DE_INTELIGENCIA) {
      expect(intencion.responder(contexto([])), intencion.id).toMatchObject({
        resumen: "No hay respuestas en el periodo.",
        filas: [],
        faltantes: [],
      });
    }
  });

  it("con las semillas responde todo, cita su pantalla y no nombra un sistema de origen", async () => {
    const sembrado = await cargarContextoDeInteligencia();
    for (const intencion of INTENCIONES_DE_INTELIGENCIA) {
      const respuesta = intencion.responder(sembrado);
      expect(respuesta.filas.length, intencion.id).toBeGreaterThan(0);
      expect(respuesta.filas.length, intencion.id).toBeLessThanOrEqual(
        MAXIMO_DE_FILAS + 1,
      );
      expect(respuesta.fuentes.map((f) => f.ruta)).toEqual(["/copiloto/inteligencia"]);
      for (const { etiqueta, ruta } of respuesta.fuentes) {
        expect(resolverRuta(ruta, MODULOS)?.item, ruta).toMatchObject({ etiqueta, ruta });
      }
      expect(sistemasEn(`${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`)).toEqual(
        [],
      );
    }
  });

  it("con una sucursal activa solo lee las suyas", async () => {
    prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: "suc-001" });
    const { encuestas } = await cargarContextoDeInteligencia();
    expect(new Set(encuestas.map((e) => e.sucursalId))).toEqual(new Set(["suc-001"]));
  });
});
