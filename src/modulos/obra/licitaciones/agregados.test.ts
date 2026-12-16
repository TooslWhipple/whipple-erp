import { describe, expect, it } from "vitest";

import { crearLicitacion } from "../dominio/fixtures";
import {
  conCatalogo,
  conInvitaciones,
  conLicitacionAdjudicada,
  conRespuesta,
  conRondaCerrada,
} from "../dominio/licitacion";
import type { ConceptoLicitacion, Licitacion, PrecioConcepto } from "../dominio/tipos";
import {
  candidatoMasBajo,
  candidatosAGanar,
  comparativoVista,
  datosGraficaMejores,
  descripcionContraBase,
  eventosDecision,
  filasLicitaciones,
  matrizProveedores,
  motivosAcciones,
  nombreProveedor,
  resumenLicitacion,
} from "./agregados";
import { entradaDeRonda, preciosDeCaptura, siguienteIdConcepto } from "./esquemas";

const proveedores = [
  { id: "A", nombre: "Alfa" },
  { id: "B", nombre: "Beta" },
  { id: "C", nombre: "Gama" },
  { id: "D", nombre: "Delta" },
];
const usuarios = [{ id: "usr-007", nombre: "Control" }];
const licitacion = crearLicitacion();

const CONCEPTOS: ConceptoLicitacion[] = [
  { id: "k1", clave: "ACA-01", descripcion: "Piso", unidad: "M2", volumen: 100 },
  { id: "k2", clave: "ACA-02", descripcion: "Pintura", unidad: "M2", volumen: 200 },
];
const precios = (a: number, b: number): PrecioConcepto[] => [
  { conceptoId: "k1", precioUnitario: a },
  { conceptoId: "k2", precioUnitario: b },
];

/** Ronda abierta con precios de A; la licitación no tiene más rondas cerradas que la 1. */
function conRondaAbiertaConPrecios(): Licitacion {
  const soloUna = crearLicitacion({ rondas: [licitacion.rondas[0]] });
  const abierta = conInvitaciones(
    conCatalogo(soloUna, CONCEPTOS),
    ["A", "C"],
    "CORREO",
    "2026-10-01",
    "09:00",
  );
  return conRespuesta(abierta, "A", precios(4_000, 2_500), "CONTRATISTA", "2026-10-02");
}

/** Ronda 3 por precio unitario, respondida por A y C, y cerrada. */
function conRondaDePrecios(): Licitacion {
  const abierta = conInvitaciones(
    conCatalogo(licitacion, CONCEPTOS),
    ["A", "C"],
    "WHATSAPP",
    "2026-10-01",
    "09:30",
  );
  const conA = conRespuesta(
    abierta,
    "A",
    precios(4_000, 2_500),
    "CONTRATISTA",
    "2026-10-02",
  );
  return conRondaCerrada(
    conRespuesta(conA, "C", precios(3_800, 2_800), "PMO", "2026-10-03"),
  );
}

describe("comparativo por concepto", () => {
  it("marca el precio más bajo por concepto entre los no descartados", () => {
    const vista = comparativoVista(conRondaDePrecios(), proveedores);
    expect(vista?.ronda).toBe(3);
    expect(vista?.proveedores.map((p) => p.nombre)).toEqual(["Alfa", "Gama"]);
    expect(
      vista?.filas.map((f) =>
        f.precios.filter((p) => p.esMasBajo).map((p) => p.proveedorId),
      ),
    ).toEqual([["C"], ["A"]]);
    expect(vista?.totales).toEqual([
      { proveedorId: "A", total: 900_000, esMasBajo: true },
      { proveedorId: "C", total: 940_000, esMasBajo: false },
    ]);
  });

  it("un descartado sale del comparativo aunque haya tenido el precio más bajo", () => {
    const lic = conRondaDePrecios();
    const sinC: Licitacion = {
      ...lic,
      descartados: [...lic.descartados, { proveedorId: "C", ronda: 3, motivo: "x" }],
    };
    const vista = comparativoVista(sinC, proveedores);
    expect(vista?.proveedores.map((p) => p.id)).toEqual(["A"]);
    expect(vista?.filas.every((f) => f.precios[0].esMasBajo)).toBe(true);
  });

  it("sin rondas con precios no hay comparativo", () => {
    expect(comparativoVista(licitacion, proveedores)).toBeUndefined();
  });

  it("marca como abierta la ronda del comparativo mientras recibe respuestas", () => {
    expect(comparativoVista(conRondaDePrecios(), proveedores)?.abierta).toBe(false);
    const vista = comparativoVista(conRondaAbiertaConPrecios(), proveedores);
    expect(vista).toMatchObject({ ronda: 2, abierta: true });
  });
});

describe("ahorro y resumen", () => {
  it("el ahorro se calcula entre la primera y la última ronda cerrada", () => {
    // Mejor de la ronda 1: 1,100,000; de la ronda 2: 1,000,000.
    expect(resumenLicitacion(licitacion)).toMatchObject({
      ahorro: 100_000,
      montoReferencia: 1_000_000,
    });
    // Una ronda abierta no cambia el ahorro.
    const abierta = conInvitaciones(
      conCatalogo(licitacion, CONCEPTOS),
      ["A", "C"],
      "CORREO",
      "2026-10-01",
      "09:00",
    );
    expect(resumenLicitacion(abierta)).toEqual(resumenLicitacion(licitacion));
  });

  it("adjudicada, el ahorro es la primera propuesta del ganador menos lo adjudicado", () => {
    const cerrada = conLicitacionAdjudicada(
      licitacion,
      "A",
      "Mejor precio",
      "usr-007",
      "2026-09-20",
    );
    expect(resumenLicitacion(cerrada).ahorro).toBe(100_000);
  });

  it("describe la diferencia contra el base con su tono", () => {
    expect(descripcionContraBase({ diferencia: -50_000, fraccion: -0.05 }).tono).toBe(
      "positivo",
    );
    expect(descripcionContraBase({ diferencia: 10_000, fraccion: 0.01 }).tono).toBe(
      "peligro",
    );
    expect(descripcionContraBase({ diferencia: 0, fraccion: 0 }).texto).toBe(
      "Igual al presupuesto base",
    );
  });

  it("la gráfica da la mejor propuesta de cada ronda cerrada contra el base", () => {
    expect(datosGraficaMejores(licitacion)).toEqual([
      { ronda: "Ronda 1", mejor: 1_100_000, base: 1_000_000 },
      { ronda: "Ronda 2", mejor: 1_000_000, base: 1_000_000 },
    ]);
  });
});

describe("ronda de referencia de la licitación", () => {
  it("con la ronda 1 cerrada y la 2 abierta, la cifra sale de la ronda 1 y no cambia", () => {
    const soloUna = crearLicitacion({ rondas: [licitacion.rondas[0]] });
    const abierta = conInvitaciones(
      conCatalogo(soloUna, CONCEPTOS),
      ["A", "C"],
      "CORREO",
      "2026-10-01",
      "09:00",
    );
    expect(resumenLicitacion(soloUna)).toMatchObject({
      montoReferencia: 1_100_000,
      rondaReferencia: 1,
    });
    expect(resumenLicitacion(abierta)).toMatchObject({
      montoReferencia: 1_100_000,
      rondaReferencia: 1,
    });
  });

  it("adjudicada, no hay ronda de referencia", () => {
    const cerrada = conLicitacionAdjudicada(
      licitacion,
      "A",
      "Mejor precio",
      "usr-007",
      "2026-09-20",
    );
    expect(resumenLicitacion(cerrada).rondaReferencia).toBeUndefined();
  });

  it("sin rondas cerradas, no hay ronda de referencia", () => {
    const sinRondas = crearLicitacion({ rondas: [] });
    expect(resumenLicitacion(sinRondas)).toMatchObject({
      montoReferencia: undefined,
      rondaReferencia: undefined,
    });
  });
});

describe("candidatos a ganar", () => {
  it("un descartado no puede ser candidato a ganar", () => {
    const candidatos = candidatosAGanar(licitacion, proveedores);
    expect(candidatos.map((c) => c.id)).toEqual(["A", "C"]);
    expect(candidatos.some((c) => c.id === "B")).toBe(false);
    const sinA: Licitacion = {
      ...licitacion,
      descartados: [
        ...licitacion.descartados,
        { proveedorId: "A", ronda: 2, motivo: "x" },
      ],
    };
    expect(candidatosAGanar(sinA, proveedores).map((c) => c.id)).toEqual(["C"]);
  });

  it("candidatoMasBajo elige la menor oferta y el primero en empate", () => {
    expect(
      candidatoMasBajo([
        { id: "a", monto: 300 },
        { id: "b", monto: 100 },
        { id: "c", monto: 100 },
      ]),
    ).toBe("b");
    expect(candidatoMasBajo([])).toBe("");
  });
});

describe("vistas de la licitación", () => {
  it("la matriz marca monto, sin respuesta, descartado, fuera y por responder", () => {
    const tipos = (lic: Licitacion, id: string) =>
      matrizProveedores(lic, proveedores)
        .find((f) => f.proveedor.id === id)
        ?.celdas.map((c) => c.tipo);
    expect(tipos(licitacion, "A")).toEqual(["MONTO", "MONTO"]);
    expect(tipos(licitacion, "B")).toEqual(["MONTO", "DESCARTADO"]);
    expect(tipos(licitacion, "D")).toEqual(["SIN_RESPUESTA", "FUERA"]);
    const abierta = conInvitaciones(
      conCatalogo(licitacion, CONCEPTOS),
      ["A"],
      "WHATSAPP",
      "2026-10-01",
      "09:00",
    );
    expect(tipos(abierta, "A")?.[2]).toBe("POR_RESPONDER");
  });

  it("la lista da rondas, mejor propuesta y ganador", () => {
    const [fila] = filasLicitaciones([licitacion], proveedores);
    expect(fila).toMatchObject({
      rondas: 2,
      mejor: { proveedor: "Alfa", monto: 1_000_000 },
      respuesta: { invitados: 4, respondieron: 3 },
    });
    expect(fila.ganador).toBeUndefined();
  });

  it("la línea de tiempo cierra con la adjudicación y nombra a quien adjudicó", () => {
    const cerrada = conLicitacionAdjudicada(
      licitacion,
      "A",
      "Mejor precio",
      "usr-007",
      "2026-09-20",
    );
    const eventos = eventosDecision(cerrada, proveedores, usuarios);
    expect(eventos.at(-1)).toMatchObject({
      id: "adjudicacion",
      titulo: "Adjudicada a Alfa por $1,000,000.00 (Control)",
      fecha: "2026-09-20",
    });
    expect(eventos.some((e) => e.id === "descarte-B")).toBe(true);
  });

  it("cada acción no disponible dice por qué con el mensaje de su validador", () => {
    const motivos = motivosAcciones(licitacion);
    expect(motivos.invitaciones).toBe("Define el catálogo antes de invitar.");
    expect(motivos.cerrarRonda).toBe("No hay una ronda abierta.");
    expect(motivos.adjudicar).toBeUndefined();
    const abierta = conInvitaciones(
      conCatalogo(licitacion, CONCEPTOS),
      ["A", "C"],
      "WHATSAPP",
      "2026-10-01",
      "09:00",
    );
    expect(motivosAcciones(abierta)).toMatchObject({
      respuesta: undefined,
      adjudicar: "Cierra la ronda abierta.",
      descartar: "Cierra la ronda abierta.",
      cerrarRonda: "Al menos un proveedor debe responder antes de cerrar la ronda.",
    });
    const adjudicada = conLicitacionAdjudicada(
      licitacion,
      "A",
      "Mejor",
      "usr-007",
      "2026-09-20",
    );
    expect(motivosAcciones(adjudicada).adjudicar).toBe(
      "La licitación ya está adjudicada.",
    );
  });
});

describe("capturas", () => {
  it("traduce montos y precios con formato, y numera los conceptos nuevos", () => {
    expect(
      entradaDeRonda(["A", "C"], {
        A: { texto: "$ 950,000", noRespondio: false },
        C: { texto: "", noRespondio: true },
      }),
    ).toEqual({ A: 950_000, C: null });
    expect(preciosDeCaptura(CONCEPTOS, { k1: "1,250.50", k2: "" })).toEqual([
      { conceptoId: "k1", precioUnitario: 1_250.5 },
    ]);
    expect(siguienteIdConcepto(CONCEPTOS)).toBe("k3");
    expect(nombreProveedor(proveedores, "Z")).toBe("Z");
  });
});
