import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal, crearPlaza } from "../../dominio/fixtures";
import { crearCotizacion, crearExcepcion } from "../dominio/fixtures";
import {
  filasCotizaciones,
  filasExcepciones,
  filtrarCotizaciones,
  impactoExcepcion,
  indicadoresCotizaciones,
} from "./agregados";

const HOY = "2026-12-13";
const LOCAL = crearLocal(); // mínimo $9,000
const CLIENTES = [{ id: "cli-0001", nombre: "Comercial Uno" }];
const USUARIOS = [
  { id: "usr-010", nombre: "Andrés" },
  { id: "usr-011", nombre: "Sofía" },
  { id: "usr-001", nombre: "Director" },
  { id: "usr-003", nombre: "Finanzas" },
];

const propia = crearCotizacion({
  id: "cre-1",
  vendedorId: "usr-010",
  plazoMeses: 12,
  vigenteHasta: "2026-12-28",
});
const ajena = crearCotizacion({
  id: "cre-2",
  folio: "CRE-2026-0002",
  vendedorId: "usr-011",
  plazoMeses: 24,
  vigenteHasta: "2026-12-28",
});
const renovacion = crearContrato({
  id: "ctr-9",
  folio: "CTR-2026-0009",
  inicio: "2027-01-01",
  fin: "2028-01-01",
});

const EXCEPCIONES = [
  crearExcepcion({
    id: "aut-1",
    importe: 8_500,
    estado: "AUTORIZADA",
    solicitadaPor: "usr-010",
    pasos: [
      {
        permiso: "a",
        etiqueta: "Dirección",
        decision: "AUTORIZAR",
        resueltoPor: "usr-001",
      },
      {
        permiso: "b",
        etiqueta: "Aplicación",
        decision: "AUTORIZAR",
        resueltoPor: "usr-003",
      },
    ],
  }),
  crearExcepcion({
    id: "aut-2",
    importe: 8_000,
    origen: { id: "cre-2", ruta: "/x", etiqueta: "CRE-2026-0002" },
  }),
  crearExcepcion({
    id: "aut-3",
    importe: 8_800,
    origen: { id: "ctr-9", ruta: "/y", etiqueta: "CTR-2026-0009" },
  }),
];

function excepciones(usuarioId: string, veTodas: boolean) {
  return filasExcepciones({
    autorizaciones: EXCEPCIONES,
    cotizaciones: [propia, ajena],
    contratos: [renovacion],
    locales: [LOCAL],
    clientes: CLIENTES,
    usuarios: USUARIOS,
    usuarioId,
    veTodas,
  });
}

describe("vista de excepciones", () => {
  it("calcula el impacto mensual y por el plazo de cada una", () => {
    expect(impactoExcepcion(8_500, 9_000, 12)).toEqual({ mensual: 500, plazo: 6_000 });
    const filas = excepciones("usr-001", true);
    expect(filas.map((f) => [f.folio, f.impacto.mensual, f.impacto.plazo])).toEqual([
      ["CRE-2026-0001", 500, 6_000],
      ["CRE-2026-0002", 1_000, 24_000],
      ["CTR-2026-0009", 200, 2_400],
    ]);
    expect(filas[0]).toMatchObject({
      arrendatario: "Comercial Uno",
      solicitante: "Andrés",
      autorizo: "Director",
      aplico: "Finanzas",
    });
  });

  it("un vendedor solo recibe las suyas", () => {
    expect(excepciones("usr-010", false).map((f) => f.autorizacion.id)).toEqual([
      "aut-1",
    ]);
  });
});

describe("lista de cotizaciones", () => {
  it("compara contra el mínimo, filtra por estado y vendedor y cuenta los indicadores", () => {
    const bajo = crearCotizacion({
      id: "cre-3",
      rentaMensual: 8_000,
      vigenteHasta: "2026-12-15",
    });
    const filas = filasCotizaciones(
      [propia, ajena, bajo, crearCotizacion({ id: "cre-4", estado: "CANCELADA" })],
      [LOCAL],
      [crearPlaza()],
      CLIENTES,
      USUARIOS,
      HOY,
    );
    expect(filas.find((f) => f.cotizacion.id === "cre-3")?.contraMinimo.diferencia).toBe(
      -1_000,
    );
    expect(
      filtrarCotizaciones(filas, { estado: "ENVIADA", vendedorId: "usr-011" }).map(
        (f) => f.cotizacion.id,
      ),
    ).toEqual(["cre-2"]);
    expect(indicadoresCotizaciones(filas)).toEqual({
      abiertas: 3,
      bajoMinimo: 1,
      porVencer: 1,
      rentaEnNegociacion: 9_500 + 9_500 + 8_000,
    });
  });
});
