import { describe, expect, it } from "vitest";

import {
  emparejar,
  faltaPrender,
  intencionesVisibles,
  sinDato,
  temasDe,
  type Intencion,
} from "./motor";

function intencion(
  parcial: Partial<Intencion<null>> & Pick<Intencion<null>, "id">,
): Intencion<null> {
  return {
    pregunta: "",
    grupo: "General",
    claves: [],
    responder: () => sinDato(parcial.id, ""),
    ...parcial,
  };
}

describe("emparejar", () => {
  const focos = intencion({ id: "focos", claves: ["focos", "rojo"] });
  const ventas = intencion({ id: "ventas", claves: ["venta", "mes"] });
  const metas = intencion({ id: "metas", claves: ["meta", "mes"] });

  it("ignora mayúsculas y acentos", () => {
    expect(emparejar("¿Qué FOCOS rojos tengo?", [ventas, focos])?.id).toBe("focos");
    expect(emparejar("¿Cuál es la MÉTA?", [ventas, metas])?.id).toBe("metas");
  });

  it("gana la de más aciertos y, en empate, la primera", () => {
    expect(emparejar("la meta del mes", [ventas, metas])?.id).toBe("metas");
    expect(emparejar("cómo va el mes", [ventas, metas])?.id).toBe("ventas");
    expect(emparejar("cómo va el mes", [metas, ventas])?.id).toBe("metas");
  });

  it("sin ninguna clave devuelve undefined", () => {
    expect(emparejar("hola", [focos, ventas])).toBeUndefined();
    expect(emparejar("", [focos, ventas])).toBeUndefined();
  });
});

describe("intencionesVisibles", () => {
  const deTodos = intencion({ id: "todos" });
  const deCompras = intencion({ id: "compras", perfiles: ["COMPRAS"] });
  const conPermiso = intencion({
    id: "equipo",
    perfiles: ["SUPERVISOR"],
    permiso: "copiloto.comercial.supervisar",
  });
  const catalogo = [deTodos, deCompras, conPermiso];
  const ids = (visibles: Intencion<null>[]) => visibles.map((i) => i.id);

  it("una intención sin perfiles es de todos y las demás, de su perfil", () => {
    expect(ids(intencionesVisibles(catalogo, "COMPRAS", () => true))).toEqual([
      "todos",
      "compras",
    ]);
  });

  it("una intención con permiso que el predicado niega no es visible", () => {
    expect(ids(intencionesVisibles(catalogo, "SUPERVISOR", () => false))).toEqual([
      "todos",
    ]);
    expect(
      ids(
        intencionesVisibles(
          catalogo,
          "SUPERVISOR",
          (permiso) => permiso === "copiloto.comercial.supervisar",
        ),
      ),
    ).toEqual(["todos", "equipo"]);
  });
});

describe("temas y respuestas sin dato", () => {
  it("temasDe no repite grupos y conserva el orden", () => {
    expect(
      temasDe([
        intencion({ id: "a", grupo: "Pedidos" }),
        intencion({ id: "b", grupo: "Abasto" }),
        intencion({ id: "c", grupo: "Pedidos" }),
      ]),
    ).toEqual(["Pedidos", "Abasto"]);
  });

  it("faltaPrender nombra la solución del catálogo", () => {
    expect(faltaPrender("inventario-visual", "x")).toEqual({
      titulo: "x",
      resumen: "Para responder falta prender «Inventario visual».",
      filas: [],
      fuentes: [],
      faltantes: ["Inventario visual"],
    });
  });

  it("sinDato no trae filas, fuentes ni faltantes", () => {
    expect(sinDato("Pedidos", "No hay pedidos.")).toEqual({
      titulo: "Pedidos",
      resumen: "No hay pedidos.",
      filas: [],
      fuentes: [],
      faltantes: [],
    });
  });
});
