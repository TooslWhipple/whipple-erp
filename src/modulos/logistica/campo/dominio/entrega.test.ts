import { describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";

import {
  puedeMarcarEntregada,
  validarEncuesta,
  validarMotivoDeNoEntrega,
} from "./entrega";

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "entrega.jpg",
  tipo: "image/jpeg",
  tamano: 1024,
  origen: "SUBIDO",
  creadoEn: "2026-12-07T10:00:00-06:00",
};
const FIRMA = { nombre: "Juan Pérez", firmadaEn: "2026-12-07T10:05:00-06:00" };

describe("puedeMarcarEntregada", () => {
  it("sin fila de entrega faltan la foto y la firma", () => {
    expect(puedeMarcarEntregada(undefined)).toEqual({
      puede: false,
      motivo: "Faltan la foto de evidencia y la firma de recibido.",
    });
  });

  it("sin foto no se marca entregada y el motivo lo dice", () => {
    const permiso = puedeMarcarEntregada({ evidencia: [], firma: FIRMA });
    expect(permiso).toEqual({ puede: false, motivo: "Falta la foto de evidencia." });
  });

  it("con foto pero sin firma tampoco", () => {
    const permiso = puedeMarcarEntregada({ evidencia: [FOTO] });
    expect(permiso).toEqual({ puede: false, motivo: "Falta la firma de recibido." });
  });

  it("con foto y firma sí", () => {
    expect(puedeMarcarEntregada({ evidencia: [FOTO], firma: FIRMA })).toEqual({
      puede: true,
    });
  });
});

describe("validarEncuesta", () => {
  it("rechaza la calificación 0, 6 o con decimales", () => {
    expect(validarEncuesta({ calificacion: 0 }).valido).toBe(false);
    expect(validarEncuesta({ calificacion: 6 }).valido).toBe(false);
    expect(validarEncuesta({ calificacion: 3.5 }).valido).toBe(false);
  });

  it("acepta de 1 a 5 con comentario de hasta 280 caracteres", () => {
    expect(validarEncuesta({ calificacion: 1 })).toEqual({
      valido: true,
      encuesta: { calificacion: 1 },
    });
    expect(validarEncuesta({ calificacion: 5, comentario: "a".repeat(280) })).toEqual({
      valido: true,
      encuesta: { calificacion: 5, comentario: "a".repeat(280) },
    });
    expect(validarEncuesta({ calificacion: 5, comentario: "a".repeat(281) }).valido).toBe(
      false,
    );
  });

  it("recorta el comentario y lo omite si queda vacío", () => {
    expect(validarEncuesta({ calificacion: 4, comentario: "  bien  " })).toEqual({
      valido: true,
      encuesta: { calificacion: 4, comentario: "bien" },
    });
    expect(validarEncuesta({ calificacion: 4, comentario: "   " })).toEqual({
      valido: true,
      encuesta: { calificacion: 4 },
    });
  });
});

describe("validarMotivoDeNoEntrega", () => {
  it("un motivo de la lista guarda su etiqueta", () => {
    expect(validarMotivoDeNoEntrega({ clave: "CLIENTE_AUSENTE" })).toEqual({
      valido: true,
      texto: "Cliente ausente",
    });
  });

  it("«otro» sin texto se rechaza y con texto guarda el texto", () => {
    expect(validarMotivoDeNoEntrega({ clave: "OTRO", detalle: "  " }).valido).toBe(false);
    expect(validarMotivoDeNoEntrega({ clave: "OTRO", detalle: " Llovía " })).toEqual({
      valido: true,
      texto: "Llovía",
    });
  });
});
