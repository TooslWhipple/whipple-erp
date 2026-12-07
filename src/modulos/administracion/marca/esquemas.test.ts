import { describe, expect, it } from "vitest";

import {
  TAMANO_MAXIMO_LOGO,
  bytesDeUrlDeDatos,
  errorDeArchivoLogo,
  esquemaMarca,
} from "./esquemas";

const LOGO_CHICO = `data:image/png;base64,${"A".repeat(400)}`;

function logoDeBytes(bytes: number): string {
  return `data:image/png;base64,${"A".repeat(Math.ceil((bytes * 4) / 3))}`;
}

const valida = {
  nombre: "Constructora del Norte",
  lema: "Obras que duran",
  colorPrimario: "#2f5bea",
  logo: LOGO_CHICO,
};

describe("esquemaMarca", () => {
  it("acepta una marca válida, con o sin logo", () => {
    expect(esquemaMarca.safeParse(valida).success).toBe(true);
    expect(esquemaMarca.safeParse({ ...valida, logo: undefined }).success).toBe(true);
    expect(esquemaMarca.safeParse({ ...valida, lema: "" }).success).toBe(true);
  });

  it("rechaza un nombre vacío", () => {
    const resultado = esquemaMarca.safeParse({ ...valida, nombre: "   " });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe("Escribe el nombre de la empresa.");
  });

  it("rechaza un color que no es hexadecimal", () => {
    expect(esquemaMarca.safeParse({ ...valida, colorPrimario: "azul" }).success).toBe(
      false,
    );
    expect(esquemaMarca.safeParse({ ...valida, colorPrimario: "#2f5bez" }).success).toBe(
      false,
    );
  });

  it("rechaza un logo que pasa de 200 KB", () => {
    expect(
      esquemaMarca.safeParse({ ...valida, logo: logoDeBytes(TAMANO_MAXIMO_LOGO) })
        .success,
    ).toBe(true);
    const grande = esquemaMarca.safeParse({
      ...valida,
      logo: logoDeBytes(TAMANO_MAXIMO_LOGO + 1024),
    });
    expect(grande.success).toBe(false);
    expect(grande.error?.issues[0]?.message).toContain("200 KB");
  });

  it("rechaza un logo que no es PNG, JPG ni SVG", () => {
    expect(
      esquemaMarca.safeParse({ ...valida, logo: "data:image/gif;base64,AAAA" }).success,
    ).toBe(false);
  });
});

describe("logo", () => {
  it("mide el contenido de la URL de datos", () => {
    expect(bytesDeUrlDeDatos("data:image/png;base64,AAAA")).toBe(3);
    expect(bytesDeUrlDeDatos("data:image/png;base64,AAA=")).toBe(2);
    expect(bytesDeUrlDeDatos("data:image/svg+xml,%3Csvg%3E%3C%2Fsvg%3E")).toBe(11);
  });

  it("revisa tipo y tamaño del archivo antes de leerlo", () => {
    expect(errorDeArchivoLogo({ type: "image/png", size: 1000 })).toBeUndefined();
    expect(errorDeArchivoLogo({ type: "image/gif", size: 1000 })).toContain(
      "PNG, JPG o SVG",
    );
    expect(
      errorDeArchivoLogo({ type: "image/svg+xml", size: TAMANO_MAXIMO_LOGO + 1 }),
    ).toContain("200 KB");
  });
});
