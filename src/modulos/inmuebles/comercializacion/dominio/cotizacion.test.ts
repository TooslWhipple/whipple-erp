import { describe, expect, it } from "vitest";

import { crearContrato, crearLocal } from "../../dominio/fixtures";
import {
  HORAS_APARTADO,
  apartadoVencido,
  apartadoVigente,
  cotizacionesVisibles,
  derivarPasos,
  diferenciaContraAnterior,
  documentosFaltantes,
  hayOfertaNueva,
  localCotizable,
  localLiberable,
  mensajeDeReenvio,
  resumenEconomico,
  situacionExcepcion,
  sumarHoras,
  veTodasLasCotizaciones,
} from "./cotizacion";
import { crearCotizacion, crearExcepcion } from "./fixtures";
import type { Candado } from "./tipos";

const ENVIO = "2026-12-01T09:00:00-06:00";

describe("apartado de 72 horas", () => {
  it("sumar horas conserva el desfase y cruza días", () => {
    expect(sumarHoras(ENVIO, HORAS_APARTADO)).toBe("2026-12-04T09:00:00-06:00");
    expect(sumarHoras("2026-12-31T23:30:00-06:00", 1)).toBe("2027-01-01T00:30:00-06:00");
    expect(sumarHoras("2026-12-01T09:00:00Z", 2)).toBe("2026-12-01T11:00:00Z");
  });

  it("el apartado vence a las 72 horas", () => {
    const cotizacion = crearCotizacion({
      apartadoHasta: sumarHoras(ENVIO, HORAS_APARTADO),
    });
    expect(apartadoVigente(cotizacion, "2026-12-04T08:59:59-06:00")).toBe(true);
    expect(apartadoVigente(cotizacion, "2026-12-04T09:00:00-06:00")).toBe(false);
    expect(apartadoVencido(cotizacion, "2026-12-04T09:00:00-06:00")).toBe(true);
  });

  it("compara instantes aunque traigan otro desfase", () => {
    const cotizacion = crearCotizacion({ apartadoHasta: "2026-12-04T09:00:00-06:00" });
    expect(apartadoVigente(cotizacion, "2026-12-04T14:59:00Z")).toBe(true);
    expect(apartadoVigente(cotizacion, "2026-12-04T15:00:00Z")).toBe(false);
  });

  it("solo una cotización enviada aparta", () => {
    const borrador = crearCotizacion({ estado: "BORRADOR" });
    expect(apartadoVigente(borrador, ENVIO)).toBe(false);
    expect(apartadoVencido(borrador, "2027-01-01T00:00:00-06:00")).toBe(false);
  });

  it("solo se cotiza o aparta un local disponible o ya en cotización", () => {
    expect(localCotizable(crearLocal({ estatus: "DISPONIBLE" }))).toBe(true);
    expect(localCotizable(crearLocal({ estatus: "EN_COTIZACION" }))).toBe(true);
    expect(localCotizable(crearLocal({ estatus: "OCUPADO" }))).toBe(false);
  });

  it("un local en cotización se libera solo si nadie más lo retiene", () => {
    const local = crearLocal({ estatus: "EN_COTIZACION" });
    const ahora = "2026-12-05T09:00:00-06:00";
    const vencida = crearCotizacion();
    const vigente = crearCotizacion({
      id: "cre-2",
      apartadoHasta: "2026-12-06T09:00:00-06:00",
    });
    expect(localLiberable(local, [vencida], [], ahora)).toBe(true);
    expect(localLiberable(local, [vencida, vigente], [], ahora)).toBe(false);
    expect(localLiberable(local, [vencida, vigente], [], ahora, "cre-2")).toBe(true);
    expect(
      localLiberable(local, [vencida], [crearContrato({ estado: "EN_FIRMA" })], ahora),
    ).toBe(false);
    expect(localLiberable(crearLocal(), [vencida], [], ahora)).toBe(false);
  });
});

describe("quién ve qué cotizaciones", () => {
  const propias = crearCotizacion({ id: "cre-1", vendedorId: "usr-010" });
  const ajena = crearCotizacion({ id: "cre-2", vendedorId: "usr-011" });

  it("un vendedor solo ve las suyas", () => {
    expect(cotizacionesVisibles([propias, ajena], "usr-010", false)).toEqual([propias]);
    expect(cotizacionesVisibles([propias, ajena], undefined, false)).toEqual([]);
  });

  it("con permiso de generar contratos, autorizar o aplicar excepciones se ven todas", () => {
    for (const permiso of [
      "inmuebles.contratos.generar",
      "inmuebles.excepciones.autorizar",
      "inmuebles.excepciones.aplicar",
    ]) {
      expect(veTodasLasCotizaciones((codigo) => codigo === permiso)).toBe(true);
    }
    expect(
      veTodasLasCotizaciones((codigo) => codigo === "inmuebles.cotizaciones.ver"),
    ).toBe(false);
    expect(cotizacionesVisibles([propias, ajena], "usr-010", true)).toHaveLength(2);
  });
});

describe("cálculos de la cotización", () => {
  it("el resumen económico compara contra el mínimo en pesos, porcentaje y por el plazo", () => {
    const resumen = resumenEconomico(
      { rentaMensual: 8_100, plazoMeses: 12, depositoMeses: 2, mesesGracia: 1 },
      9_000,
    );
    expect(resumen).toEqual({
      valorTotal: 97_200,
      primerPago: 16_200,
      diferenciaMinimo: -900,
      diferenciaPct: -10,
      diferenciaPlazo: -10_800,
    });
  });

  it("los documentos requeridos dependen del tipo de persona", () => {
    expect(documentosFaltantes("FISICA", [])).toHaveLength(3);
    expect(documentosFaltantes("MORAL", [])).toHaveLength(5);
    expect(
      documentosFaltantes("MORAL", [
        { tipo: "ACTA_CONSTITUTIVA", entregadoEl: "2026-12-01" },
      ]),
    ).not.toContain("ACTA_CONSTITUTIVA");
  });

  it("una oferta nueva es un cambio de renta, plazo o gracia", () => {
    const base = { rentaMensual: 9_000, plazoMeses: 12, mesesGracia: 0 };
    expect(hayOfertaNueva(base, { ...base })).toBe(false);
    expect(hayOfertaNueva(base, { ...base, mesesGracia: 1 })).toBe(true);
    const ofertas = [
      { ...base, momento: ENVIO, vendedorId: "usr-010" },
      { ...base, rentaMensual: 9_400, momento: ENVIO, vendedorId: "usr-010" },
    ];
    expect(diferenciaContraAnterior(ofertas, 0)).toBeNull();
    expect(diferenciaContraAnterior(ofertas, 1)).toBe(400);
  });

  it("los pasos se retienen en los candados mientras alguno falla", () => {
    const falla: Candado = { id: "AVAL", nombre: "Aval", estado: "FALLA", detalle: "" };
    const pasos = derivarPasos({
      arrendatario: "Cliente",
      cotizacion: { folio: "CRE-2026-0001", estado: "ENVIADA" },
      candados: [falla],
      excepcionPendiente: false,
    });
    expect(pasos.map((p) => p.estado)).toEqual([
      "HECHO",
      "HECHO",
      "ACTUAL",
      "PENDIENTE",
      "PENDIENTE",
    ]);
    const firmado = derivarPasos({
      arrendatario: "Cliente",
      cotizacion: { folio: "CRE-2026-0001", estado: "CONTRATO_GENERADO" },
      candados: [],
      excepcionPendiente: false,
      contrato: { folio: "CTR-2026-0001", estado: "VIGENTE" },
    });
    expect(firmado.every((p) => p.estado === "HECHO")).toBe(true);
  });
});

describe("situación de la excepción", () => {
  it("pendiente espera a Dirección y luego a quien la aplica; autorizada ya está aplicada", () => {
    const pendiente = crearExcepcion();
    expect(situacionExcepcion(pendiente)).toBe("POR_AUTORIZAR");
    const [direccion, aplicacion] = pendiente.pasos;
    const autorizadaPorDireccion = crearExcepcion({
      pasos: [
        { ...direccion, decision: "AUTORIZAR", resueltoPor: "usr-001" },
        aplicacion,
      ],
    });
    expect(situacionExcepcion(autorizadaPorDireccion)).toBe("POR_APLICAR");
    expect(situacionExcepcion(crearExcepcion({ estado: "AUTORIZADA" }))).toBe("APLICADA");
  });
});

describe("reenvío de la cotización", () => {
  const datos = {
    cotizacion: crearCotizacion(),
    destinatario: "Café Tierra Alta",
    local: "A-09",
    plaza: "Plaza Norte",
  };

  it("por WhatsApp es corto y recuerda renta, plazo, vigencia y apartado", () => {
    const mensaje = mensajeDeReenvio(datos, "WHATSAPP");
    expect(mensaje.startsWith("Hola, Café Tierra Alta:")).toBe(true);
    expect(mensaje).toContain("CRE-2026-0001");
    expect(mensaje).toContain("local A-09 en Plaza Norte");
    expect(mensaje).toContain("12 meses");
    expect(mensaje).toContain("vigente hasta el 16 dic 2026");
    expect(mensaje).toContain("apartado hasta el 04 dic 2026 · 09:00");
    expect(mensaje).not.toContain("Asunto");
  });

  it("por correo lleva asunto y saludo, y sin apartado no lo menciona", () => {
    const mensaje = mensajeDeReenvio(
      { ...datos, cotizacion: crearCotizacion({ apartadoHasta: undefined }) },
      "CORREO",
    );
    expect(mensaje.startsWith("Asunto: Cotización CRE-2026-0001 · Local A-09")).toBe(
      true,
    );
    expect(mensaje).toContain("Estimado(a) Café Tierra Alta:");
    expect(mensaje).toContain("Te reenviamos la cotización CRE-2026-0001");
    expect(mensaje).not.toContain("apartado");
  });
});
