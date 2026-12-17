import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { repoAutorizaciones, type Autorizacion } from "@/nucleo/autorizaciones";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarMeses } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { crearCotizacion, crearExcepcion } from "../../comercializacion/dominio/fixtures";
import { repoCotizaciones } from "../../comercializacion/datos/repositorios";
import { registrarFirma } from "../../comercializacion/datos/servicios";
import { repoContratos, repoLocales } from "../../datos/repositorios";
import type { ContratoRenta } from "../../dominio/tipos";
import { repoComisiones } from "./repositorios";
import {
  esquemaDeComisiones,
  generarComisionesDeContrato,
  guardarCampana,
  guardarEsquemaDeComisiones,
  marcarComisionPagada,
} from "./servicios-comisiones";

const RENTA = 18_000;

/** Un contrato en firma de 36 meses que nace de una cotización del vendedor `usr-010`. */
async function contratoEnFirma(
  cambios: Partial<ContratoRenta> = {},
  vendedorId = "usr-010",
): Promise<ContratoRenta> {
  const local = (await repoLocales.listar()).find((l) => l.estatus === "DISPONIBLE");
  const [cliente] = await repoClientes.listarTodas();
  if (!local) throw new Error("La semilla debe traer locales disponibles.");
  const { hoy } = contextoDatos();
  const cotizacion = await repoCotizaciones.crear({
    ...crearCotizacion({
      localId: local.id,
      destinatario: { tipo: "CLIENTE", clienteId: cliente.id },
      rentaMensual: RENTA,
      vendedorId,
      estado: "CONTRATO_GENERADO",
    }),
    folio: "CRE-2026-9001",
  });
  return repoContratos.crear({
    folio: "CTR-2026-9001",
    localId: local.id,
    clienteId: cliente.id,
    inicio: hoy,
    fin: sumarMeses(hoy, 36),
    rentaMensual: RENTA,
    estado: "EN_FIRMA",
    cotizacionId: cotizacion.id,
    depositoMeses: 1,
    mesesGracia: 0,
    reglaPactada: local.regla,
    ...cambios,
  });
}

/** Una excepción de precio de la cotización del contrato, en el estado dado. */
async function excepcion(
  contrato: ContratoRenta,
  cambios: Partial<Autorizacion>,
): Promise<void> {
  // El repositorio le asigna id y fechas propios.
  await repoAutorizaciones.crear(
    crearExcepcion({
      origen: { id: contrato.cotizacionId ?? "", ruta: "/", etiqueta: "CRE-2026-9001" },
      importe: RENTA,
      ...cambios,
    }),
  );
}

async function comisionesDe(contratoId: string) {
  return (await repoComisiones.listarTodas()).filter((c) => c.contratoId === contratoId);
}

beforeEach(() => prepararDatosDePrueba());
afterEach(() => vi.restoreAllMocks());

describe("la firma que comisiona", () => {
  it("firmar un contrato con cotización genera tres comisiones y no las duplica", async () => {
    const contrato = await contratoEnFirma();
    await registrarFirma(contrato.id);
    const comisiones = await comisionesDe(contrato.id);
    expect(
      comisiones.map((c) => [c.concepto, c.usuarioId, c.base, c.porcentaje, c.monto]),
    ).toEqual([
      ["ASESOR", "usr-010", 216_000, 4, 8_640],
      ["BONO_SIN_EXCEPCION", "usr-010", 216_000, 1, 2_160],
      ["MANDO_MEDIO", "usr-009", 216_000, 1, 2_160],
    ]);
    expect(await generarComisionesDeContrato(contrato.id)).toEqual([]);
    expect(await comisionesDe(contrato.id)).toHaveLength(3);
  });

  it("con una excepción autorizada no hay bono, aunque luego haya una pendiente", async () => {
    const contrato = await contratoEnFirma();
    await excepcion(contrato, { estado: "AUTORIZADA" });
    await excepcion(contrato, { estado: "PENDIENTE" });
    await registrarFirma(contrato.id);
    expect((await comisionesDe(contrato.id)).map((c) => c.concepto)).toEqual([
      "ASESOR",
      "MANDO_MEDIO",
    ]);
  });

  it("una excepción solo pendiente no quita el bono", async () => {
    const contrato = await contratoEnFirma();
    await excepcion(contrato, { estado: "PENDIENTE" });
    await registrarFirma(contrato.id);
    expect((await comisionesDe(contrato.id)).map((c) => c.concepto)).toContain(
      "BONO_SIN_EXCEPCION",
    );
  });

  it("una renovación y un vendedor fuera del equipo comercial no comisionan", async () => {
    const vigente = (await repoContratos.listar()).find((c) => c.estado === "VIGENTE");
    const renovacion = await contratoEnFirma({ contratoAnteriorId: vigente?.id });
    expect(await generarComisionesDeContrato(renovacion.id)).toEqual([]);
    const ajeno = await contratoEnFirma({ folio: "CTR-2026-9002" }, "usr-003");
    expect(await generarComisionesDeContrato(ajeno.id)).toEqual([]);
  });

  it("una falla al crear una comisión deja el contrato en firma, el local como estaba y ninguna comisión", async () => {
    const contrato = await contratoEnFirma();
    const local = await repoLocales.obtener(contrato.localId);
    const crear = repoComisiones.crear.bind(repoComisiones);
    vi.spyOn(repoComisiones, "crear")
      .mockImplementationOnce(crear)
      .mockRejectedValueOnce(new ErrorDeNegocio("Falla simulada."));
    await expect(registrarFirma(contrato.id)).rejects.toThrow("Falla simulada.");
    expect((await repoContratos.obtener(contrato.id))?.estado).toBe("EN_FIRMA");
    expect(await repoLocales.obtener(contrato.localId)).toMatchObject({
      estatus: local?.estatus,
      clienteId: local?.clienteId,
      giro: local?.giro,
      nombreComercial: local?.nombreComercial,
      libreDesde: local?.libreDesde,
    });
    expect(await comisionesDe(contrato.id)).toEqual([]);
  });
});

describe("esquema, pagos y campañas", () => {
  it("el esquema es el de la sucursal activa y con «Todas» no se guarda", async () => {
    const esquema = await esquemaDeComisiones();
    expect(esquema.sucursalId).toBe(contextoDatos().sucursalActivaId);
    const guardado = await guardarEsquemaDeComisiones({
      asesorPct: 5,
      bonoSinExcepcionPct: 0,
      mandoMedioPct: 2,
      mandosMedios: ["usr-009", "usr-009"],
    });
    expect(guardado).toMatchObject({
      id: esquema.id,
      asesorPct: 5,
      mandosMedios: ["usr-009"],
    });
    await expect(
      guardarEsquemaDeComisiones({ ...guardado, asesorPct: 120 }),
    ).rejects.toThrow(/0 a 100/);
    await expect(
      guardarEsquemaDeComisiones({
        ...guardado,
        asesorPct: 0,
        bonoSinExcepcionPct: 0,
        mandoMedioPct: 0,
      }),
    ).rejects.toThrow(/al menos un porcentaje/);
    const contexto = { ...contextoDatos(), sucursalActivaId: null };
    configurarContextoDatos(() => contexto);
    await expect(guardarEsquemaDeComisiones(guardado)).rejects.toThrow(
      /Elige una sucursal/,
    );
  });

  it("marcar pagada rechaza una ya pagada", async () => {
    const contrato = await contratoEnFirma();
    await registrarFirma(contrato.id);
    const [comision] = await comisionesDe(contrato.id);
    const { hoy } = contextoDatos();
    expect((await marcarComisionPagada(comision.id, hoy)).pagadaEl).toBe(hoy);
    await expect(marcarComisionPagada(comision.id, hoy)).rejects.toThrow(
      /ya está pagada/,
    );
  });

  it("guardar una campaña valida nombre, fechas e inversión y crea con el siguiente id", async () => {
    const entrada = {
      nombre: "Volanteo",
      canal: "EVENTO" as const,
      inicio: "2026-12-01",
      inversion: 5_000,
    };
    const nueva = await guardarCampana(entrada);
    expect(nueva.id).toMatch(/^cmp-\d{4}$/);
    await expect(guardarCampana({ ...entrada, nombre: " " })).rejects.toThrow(/nombre/);
    await expect(guardarCampana({ ...entrada, fin: "2026-11-01" })).rejects.toThrow(
      /anterior a su inicio/,
    );
    await expect(guardarCampana({ ...entrada, inversion: -1 })).rejects.toThrow(
      /negativa/,
    );
    const editada = await guardarCampana({ ...entrada, nombre: "Volanteo 2" }, nueva.id);
    expect(editada).toMatchObject({ id: nueva.id, nombre: "Volanteo 2" });
  });
});
