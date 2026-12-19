import { beforeEach, describe, expect, it } from "vitest";

import { claveDeTransito } from "@/modulos/inventario";
import { MODULOS } from "@/modulos/registro";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";

import { cargarContextoDeAbasto, type ContextoDeAbasto } from "../datos/abasto";
import { MOTIVOS_DE_DETENCION } from "../dominio/abasto";
import {
  HOY,
  autorizacion,
  cobertura,
  embarque,
  partida,
  pedido,
  textoDeRespuesta,
} from "../dominio/fixtures";
import { emparejar } from "../dominio/motor";
import { MAXIMO_DE_FILAS } from "../dominio/respuestas";
import { INTENCIONES_DE_ABASTO } from "./intenciones";

function contexto(parcial: Partial<ContextoDeAbasto> = {}): ContextoDeAbasto {
  return {
    hoy: HOY,
    productos: new Map([
      ["prod-0001", "Guante de nitrilo"],
      ["prod-0002", "Casco"],
    ]),
    clientes: new Map([["cli-0001", "Cliente Uno"]]),
    sucursales: new Map([
      ["suc-001", "Matriz"],
      ["suc-002", "Guadalajara"],
    ]),
    coberturas: [
      cobertura({ dias: 7.8, nivel: "REPONER", sugerida: 40 }),
      cobertura({
        productoId: "prod-0002",
        dias: 21.3,
        nivel: "VIGILAR",
        sugerida: 60,
      }),
    ],
    embarques: [embarque(), embarque({ id: "emb-0002", eta: "2026-12-04" })],
    pedidos: {
      pedidos: [
        pedido({ id: "p1", folio: "PED-1", fechaEntrega: "2026-12-01" }),
        pedido({ id: "p2", folio: "PED-2", partidas: [partida({ cantidad: 500 })] }),
        pedido({ id: "p3", folio: "PED-3", fechaEntrega: "2026-12-01" }),
      ],
      autorizaciones: [
        autorizacion({
          origen: { id: "p1", ruta: "/ventas/pedidos", etiqueta: "PED-1" },
        }),
      ],
      semaforos: new Map([["cli-0001", "AL_CORRIENTE"]]),
      existencias: new Map([[claveDeTransito("suc-001", "prod-0001"), 100]]),
      inventariables: new Set(["prod-0001"]),
    },
    faltantes: [],
    ...parcial,
  };
}

function responder(id: string, datos: ContextoDeAbasto) {
  const intencion = INTENCIONES_DE_ABASTO.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

describe("intenciones de abasto", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));

  it("trae las cuatro preguntas en orden, del perfil de compras", () => {
    expect(INTENCIONES_DE_ABASTO.map((i) => i.id)).toEqual([
      "bajo-cobertura",
      "contenedores",
      "pedidos-detenidos",
      "que-comprar",
    ]);
    expect(INTENCIONES_DE_ABASTO.every((i) => i.perfiles?.join() === "COMPRAS")).toBe(
      true,
    );
  });

  it("cada pregunta sugerida se empareja con su propia intención", () => {
    for (const intencion of INTENCIONES_DE_ABASTO) {
      expect(emparejar(intencion.pregunta, INTENCIONES_DE_ABASTO)?.id).toBe(intencion.id);
    }
    expect(emparejar("¿qué contenedores vienen tarde?", INTENCIONES_DE_ABASTO)?.id).toBe(
      "contenedores",
    );
  });

  it("la cobertura dice cuántos productos, cuánto comprar y su fracción del objetivo", () => {
    const respuesta = responder("bajo-cobertura", contexto());
    expect(respuesta.titulo).toBe("2 productos bajo el objetivo de cobertura");
    expect(respuesta.resumen).toContain("comprar 2 productos, 100 piezas");
    expect(respuesta.filas.map((f) => [f.etiqueta, f.tono])).toEqual([
      ["Guante de nitrilo", "rojo"],
      ["Casco", "ambar"],
    ]);
    expect(respuesta.filas[0].progreso).toBeCloseTo(0.26);
  });

  it("con varias sucursales cada producto dice la suya", () => {
    const respuesta = responder(
      "bajo-cobertura",
      contexto({ coberturas: [cobertura(), cobertura({ sucursalId: "suc-002" })] }),
    );
    expect(respuesta.titulo).toBe("1 producto bajo el objetivo de cobertura");
    expect(respuesta.filas.map((f) => f.etiqueta)).toEqual([
      "Guante de nitrilo · Matriz",
      "Guante de nitrilo · Guadalajara",
    ]);
  });

  it("qué comprar ordena por piezas sugeridas", () => {
    expect(
      responder("que-comprar", contexto()).filas.map((f) => [f.etiqueta, f.valor]),
    ).toEqual([
      ["Casco", "60 piezas"],
      ["Guante de nitrilo", "40 piezas"],
    ]);
  });

  it("los contenedores cuentan los retrasados y los ponen primero", () => {
    const respuesta = responder("contenedores", contexto());
    expect(respuesta.titulo).toBe("2 contenedores en curso · 1 embarque con retraso");
    expect(respuesta.filas[0]).toMatchObject({
      etiqueta: "SHP-2026-0001 · Shanghái → Manzanillo",
      valor: "En tránsito · Retraso 3 días",
      tono: "ambar",
    });
    expect(respuesta.filas[1].tono).toBeUndefined();
  });

  it("los detenidos se agrupan por motivo y sus conteos suman el total", () => {
    const respuesta = responder("pedidos-detenidos", contexto());
    expect(respuesta.titulo).toBe("3 pedidos detenidos");
    const motivos = respuesta.filas.filter((f) =>
      MOTIVOS_DE_DETENCION.some((motivo) => motivo === f.etiqueta),
    );
    expect(motivos.map((f) => f.etiqueta)).toEqual([
      "Autorización pendiente",
      "Falta de inventario",
      "Entrega vencida",
    ]);
    expect(motivos.reduce((suma, f) => suma + Number.parseInt(f.valor, 10), 0)).toBe(3);
    expect(respuesta.filas).toHaveLength(6);
  });

  it("los detenidos salen todos con su motivo, aunque pasen del tope de filas", () => {
    const base = contexto();
    const cuantos = MAXIMO_DE_FILAS + 5;
    const respuesta = responder(
      "pedidos-detenidos",
      contexto({
        pedidos: base.pedidos && {
          ...base.pedidos,
          pedidos: Array.from({ length: cuantos }, (_, i) =>
            pedido({ id: `v${i}`, folio: `PED-V${i}`, fechaEntrega: "2026-12-01" }),
          ),
        },
      }),
    );
    expect(respuesta.titulo).toBe(`${cuantos} pedidos detenidos`);
    const [, ...filas] = respuesta.filas;
    expect(filas).toHaveLength(cuantos);
    expect(filas.every((f) => f.valor.startsWith("Entrega vencida"))).toBe(true);
  });

  it("con un solo detenido el título va en singular", () => {
    const base = contexto();
    const uno = contexto({
      pedidos: base.pedidos && {
        ...base.pedidos,
        pedidos: [pedido({ id: "p1", fechaEntrega: "2026-12-01" })],
      },
    });
    expect(responder("pedidos-detenidos", uno).titulo).toBe("1 pedido detenido");
  });

  it("una solución apagada se nombra en faltantes", () => {
    const apagado = contexto({
      coberturas: undefined,
      embarques: undefined,
      pedidos: undefined,
    });
    expect(INTENCIONES_DE_ABASTO.map((i) => i.responder(apagado).faltantes)).toEqual([
      ["Inventario visual"],
      ["Embarques y contenedores"],
      ["Ventas y CRM básico"],
      ["Inventario visual"],
    ]);
  });

  it("sin nada que contar lo dice, sin filas ni faltantes", () => {
    const base = contexto();
    const vacio = contexto({
      coberturas: [],
      embarques: [],
      pedidos: base.pedidos && { ...base.pedidos, pedidos: [] },
    });
    for (const intencion of INTENCIONES_DE_ABASTO) {
      const respuesta = intencion.responder(vacio);
      expect(respuesta.resumen, intencion.id).not.toBe("");
      expect(respuesta.filas, intencion.id).toEqual([]);
      expect(respuesta.faltantes, intencion.id).toEqual([]);
    }
  });

  it("con las semillas responde todo, cita pantallas del menú y no nombra un sistema de origen", async () => {
    const sembrado = await cargarContextoDeAbasto();
    for (const intencion of INTENCIONES_DE_ABASTO) {
      const respuesta = intencion.responder(sembrado);
      expect(respuesta.filas.length, intencion.id).toBeGreaterThan(0);
      if (intencion.id !== "pedidos-detenidos") {
        expect(respuesta.filas.length, intencion.id).toBeLessThanOrEqual(
          MAXIMO_DE_FILAS + 1,
        );
      }
      for (const { etiqueta, ruta } of respuesta.fuentes) {
        expect(resolverRuta(ruta, MODULOS)?.item, ruta).toMatchObject({ etiqueta, ruta });
      }
      expect(sistemasEn(`${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`)).toEqual(
        [],
      );
    }
  });
});
