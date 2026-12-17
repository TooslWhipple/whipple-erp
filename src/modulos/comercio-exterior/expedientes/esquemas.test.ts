import { describe, expect, it } from "vitest";

import { esquemaAltaExpediente, esquemaFraccion, esquemaPedimento } from "./esquemas";

function primerMensaje(resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string | undefined {
  return resultado.success ? undefined : resultado.error?.issues[0]?.message;
}

describe("esquemas del expediente aduanal", () => {
  it("un alta sin embarque o sin agente se rechaza con su mensaje", () => {
    expect(
      primerMensaje(
        esquemaAltaExpediente.safeParse({ embarqueId: "", agenteAduanal: "X" }),
      ),
    ).toBe("Elige el embarque.");
    expect(
      primerMensaje(
        esquemaAltaExpediente.safeParse({ embarqueId: "emb-0001", agenteAduanal: "  " }),
      ),
    ).toBe("Escribe el agente aduanal.");
    expect(
      esquemaAltaExpediente.safeParse({
        embarqueId: "emb-0001",
        agenteAduanal: "Grupo Aduanal del Pacífico",
      }).success,
    ).toBe(true);
  });

  it("un pedimento de 14 dígitos y una fracción de 9 se rechazan con su mensaje", () => {
    expect(
      primerMensaje(esquemaPedimento.safeParse({ pedimento: "26 47 3807 600123" })),
    ).toBe("El pedimento lleva 15 dígitos: año, aduana, patente y numeración.");
    expect(
      primerMensaje(esquemaFraccion.safeParse({ fraccionArancelaria: "401519990" })),
    ).toBe(
      "La fracción arancelaria lleva 8 dígitos, o 10 con el número de identificación comercial.",
    );
  });

  it("los válidos pasan con o sin espacios", () => {
    expect(esquemaPedimento.safeParse({ pedimento: "26 47 3807 6001234" }).success).toBe(
      true,
    );
    expect(esquemaPedimento.safeParse({ pedimento: "264738076001234" }).success).toBe(
      true,
    );
    expect(esquemaFraccion.safeParse({ fraccionArancelaria: "4015 19 99" }).success).toBe(
      true,
    );
    expect(
      esquemaFraccion.safeParse({ fraccionArancelaria: "4015.19.99.01" }).success,
    ).toBe(true);
  });
});
