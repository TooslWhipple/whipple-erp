import { describe, expect, it } from "vitest";

import {
  PESTANAS_DANO,
  aplicarTransicion,
  bajaAlFinalizar,
  cargoAProveedor,
  cargosDeProveedor,
  danosDeProveedor,
  errorDeCambios,
  errorDeDescuento,
  errorDeTransicion,
  estadoDeCargo,
  filtrarDanos,
  formatTiempo,
  indiceDeDanos,
  tiempoTranscurrido,
} from "./danos";
import { unDano } from "./fixtures";

const DEVOLUCION = {
  disposicion: "DEVOLUCION_A_PROVEEDOR",
  proveedorId: "prov-1",
} as const;

describe("cargo al proveedor (eje financiero)", () => {
  it("una devolución de 3 piezas a 100 tiene cargo 300 pendiente; descontarla no cambia su estatus", () => {
    const dano = unDano(DEVOLUCION);
    expect(cargoAProveedor(dano)).toBe(300);
    expect(estadoDeCargo(dano)).toBe("PENDIENTE");
    const descontado = unDano({ ...DEVOLUCION, cargoDescontadoEn: "2026-12-05" });
    expect(estadoDeCargo(descontado)).toBe("DESCONTADO");
    expect(descontado.estatus).toBe("POR_REALIZAR");
  });

  it("la reparación con proveedor cobra su costo de reparación y las demás no cobran", () => {
    expect(
      cargoAProveedor(
        unDano({
          disposicion: "REPARACION_PROVEEDOR",
          proveedorId: "p",
          costoReparacion: 75.5,
        }),
      ),
    ).toBe(75.5);
    expect(cargoAProveedor(unDano({ disposicion: "REPARACION_INTERNA" }))).toBe(0);
    expect(cargoAProveedor(unDano({ disposicion: "VENTA_DE_LIQUIDACION" }))).toBe(0);
    expect(estadoDeCargo(unDano({ disposicion: "VENTA_DE_LIQUIDACION" }))).toBe(
      "SIN_CARGO",
    );
  });

  it("un daño cancelado queda sin cargo y no suma en los cargos del proveedor", () => {
    const cancelado = unDano({ ...DEVOLUCION, id: "dan-2", estatus: "CANCELADA" });
    expect(estadoDeCargo(cancelado)).toBe("SIN_CARGO");
    const danos = [
      unDano(DEVOLUCION),
      cancelado,
      unDano({ ...DEVOLUCION, id: "dan-3", cargoDescontadoEn: "2026-12-04" }),
    ];
    expect(cargosDeProveedor(danos, "prov-1")).toEqual({
      registros: 2,
      pendiente: 300,
      descontado: 300,
    });
  });

  it("solo se descuenta un cargo pendiente", () => {
    expect(errorDeDescuento(unDano(DEVOLUCION))).toBeNull();
    expect(errorDeDescuento(unDano())).toMatch(/no tiene cargo/);
    expect(
      errorDeDescuento(unDano({ ...DEVOLUCION, cargoDescontadoEn: "2026-12-05" })),
    ).toMatch(/ya se descontó/);
  });
});

describe("estatus (eje físico)", () => {
  it("pasar a realizando con la disposición pendiente de evaluar se rechaza", () => {
    expect(errorDeTransicion(unDano(), "REALIZANDO")).toMatch(/Evalúa/);
    expect(
      errorDeTransicion(unDano({ disposicion: "REPARACION_INTERNA" }), "REALIZANDO"),
    ).toBeNull();
  });

  it("las disposiciones con proveedor exigen el proveedor para avanzar", () => {
    expect(
      errorDeTransicion(unDano({ disposicion: "DEVOLUCION_A_PROVEEDOR" }), "REALIZANDO"),
    ).toMatch(/proveedor/);
    expect(errorDeTransicion(unDano(DEVOLUCION), "REALIZANDO")).toBeNull();
  });

  it("cancelar exige motivo y no se cancela un daño con el cargo descontado", () => {
    expect(errorDeTransicion(unDano(), "CANCELADA")).toMatch(/motivo/);
    expect(errorDeTransicion(unDano(), "CANCELADA", "Error de captura")).toBeNull();
    expect(
      errorDeTransicion(
        unDano({ ...DEVOLUCION, cargoDescontadoEn: "2026-12-05" }),
        "CANCELADA",
        "Ya no aplica",
      ),
    ).toMatch(/descontó/);
  });

  it("finalizado o cancelado ya no cambia, y por realizar no salta a finalizada", () => {
    const evaluado = unDano({ disposicion: "REPARACION_INTERNA" });
    expect(errorDeTransicion(evaluado, "FINALIZADA")).not.toBeNull();
    expect(
      errorDeTransicion({ ...evaluado, estatus: "FINALIZADA" }, "CANCELADA", "x"),
    ).toMatch(/no cambia/);
    expect(
      errorDeTransicion({ ...evaluado, estatus: "CANCELADA" }, "REALIZANDO"),
    ).toMatch(/no cambia/);
  });

  it("al cerrar guarda el momento y, al cancelar, el motivo", () => {
    const realizando = unDano({
      disposicion: "REPARACION_INTERNA",
      estatus: "REALIZANDO",
    });
    expect(
      aplicarTransicion(realizando, "FINALIZADA", "2026-12-03T10:00:00-06:00"),
    ).toEqual({
      estatus: "FINALIZADA",
      cerradoEn: "2026-12-03T10:00:00-06:00",
    });
    expect(
      aplicarTransicion(
        unDano(),
        "CANCELADA",
        "2026-12-03T10:00:00-06:00",
        " Duplicado ",
      ),
    ).toMatchObject({ estatus: "CANCELADA", motivoCancelacion: "Duplicado" });
  });

  it("solo la devolución y la liquidación dan de baja la pieza al finalizar", () => {
    expect(bajaAlFinalizar({ disposicion: "DEVOLUCION_A_PROVEEDOR" })).toBe(true);
    expect(bajaAlFinalizar({ disposicion: "VENTA_DE_LIQUIDACION" })).toBe(true);
    expect(bajaAlFinalizar({ disposicion: "REPARACION_INTERNA" })).toBe(false);
    expect(bajaAlFinalizar({ disposicion: "REPARACION_PROVEEDOR" })).toBe(false);
  });
});

describe("edición de un daño", () => {
  it("con el descuento aplicado no cambia la disposición, las piezas ni el costo de reparación", () => {
    const descontado = unDano({ ...DEVOLUCION, cargoDescontadoEn: "2026-12-05" });
    const base = { ...DEVOLUCION, cantidad: 3 };
    expect(errorDeCambios(descontado, base)).toBeNull();
    expect(
      errorDeCambios(descontado, { ...base, disposicion: "VENTA_DE_LIQUIDACION" }),
    ).toMatch(/descontó/);
    expect(errorDeCambios(descontado, { ...base, cantidad: 2 })).toMatch(/descontó/);
  });

  it("piezas enteras, proveedor para las disposiciones que lo exigen y solo abiertos", () => {
    expect(
      errorDeCambios(unDano(), { disposicion: "REPARACION_INTERNA", cantidad: 1.5 }),
    ).toMatch(/entero/);
    expect(
      errorDeCambios(unDano(), { disposicion: "REPARACION_PROVEEDOR", cantidad: 1 }),
    ).toMatch(/proveedor/);
    expect(
      errorDeCambios(unDano({ estatus: "FINALIZADA" }), {
        disposicion: "REPARACION_INTERNA",
        cantidad: 3,
      }),
    ).toMatch(/ya no se edita/);
    expect(
      errorDeCambios(
        unDano({ disposicion: "REPARACION_INTERNA", estatus: "REALIZANDO" }),
        {
          disposicion: "PENDIENTE_DE_EVALUAR",
          cantidad: 3,
        },
      ),
    ).toMatch(/no vuelve/);
  });
});

describe("tiempo transcurrido", () => {
  it("corre hasta ahora en un daño abierto y se detiene en el cierre", () => {
    const dano = unDano({ creadoEn: "2026-12-01T09:00:00-06:00" });
    const abierto = tiempoTranscurrido(dano, "2026-12-03T13:25:00-06:00");
    expect(abierto).toMatchObject({ dias: 2, horas: 4, minutos: 25 });
    expect(formatTiempo(abierto)).toBe("2 d 4 h 25 min");
    const cerrado = tiempoTranscurrido(
      { ...dano, cerradoEn: "2026-12-01T10:30:00-06:00" },
      "2026-12-09T00:00:00-06:00",
    );
    expect(formatTiempo(cerrado)).toBe("1 h 30 min");
  });
});

describe("pestañas y vistas por proveedor", () => {
  const danos = [
    unDano({ id: "a", proveedorId: "prov-1", fecha: "2026-11-02" }),
    unDano({ id: "b", estatus: "REALIZANDO", disposicion: "REPARACION_INTERNA" }),
    unDano({ id: "c", estatus: "FINALIZADA", disposicion: "REPARACION_INTERNA" }),
    unDano({ id: "d", estatus: "CANCELADA", proveedorId: "prov-1", fecha: "2026-11-10" }),
    unDano({ id: "e", proveedorId: "prov-1", fecha: "2026-12-20", cantidad: 2 }),
  ];

  it("cada pestaña filtra su estatus y la suma de las cuatro es el total", () => {
    expect(filtrarDanos(danos, "TODOS")).toHaveLength(5);
    expect(filtrarDanos(danos, "POR_REALIZAR").map((d) => d.id)).toEqual(["a", "e"]);
    expect(filtrarDanos(danos, "CANCELADAS").map((d) => d.id)).toEqual(["d"]);
    const suma = PESTANAS_DANO.filter((p) => p !== "TODOS").reduce(
      (total, p) => total + filtrarDanos(danos, p).length,
      0,
    );
    expect(suma).toBe(danos.length);
  });

  it("el índice de daños cuenta por fecha de registro y sin cancelados", () => {
    expect(danosDeProveedor(danos, "prov-1").map((d) => d.id)).toEqual(["a", "d", "e"]);
    expect(indiceDeDanos(danos, "prov-1", "2026-11-01", "2026-11-30")).toEqual({
      registros: 1,
      piezas: 3,
      importe: 300,
    });
  });
});
