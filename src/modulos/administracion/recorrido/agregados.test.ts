import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";

import {
  alternarVisto,
  claveDePaso,
  personaDePaso,
  siguientePaso,
  sinVistosDe,
  vistaDeRecorrido,
} from "./agregados";
import type { RecorridoDePaquete } from "./tipos";

/** Un recorrido de prueba: dos flujos, uno con un paso que requiere otra solución. */
const RECORRIDO: RecorridoDePaquete = {
  paquete: "plazas",
  frase: "Frase del giro.",
  diferenciador: "Lo que gana.",
  flujos: [
    {
      id: "rentas",
      titulo: "Rentas",
      gancho: "Gancho de rentas.",
      pasos: [
        {
          id: "mapa",
          ruta: "/inmuebles/mapa",
          solucion: "mapa-de-plazas",
          usuarioId: "usr-009",
          queHacer: "Abre el mapa.",
          frase: "Las plazas en un mapa.",
        },
        {
          id: "contratos",
          ruta: "/inmuebles/contratos",
          solucion: "erp-de-plazas",
          usuarioId: "usr-009",
          queHacer: "Abre un contrato.",
          frase: "El contrato al día.",
        },
      ],
    },
    {
      id: "proveedor",
      titulo: "Proveedor",
      gancho: "Gancho del proveedor.",
      pasos: [
        {
          id: "pedidos",
          ruta: "/portales/proveedor/pedidos",
          solucion: "portal-de-proveedores",
          usuarioId: "usr-016",
          queHacer: "Abre un pedido.",
          frase: "Avisa cuándo entrega.",
          requiereTambien: ["pedidos-y-backorder"],
        },
      ],
    },
  ],
};

const TODAS: readonly IdSolucion[] = [
  "mapa-de-plazas",
  "erp-de-plazas",
  "portal-de-proveedores",
  "pedidos-y-backorder",
];

function vista(activas: readonly IdSolucion[], vistos: readonly string[] = []) {
  return vistaDeRecorrido({ recorrido: RECORRIDO, activas, vistos, modulos: MODULOS });
}

describe("vistaDeRecorrido", () => {
  it("con todas las soluciones activas salen todos los pasos, con su pantalla y su clave", () => {
    const resultado = vista(TODAS);
    expect(resultado).toMatchObject({
      paquete: "plazas",
      frase: "Frase del giro.",
      diferenciador: "Lo que gana.",
      total: 3,
      vistos: 0,
      omitidos: 0,
    });
    expect(
      resultado.flujos.map((f) => [f.id, f.pasos.map((p) => [p.pantalla, p.clave])]),
    ).toEqual([
      [
        "rentas",
        [
          ["Mapa de plazas", "plazas/rentas/mapa"],
          ["Contratos de renta", "plazas/rentas/contratos"],
        ],
      ],
      ["proveedor", [["Pedidos", "plazas/proveedor/pedidos"]]],
    ]);
  });

  it("una solución apagada quita sus pasos y los cuenta como omitidos", () => {
    const resultado = vista(TODAS.filter((id) => id !== "erp-de-plazas"));
    expect(resultado.flujos[0].pasos.map((p) => p.paso.id)).toEqual(["mapa"]);
    expect(resultado.total).toBe(2);
    expect(resultado.omitidos).toBe(1);
  });

  it("un paso con requiereTambien se omite si falta esa solución, y su flujo vacío no aparece", () => {
    const resultado = vista(TODAS.filter((id) => id !== "pedidos-y-backorder"));
    expect(resultado.flujos.map((f) => f.id)).toEqual(["rentas"]);
    expect(resultado.total).toBe(2);
    expect(resultado.omitidos).toBe(1);
  });

  it("sin soluciones activas no queda ningún flujo y todo cuenta como omitido", () => {
    expect(vista([])).toMatchObject({ flujos: [], total: 0, vistos: 0, omitidos: 3 });
  });

  it("un paso cuya ruta ya no es de una pantalla del menú se omite sin romper", () => {
    const conRutaVieja: RecorridoDePaquete = {
      ...RECORRIDO,
      flujos: [
        {
          ...RECORRIDO.flujos[0],
          pasos: [{ ...RECORRIDO.flujos[0].pasos[0], ruta: "/inmuebles/mapa/viejo" }],
        },
      ],
    };
    const resultado = vistaDeRecorrido({
      recorrido: conRutaVieja,
      activas: TODAS,
      vistos: [],
      modulos: MODULOS,
    });
    expect(resultado).toMatchObject({ flujos: [], total: 0, omitidos: 1 });
  });

  it("cuenta lo visto por flujo y en total, y conserva la clave de un paso apagado", () => {
    const vistos = ["plazas/rentas/mapa", "plazas/proveedor/pedidos", "otro/x/y"];
    const resultado = vista(TODAS, vistos);
    expect(resultado.flujos.map((f) => f.vistos)).toEqual([1, 1]);
    expect(resultado.vistos).toBe(2);
    const apagado = vista(
      TODAS.filter((id) => id !== "portal-de-proveedores"),
      vistos,
    );
    expect(apagado.vistos).toBe(1);
  });
});

describe("pasos vistos", () => {
  it("claveDePaso arma paquete, flujo y paso", () => {
    expect(claveDePaso("completo", "obra", "corte")).toBe("completo/obra/corte");
  });

  it("marcar dos veces el mismo paso lo desmarca y no repite la clave", () => {
    const original: readonly string[] = ["a/b/c"];
    const marcado = alternarVisto(original, "a/b/d");
    expect(marcado).toEqual(["a/b/c", "a/b/d"]);
    expect(alternarVisto(marcado, "a/b/d")).toEqual(["a/b/c"]);
    expect(original).toEqual(["a/b/c"]);
  });

  it("sinVistosDe borra solo las claves del paquete dado", () => {
    const vistos: readonly string[] = [
      "plazas/rentas/mapa",
      "completo/obra/corte",
      "plazas/proveedor/pedidos",
    ];
    expect(sinVistosDe(vistos, "plazas")).toEqual(["completo/obra/corte"]);
    expect(vistos).toHaveLength(3);
  });

  it("siguientePaso salta lo visto y devuelve undefined cuando todo está visto", () => {
    expect(siguientePaso(vista(TODAS))?.clave).toBe("plazas/rentas/mapa");
    expect(siguientePaso(vista(TODAS, ["plazas/rentas/mapa"]))?.clave).toBe(
      "plazas/rentas/contratos",
    );
    expect(
      siguientePaso(
        vista(TODAS, [
          "plazas/rentas/mapa",
          "plazas/rentas/contratos",
          "plazas/proveedor/pedidos",
        ]),
      ),
    ).toBeUndefined();
  });
});

describe("personaDePaso", () => {
  it("da nombre y cargo del usuario sugerido, o undefined si ya no existe", () => {
    const usuarios = semillaUsuarios("2026-12-15");
    const paso = RECORRIDO.flujos[0].pasos[0];
    const sugerido = usuarios.find((u) => u.id === paso.usuarioId);
    expect(sugerido).toBeDefined();
    expect(personaDePaso(usuarios, paso)).toEqual({
      nombre: sugerido?.nombre,
      cargo: sugerido?.cargo,
    });
    expect(personaDePaso(usuarios, { ...paso, usuarioId: "usr-999" })).toBeUndefined();
  });
});
