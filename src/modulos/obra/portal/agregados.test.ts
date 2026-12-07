import { describe, expect, it } from "vitest";

import { crearLicitacion } from "../dominio/fixtures";
import {
  conCatalogo,
  conInvitaciones,
  conRespuesta,
  erroresRespuesta,
} from "../dominio/licitacion";
import type { ConceptoLicitacion, Licitacion } from "../dominio/tipos";
import { filasPortal, recortarParaProveedor, vistaPortal } from "./agregados";

const CONCEPTOS: ConceptoLicitacion[] = [
  { id: "k1", clave: "ACA-01", descripcion: "Piso", unidad: "M2", volumen: 100 },
];
const proyectos = [{ id: "proy-x", nombre: "Torre Demo" }];

/** Ronda 3 abierta para A y C; C ya respondió con un precio que A no debe ver. */
function abierta(): Licitacion {
  const base = conInvitaciones(
    conCatalogo(crearLicitacion(), CONCEPTOS),
    ["A", "C"],
    "WHATSAPP",
    "2026-10-01",
    "09:30",
  );
  return conRespuesta(
    base,
    "C",
    [{ conceptoId: "k1", precioUnitario: 4_321 }],
    "CONTRATISTA",
    "2026-10-02",
  );
}

const sinCatalogo = crearLicitacion({ id: "lic-sin", folio: "LIC-PRY-X-02" });
const ajena = {
  ...abierta(),
  id: "lic-ajena",
  folio: "LIC-PRY-X-03",
  invitados: ["C"],
  invitaciones: [],
};

describe("filasPortal", () => {
  it("solo incluye las licitaciones donde el proveedor está invitado", () => {
    const filas = filasPortal([abierta(), sinCatalogo, ajena], proyectos, "A");
    expect(filas.map((f) => f.id)).toEqual(["lic-x"]);
    expect(filas[0]).toMatchObject({
      folio: "LIC-PRY-X-01",
      proyecto: "Torre Demo",
      partida: "MUROS",
      ronda: 3,
      fecha: "2026-10-01",
      estado: "POR_RESPONDER",
    });
    expect(filasPortal([abierta()], proyectos, "Z")).toEqual([]);
  });

  it("nunca expone propuestas de otros proveedores", () => {
    const filas = filasPortal([abierta()], proyectos, "A");
    const texto = JSON.stringify(filas);
    expect(texto).not.toContain("4321");
    expect(texto).not.toContain('"C"');
    expect(filas[0].montoPropio).toBeUndefined();
  });

  it("muestra el monto propio cuando ya respondió", () => {
    const respondida = conRespuesta(
      abierta(),
      "A",
      [{ conceptoId: "k1", precioUnitario: 4_000 }],
      "CONTRATISTA",
      "2026-10-03",
    );
    const [fila] = filasPortal([respondida], proyectos, "A");
    expect(fila).toMatchObject({ estado: "RESPONDIDA", montoPropio: 400_000 });
  });
});

describe("recorte y vista del portal", () => {
  it("recortarParaProveedor deja solo lo del proveedor y sigue validando su respuesta", () => {
    const recortada = recortarParaProveedor(abierta(), "A");
    expect(recortada.invitados).toEqual(["A"]);
    expect(recortada.presupuestoBase).toBe(0);
    expect(recortada.descartados).toEqual([]);
    expect(
      recortada.rondas.every((r) => r.propuestas.every((p) => p.proveedorId === "A")),
    ).toBe(true);
    expect(recortada.invitaciones.every((i) => i.proveedorId === "A")).toBe(true);
    expect(JSON.stringify(recortada)).not.toContain("4321");
    expect(
      erroresRespuesta(recortada, "A", [{ conceptoId: "k1", precioUnitario: 10 }]),
    ).toEqual({ precios: {} });
  });

  it("vistaPortal da la licitación propia o null si es ajena", () => {
    const vista = vistaPortal([abierta(), ajena], proyectos, "lic-x", "A");
    expect(vista).toMatchObject({ estado: "POR_RESPONDER", rondaAbierta: 3 });
    expect(vista?.propuesta).toEqual({ proveedorId: "A", respondio: false });
    expect(vistaPortal([abierta(), ajena], proyectos, "lic-ajena", "A")).toBeNull();
  });
});
