import { describe, expect, it } from "vitest";

import { crearLocal } from "../dominio/fixtures";
import {
  SIN_GIRO,
  cambiosDeFormulario,
  esquemaEditarLocal,
  formularioDeLocal,
} from "./esquemas";

describe("edición de un local", () => {
  it("un local sin giro ni nombre comercial vuelve igual del formulario", () => {
    const local = crearLocal();
    const valores = formularioDeLocal(local);
    expect(valores.giro).toBe(SIN_GIRO);
    expect(cambiosDeFormulario(esquemaEditarLocal.parse(valores))).toEqual({
      areaM2: local.areaM2,
      rentaPlaneada: local.rentaPlaneada,
      ancla: false,
      giro: undefined,
      nombreComercial: undefined,
    });
  });

  it("recorta el nombre comercial y conserva el giro", () => {
    const valores = esquemaEditarLocal.parse({
      ...formularioDeLocal(crearLocal()),
      giro: "moda",
      nombreComercial: "  Boutique Alameda ",
    });
    expect(cambiosDeFormulario(valores)).toMatchObject({
      giro: "moda",
      nombreComercial: "Boutique Alameda",
    });
  });

  it("rechaza área o renta en cero y un giro desconocido", () => {
    const resultado = esquemaEditarLocal.safeParse({
      ...formularioDeLocal(crearLocal()),
      areaM2: 0,
      rentaPlaneada: Number.NaN,
      giro: "ferreteria",
    });
    expect(resultado.success).toBe(false);
    const campos = resultado.error?.issues.map((i) => String(i.path[0]));
    expect(campos).toEqual(expect.arrayContaining(["areaM2", "rentaPlaneada", "giro"]));
  });
});
