import { describe, expect, it } from "vitest";

import {
  DOCUMENTOS_ADUANALES,
  ETIQUETA_DOCUMENTO_ADUANAL,
  documentosEnBlanco,
  estadoDeExpediente,
  formatearFraccion,
  formatearPedimento,
  indicadoresDeExpedientes,
  pendientesDe,
  puedeLiberar,
  puedeMarcar,
  validarFraccion,
  validarPedimento,
} from "./expedientes";
import { unExpediente } from "./fixtures";

describe("expediente aduanal", () => {
  it("un expediente nuevo trae los siete documentos en blanco y está en integración", () => {
    const documentos = documentosEnBlanco();
    expect(documentos).toHaveLength(7);
    expect(documentos.every((d) => d.recibidoEn === undefined)).toBe(true);
    expect(documentos.map((d) => d.tipo)).toEqual(DOCUMENTOS_ADUANALES);
    expect(estadoDeExpediente({ documentos })).toBe("EN_INTEGRACION");
    for (const tipo of DOCUMENTOS_ADUANALES) {
      expect(ETIQUETA_DOCUMENTO_ADUANAL[tipo], tipo).toBeTruthy();
    }
  });

  it("con los siete recibidos está listo, y con fecha de liberación, liberado", () => {
    const completo = unExpediente({}, DOCUMENTOS_ADUANALES);
    expect(estadoDeExpediente(completo)).toBe("LISTO");
    expect(estadoDeExpediente({ ...completo, liberadoEn: "2026-12-06" })).toBe(
      "LIBERADO",
    );
  });

  it("los pendientes dicen la tarea de cada documento que falta, en orden", () => {
    const expediente = unExpediente({}, [
      "FACTURA_COMERCIAL",
      "LISTA_DE_EMPAQUE",
      "CONOCIMIENTO_DE_EMBARQUE",
      "CERTIFICADO_DE_ORIGEN",
      "PAGO_DE_CONTRIBUCIONES",
    ]);
    expect(pendientesDe(expediente)).toEqual([
      { tipo: "CLASIFICACION_ARANCELARIA", leyenda: "Revisar clasificación arancelaria" },
      { tipo: "PEDIMENTO", leyenda: "Subir pedimento" },
    ]);
  });

  it("valida el pedimento de 15 dígitos con o sin espacios", () => {
    expect(validarPedimento("26 47 3807 6001234")).toBe(true);
    expect(validarPedimento("264738076001234")).toBe(true);
    expect(validarPedimento("26 47 3807 600123")).toBe(false);
    expect(validarPedimento("26 47 3807 600123A")).toBe(false);
    expect(formatearPedimento("264738076001234")).toBe("26 47 3807 6001234");
  });

  it("la fracción de 8 y la de 10 dígitos valen y una de 9 no", () => {
    expect(validarFraccion("40151999")).toBe(true);
    expect(validarFraccion("4015.19.99.01")).toBe(true);
    expect(validarFraccion("401519990")).toBe(false);
    expect(formatearFraccion("40151999")).toBe("4015.19.99");
    expect(formatearFraccion("4015 1999 01")).toBe("4015.19.99.01");
  });

  it("no se marca el pedimento sin número ni la clasificación sin fracción", () => {
    const expediente = unExpediente();
    expect(puedeMarcar(expediente, "PEDIMENTO").puede).toBe(false);
    expect(puedeMarcar(expediente, "CLASIFICACION_ARANCELARIA").puede).toBe(false);
    expect(puedeMarcar(expediente, "FACTURA_COMERCIAL").puede).toBe(true);
    expect(
      puedeMarcar({ ...expediente, pedimento: "26 47 3807 6001234" }, "PEDIMENTO").puede,
    ).toBe(true);
    expect(
      puedeMarcar({ ...expediente, liberadoEn: "2026-12-06" }, "FACTURA_COMERCIAL").puede,
    ).toBe(false);
  });

  it("no se libera con un documento faltante ni dos veces", () => {
    const faltaUno = unExpediente({}, DOCUMENTOS_ADUANALES.slice(1));
    const resultado = puedeLiberar(faltaUno);
    expect(resultado).toEqual({
      puede: false,
      motivo: "Para liberar hay que completar el checklist: 1 documento pendiente.",
    });
    const completo = unExpediente({}, DOCUMENTOS_ADUANALES);
    expect(puedeLiberar(completo)).toEqual({ puede: true });
    expect(puedeLiberar({ ...completo, liberadoEn: "2026-12-06" }).puede).toBe(false);
  });

  it("los indicadores cuentan por estado y suman los documentos que faltan sin liberar", () => {
    const indicadores = indicadoresDeExpedientes([
      unExpediente({ id: "a" }, ["FACTURA_COMERCIAL"]),
      unExpediente({ id: "b" }, DOCUMENTOS_ADUANALES),
      unExpediente({ id: "c", liberadoEn: "2026-12-06" }, DOCUMENTOS_ADUANALES.slice(2)),
    ]);
    expect(indicadores).toEqual({
      enIntegracion: 1,
      listos: 1,
      liberados: 1,
      documentosPendientes: 6,
    });
  });
});
