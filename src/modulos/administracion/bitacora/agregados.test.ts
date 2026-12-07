import { describe, expect, it } from "vitest";

import type { EventoBitacora } from "@/nucleo/auditoria/bitacora";
import { MODULOS } from "@/modulos/registro";

import { filtrarEventos, moduloDeColeccion } from "./agregados";

function evento(id: string, extra: Partial<EventoBitacora> = {}): EventoBitacora {
  return {
    id,
    creadoEn: "2026-12-05T10:00:00-06:00",
    actualizadoEn: "2026-12-05T10:00:00-06:00",
    sucursalId: "suc-001",
    usuarioId: "usr-001",
    accion: "CREAR",
    coleccion: "finanzas.pagos",
    etiqueta: "Pagos",
    descripcion: "",
    ...extra,
  };
}

describe("moduloDeColeccion", () => {
  it("devuelve el módulo del prefijo de la colección", () => {
    expect(moduloDeColeccion("finanzas.pagos", MODULOS)).toBe("finanzas");
  });

  it("devuelve null para las colecciones del núcleo", () => {
    expect(moduloDeColeccion("nucleo.usuarios", MODULOS)).toBeNull();
    expect(moduloDeColeccion("nucleo.configuracion", MODULOS)).toBeNull();
  });
});

describe("filtrarEventos", () => {
  const eventos = [
    evento("e1", { creadoEn: "2026-12-01T09:00:00-06:00" }),
    evento("e2", { creadoEn: "2026-12-03T09:00:00-06:00", accion: "EDITAR" }),
    evento("e3", { creadoEn: "2026-12-05T09:00:00-06:00", usuarioId: "usr-002" }),
    evento("e4", { creadoEn: "2026-12-05T12:00:00-06:00", sucursalId: "suc-002" }),
    evento("e5", { creadoEn: "2026-12-06T12:00:00-06:00", sucursalId: null }),
    evento("e6", { coleccion: "nucleo.usuarios", creadoEn: "2026-12-04T12:00:00-06:00" }),
  ];

  it("combina usuario, acción y rango de fechas incluyendo los extremos", () => {
    const resultado = filtrarEventos(eventos, {
      usuarioId: "usr-001",
      accion: "EDITAR",
      desde: "2026-12-03",
      hasta: "2026-12-03",
      sucursalActivaId: null,
    });
    expect(resultado.map((e) => e.id)).toEqual(["e2"]);
    const rango = filtrarEventos(eventos, {
      desde: "2026-12-01",
      hasta: "2026-12-05",
      sucursalActivaId: null,
    });
    expect(rango.map((e) => e.id).sort()).toEqual(["e1", "e2", "e3", "e4", "e6"]);
  });

  it("con suc-001 activa excluye un evento de suc-002 e incluye uno sin sucursal", () => {
    const ids = filtrarEventos(eventos, { sucursalActivaId: "suc-001" }).map((e) => e.id);
    expect(ids).not.toContain("e4");
    expect(ids).toContain("e5");
  });

  it("con null conserva todos y los ordena del más reciente al más antiguo", () => {
    const ids = filtrarEventos(eventos, { sucursalActivaId: null }).map((e) => e.id);
    expect(ids).toHaveLength(6);
    expect(ids[0]).toBe("e5");
    expect(ids[ids.length - 1]).toBe("e1");
  });

  it("filtra por módulo y por Sistema", () => {
    expect(
      filtrarEventos(eventos, { modulo: "sistema", sucursalActivaId: null }).map(
        (e) => e.id,
      ),
    ).toEqual(["e6"]);
    expect(
      filtrarEventos(eventos, { modulo: "finanzas", sucursalActivaId: null }),
    ).toHaveLength(5);
  });
});
