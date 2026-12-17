import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  pedidoAbierto,
  repoOrdenesCompra,
  repoSeguimientosDePedido,
} from "@/modulos/compras";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { DOCUMENTOS_ADUANALES } from "../dominio/expedientes";
import type { Embarque } from "../dominio/tipos";
import {
  EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
  EMBARQUE_EN_ADUANA_DEMO_ID,
  EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
  EMBARQUE_ETA_VENCIDA_DEMO_ID,
} from "./demo";
import { repoEmbarques, repoExpedientes } from "./repositorios";
import {
  avanzarEmbarque,
  crearEmbarque,
  editarEmbarque,
  type EntradaEmbarque,
} from "./servicios";

const HOY = "2026-12-07";

const ENTRADA: EntradaEmbarque = {
  proveedor: "Ningbo Ocean Tools Ltd.",
  mercancia: "Herramienta eléctrica de mano",
  naviera: "COSCO Shipping",
  booking: "COSU-BK-0000001",
  bl: "COSU000000001",
  puertoOrigen: "Ningbo",
  puertoDestino: "Lázaro Cárdenas",
  etd: "2026-12-20",
  eta: "2027-01-22",
  contenedores: [{ numero: "cosu 1234567", tipo: "40" }],
};

function entradaDe(embarque: Embarque): EntradaEmbarque {
  return {
    proveedor: embarque.proveedor,
    mercancia: embarque.mercancia,
    naviera: embarque.naviera,
    booking: embarque.booking,
    bl: embarque.bl,
    puertoOrigen: embarque.puertoOrigen,
    puertoDestino: embarque.puertoDestino,
    etd: embarque.etd,
    eta: embarque.eta,
    contenedores: embarque.contenedores,
    ordenCompraId: embarque.ordenCompraId,
  };
}

async function embarque(id: string): Promise<Embarque> {
  const encontrado = await repoEmbarques.obtener(id);
  if (!encontrado) throw new Error(`Falta el embarque ${id} en la semilla.`);
  return encontrado;
}

describe("servicios de embarques", () => {
  const original = storeConfiguracion.getState().solucionesActivas;
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
  afterEach(() => storeConfiguracion.setState({ solucionesActivas: original }));

  const conExpedientes = () =>
    storeConfiguracion.setState({
      solucionesActivas: [
        ...original.filter((id) => id !== "expedientes-aduanales"),
        "expedientes-aduanales",
      ],
    });
  const sinExpedientes = () =>
    storeConfiguracion.setState({
      solucionesActivas: original.filter((id) => id !== "expedientes-aduanales"),
    });

  it("crear da un embarque en fabricación con folio consecutivo y contenedores normalizados", async () => {
    const primero = await crearEmbarque(ENTRADA);
    const segundo = await crearEmbarque({
      ...ENTRADA,
      contenedores: [{ numero: "COSU7654321", tipo: "20" }],
    });
    expect(primero.estado).toBe("FABRICACION");
    expect(primero.estadoDesde).toBe(HOY);
    expect(primero.bitacora).toHaveLength(1);
    expect(primero.contenedores[0].numero).toBe("COSU1234567");
    const numero = (folio: string) => Number(folio.slice(-4));
    expect(primero.referencia).toMatch(/^SHP-2026-\d{4}$/);
    expect(numero(segundo.referencia)).toBe(numero(primero.referencia) + 1);
  });

  it("rechaza una ETA anterior a la ETD", async () => {
    await expect(crearEmbarque({ ...ENTRADA, eta: "2026-12-19" })).rejects.toThrow(
      "La ETA no puede ser anterior a la ETD.",
    );
  });

  it("avanzar de tránsito a aduana con orden ligada registra el aviso y lo informa", async () => {
    const { embarque: avanzado, aviso } = await avanzarEmbarque(
      EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
    );
    expect(avanzado.estado).toBe("EN_ADUANA");
    expect(avanzado.estadoDesde).toBe(HOY);
    expect(avanzado.bitacora.at(-1)?.estado).toBe("EN_ADUANA");
    expect(aviso).toEqual({ avisado: true });
    const seguimiento = (await repoSeguimientosDePedido.listarTodas()).find(
      (s) => s.ordenId === avanzado.ordenCompraId,
    );
    expect(seguimiento?.etapa).toBe("ADUANA");
  });

  it("sin orden avanza sin aviso", async () => {
    const resultado = await avanzarEmbarque(EMBARQUE_ETA_VENCIDA_DEMO_ID);
    expect(resultado.embarque.estado).toBe("EN_ADUANA");
    expect(resultado.aviso).toBeUndefined();
  });

  it("de aduana a terrestre con el expediente incompleto se rechaza y pide liberarlo", async () => {
    conExpedientes();
    await expect(avanzarEmbarque(EMBARQUE_EN_ADUANA_DEMO_ID)).rejects.toThrow(
      /^Libera el expediente/,
    );
    expect((await embarque(EMBARQUE_EN_ADUANA_DEMO_ID)).estado).toBe("EN_ADUANA");
  });

  it("de aduana a terrestre con el expediente liberado pasa", async () => {
    conExpedientes();
    const expediente = (await repoExpedientes.listarTodas()).find(
      (x) => x.embarqueId === EMBARQUE_EN_ADUANA_DEMO_ID,
    );
    if (!expediente) throw new Error("Falta el expediente del embarque en aduana.");
    await repoExpedientes.actualizar(expediente.id, {
      documentos: DOCUMENTOS_ADUANALES.map((tipo) => ({ tipo, recibidoEn: HOY })),
      liberadoEn: HOY,
    });
    const { embarque: avanzado, aviso } = await avanzarEmbarque(
      EMBARQUE_EN_ADUANA_DEMO_ID,
    );
    expect(avanzado.estado).toBe("TERRESTRE");
    expect(aviso).toBeUndefined();
  });

  it("sin expediente, con la solución prendida pide abrirlo y con la solución apagada pasa", async () => {
    const nuevo = await crearEmbarque(ENTRADA);
    for (let i = 0; i < 3; i++) await avanzarEmbarque(nuevo.id);
    expect((await embarque(nuevo.id)).estado).toBe("EN_ADUANA");
    conExpedientes();
    await expect(avanzarEmbarque(nuevo.id)).rejects.toThrow(
      /^Abre el expediente aduanal/,
    );
    sinExpedientes();
    expect((await avanzarEmbarque(nuevo.id)).embarque.estado).toBe("TERRESTRE");
  });

  it("un cerrado no se avanza ni se edita", async () => {
    const cerrado = await embarque(EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID);
    await expect(avanzarEmbarque(cerrado.id)).rejects.toThrow(/ya está cerrado/);
    await expect(editarEmbarque(cerrado.id, entradaDe(cerrado))).rejects.toThrow(
      /está cerrado: no se edita/,
    );
  });

  it("editar no cambia estado ni referencia", async () => {
    const original = await embarque(EMBARQUE_ETA_VENCIDA_DEMO_ID);
    const editado = await editarEmbarque(original.id, {
      ...entradaDe(original),
      mercancia: "Rodamientos de bolas",
    });
    expect(editado.mercancia).toBe("Rodamientos de bolas");
    expect(editado.estado).toBe(original.estado);
    expect(editado.referencia).toBe(original.referencia);
  });

  it("editar con una orden cancelada o de otra sucursal se rechaza", async () => {
    const enTransito = await embarque(EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID);
    const ordenes = await repoOrdenesCompra.listarTodas();
    const abiertaDeLaMatriz = ordenes.find(
      (o) =>
        o.sucursalId === "suc-001" &&
        pedidoAbierto(o) &&
        o.id !== enTransito.ordenCompraId,
    );
    if (!abiertaDeLaMatriz) throw new Error("Falta otra orden abierta de la Matriz.");
    const cancelada = await repoOrdenesCompra.actualizar(abiertaDeLaMatriz.id, {
      cancelada: true,
    });
    const deGuadalajara = ordenes.find(
      (o) => o.sucursalId === "suc-002" && pedidoAbierto(o),
    );
    expect(deGuadalajara).toBeDefined();
    await expect(
      editarEmbarque(enTransito.id, {
        ...entradaDe(enTransito),
        ordenCompraId: cancelada.id,
      }),
    ).rejects.toThrow(ErrorDeNegocio);
    await expect(
      editarEmbarque(enTransito.id, {
        ...entradaDe(enTransito),
        ordenCompraId: deGuadalajara?.id,
      }),
    ).rejects.toThrow(/es de otra sucursal/);
  });
});
