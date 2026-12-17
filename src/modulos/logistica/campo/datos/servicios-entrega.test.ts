import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { emitirFactura, repoFacturasVenta, repoPedidos } from "@/modulos/ventas";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { repoMensajes } from "@/nucleo/mensajeria";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import type { ParadaDeRuta } from "../../dominio/tipos";
import { repoRutas } from "../../datos/repositorios";
import { iniciarRuta, llegarAParada, programarRuta } from "../../datos/servicios";
import { idDeOrigenDeAviso } from "../dominio/avisos";
import {
  crearClienteDePrueba,
  crearPedidoDePrueba,
  crearRutaDePrueba,
  DIA_DE_PRUEBA,
  UNIDAD_DE_PRUEBA,
} from "./fixtures";
import {
  agregarEvidencia,
  entregaDeParada,
  firmarEntrega,
  marcarEntregada,
  marcarNoEntregada,
  quitarEvidencia,
  salirARuta,
} from "./servicios-entrega";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;
const DE_ESTA_PRUEBA: readonly IdSolucion[] = ["reparto-con-aviso", "ventas-y-crm"];

function conSoluciones(...prendidas: IdSolucion[]) {
  storeConfiguracion.setState({
    solucionesActivas: [
      ...solucionesOriginales.filter((id) => !DE_ESTA_PRUEBA.includes(id)),
      ...prendidas,
    ],
  });
}

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "entrega.jpg",
  tipo: "image/jpeg",
  tamano: 2048,
  origen: "SUBIDO",
  creadoEn: "2026-12-07T10:00:00-06:00",
};

/** Ruta de prueba en curso, con el operador ya en la primera parada. */
async function enLaPrimeraParada() {
  const datos = await crearRutaDePrueba();
  await iniciarRuta(datos.ruta.id);
  await llegarAParada(datos.ruta.id, "p-1");
  return datos;
}

/** La parada sin `pedidoId`: `programarRuta` no la admite en reparto, pero el dato puede llegar así. */
function sinPedido(parada: ParadaDeRuta): ParadaDeRuta {
  return {
    id: parada.id,
    orden: parada.orden,
    clienteId: parada.clienteId,
    motivo: parada.motivo,
    estado: parada.estado,
  };
}

async function conFotoYFirma(rutaId: string, paradaId: string) {
  await agregarEvidencia(rutaId, paradaId, FOTO);
  await firmarEntrega(rutaId, paradaId, "Juan Pérez");
}

describe("servicios de entrega", () => {
  beforeEach(() => {
    prepararDatosDePrueba();
    conSoluciones(...DE_ESTA_PRUEBA);
  });
  afterEach(() =>
    storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }),
  );

  it("sin foto o sin firma no se marca entregada y la parada sigue pendiente", async () => {
    const { ruta } = await enLaPrimeraParada();
    await expect(marcarEntregada(ruta.id, "p-1")).rejects.toThrow(/foto/);
    await firmarEntrega(ruta.id, "p-1", "Juan Pérez");
    await expect(marcarEntregada(ruta.id, "p-1")).rejects.toThrow(/foto de evidencia/);
    await quitarEvidencia(ruta.id, "p-1", "no-existe");
    const fila = await entregaDeParada(ruta.id, "p-1");
    expect(fila).toMatchObject({ sucursalId: "suc-001", evidencia: [] });
    await agregarEvidencia(ruta.id, "p-2", FOTO);
    await expect(marcarEntregada(ruta.id, "p-2")).rejects.toThrow(/firma/);
    const sinCambio = await repoRutas.obtener(ruta.id);
    expect(sinCambio?.paradas.map((p) => p.estado)).toEqual(["EN_CURSO", "PENDIENTE"]);
  });

  it("con foto y firma entrega, factura el pedido abierto y avisa ENTREGADO con su folio", async () => {
    const { ruta, pedidos } = await enLaPrimeraParada();
    await conFotoYFirma(ruta.id, "p-1");
    const resultado = await marcarEntregada(ruta.id, "p-1");
    expect(resultado.ruta.paradas[0].estado).toBe("ENTREGADA");
    expect(resultado.factura).toMatch(/^A-/);
    expect(resultado.avisoFallido).toBeUndefined();
    const pedido = await repoPedidos.obtener(pedidos[0].id);
    expect(pedido?.estado).toBe("FACTURADO");
    const aviso = (await repoMensajes.listarTodas()).find(
      (m) => m.origen.id === idDeOrigenDeAviso(ruta.id, "p-1", "ENTREGADO"),
    );
    expect(aviso?.estado).toBe("ENVIADO");
    expect(aviso?.automatico).toBe(true);
    expect(aviso?.cuerpo).toContain(resultado.factura);
  });

  it("con reparto-con-aviso apagada no hay mensaje ni factura", async () => {
    conSoluciones("ventas-y-crm");
    const { ruta, pedidos } = await enLaPrimeraParada();
    await conFotoYFirma(ruta.id, "p-1");
    const resultado = await marcarEntregada(ruta.id, "p-1");
    expect(resultado.ruta.paradas[0].estado).toBe("ENTREGADA");
    expect(resultado.factura).toBeUndefined();
    expect(await repoMensajes.listarTodas()).toHaveLength(0);
    expect((await repoPedidos.obtener(pedidos[0].id))?.estado).toBe("ABIERTO");
  });

  it("un pedido ya facturado no se factura dos veces", async () => {
    const { ruta, pedidos } = await enLaPrimeraParada();
    const { factura } = await emitirFactura(pedidos[0].id);
    await conFotoYFirma(ruta.id, "p-1");
    const resultado = await marcarEntregada(ruta.id, "p-1");
    expect(resultado.factura).toBe(factura.folio);
    const delPedido = (await repoFacturasVenta.listarTodas()).filter(
      (f) => f.pedidoId === pedidos[0].id,
    );
    expect(delPedido).toHaveLength(1);
  });

  it("NO_ENTREGADA guarda el motivo y no factura ni avisa", async () => {
    const { ruta, pedidos } = await enLaPrimeraParada();
    const actualizada = await marcarNoEntregada(ruta.id, "p-1", " Cliente ausente ");
    expect(actualizada.paradas[0]).toMatchObject({
      estado: "NO_ENTREGADA",
      motivoDeCierre: "Cliente ausente",
    });
    expect((await entregaDeParada(ruta.id, "p-1"))?.motivoDeNoEntrega).toBe(
      "Cliente ausente",
    );
    expect((await repoPedidos.obtener(pedidos[0].id))?.estado).toBe("ABIERTO");
    expect(await repoMensajes.listarTodas()).toHaveLength(0);
  });

  it("quitar una foto la saca de la fila", async () => {
    const { ruta } = await enLaPrimeraParada();
    await agregarEvidencia(ruta.id, "p-1", FOTO);
    await agregarEvidencia(ruta.id, "p-1", { ...FOTO, id: "arc-2" });
    const fila = await quitarEvidencia(ruta.id, "p-1", "arc-1");
    expect(fila.evidencia.map((a) => a.id)).toEqual(["arc-2"]);
  });

  it("salirARuta envía SALIO a cada parada solo con reparto-con-aviso prendida", async () => {
    const { ruta } = await crearRutaDePrueba();
    const enCurso = await salirARuta(ruta.id);
    expect(enCurso.estado).toBe("EN_CURSO");
    const salidas = (await repoMensajes.listarTodas()).filter((m) =>
      m.origen.id.endsWith(":SALIO"),
    );
    expect(salidas.map((m) => m.origen.id)).toEqual([
      idDeOrigenDeAviso(ruta.id, "p-1", "SALIO"),
      idDeOrigenDeAviso(ruta.id, "p-2", "SALIO"),
    ]);
    expect(salidas.every((m) => m.automatico)).toBe(true);

    prepararDatosDePrueba();
    conSoluciones("ventas-y-crm");
    const otra = await crearRutaDePrueba();
    await salirARuta(otra.ruta.id);
    expect(await repoMensajes.listarTodas()).toHaveLength(0);
  });

  it("parada sin pedido: se entrega sin aviso ni avisoFallido", async () => {
    const { ruta } = await enLaPrimeraParada();
    const actual = await repoRutas.obtener(ruta.id);
    await repoRutas.actualizar(ruta.id, {
      paradas: (actual?.paradas ?? []).map((p) => (p.id === "p-1" ? sinPedido(p) : p)),
    });
    await conFotoYFirma(ruta.id, "p-1");
    const resultado = await marcarEntregada(ruta.id, "p-1");
    expect(resultado.ruta.paradas[0].estado).toBe("ENTREGADA");
    expect(resultado.avisoFallido).toBeUndefined();
    expect(resultado.factura).toBeUndefined();
    expect(resultado.motivoSinFactura).toBeUndefined();
    const entregados = (await repoMensajes.listarTodas()).filter((m) =>
      m.origen.id.endsWith(":ENTREGADO"),
    );
    expect(entregados).toHaveLength(0);
  });

  it("salirARuta: un cliente inexistente no impide iniciar ni avisar a las demás paradas", async () => {
    const { ruta } = await crearRutaDePrueba();
    await repoClientes.eliminar(ruta.paradas[0].clienteId);
    const enCurso = await salirARuta(ruta.id);
    expect(enCurso.estado).toBe("EN_CURSO");
    expect((await repoRutas.obtener(ruta.id))?.estado).toBe("EN_CURSO");
    const salidas = (await repoMensajes.listarTodas()).filter((m) =>
      m.origen.id.endsWith(":SALIO"),
    );
    expect(salidas.map((m) => m.origen.id)).toEqual([
      idDeOrigenDeAviso(ruta.id, "p-2", "SALIO"),
    ]);
  });

  it("si emitirFactura falla la entrega queda marcada con motivoSinFactura", async () => {
    const cliente = await crearClienteDePrueba("Cliente de otra sucursal", "8110000000");
    const pedido = await crearPedidoDePrueba(cliente, "PED-PRUEBA-3", "suc-002");
    const ruta = await programarRuta({
      tipo: "REPARTO",
      fecha: DIA_DE_PRUEBA,
      salida: "09:00",
      unidadId: UNIDAD_DE_PRUEBA,
      paradas: [{ clienteId: cliente, pedidoId: pedido.id, motivo: "Entrega" }],
    });
    await iniciarRuta(ruta.id);
    await conFotoYFirma(ruta.id, "p-1");
    const resultado = await marcarEntregada(ruta.id, "p-1");
    expect(resultado.ruta.paradas[0].estado).toBe("ENTREGADA");
    expect(resultado.factura).toBeUndefined();
    expect(resultado.motivoSinFactura).toMatch(/No se emitió la factura/);
    const aviso = (await repoMensajes.listarTodas()).find(
      (m) => m.origen.id === idDeOrigenDeAviso(ruta.id, "p-1", "ENTREGADO"),
    );
    expect(aviso?.cuerpo).toContain("llegará por separado");
  });

  it("la semilla deja la tanda 1 del paso 16: U-03 entrega la parada 2 con factura y no entrega la 3", async () => {
    // Con el crédito prendido: el cliente de la parada 2 cabe en su línea.
    expect(storeConfiguracion.getState().solucionesActivas).toContain(
      "credito-y-estado-de-cuenta",
    );
    const ruta = (await repoRutas.listarTodas()).find(
      (r) =>
        r.tipo === "REPARTO" &&
        r.fecha === contextoDatos().hoy &&
        r.nombre === "Reparto U-03",
    );
    if (!ruta) throw new Error("La semilla no dejó la ruta de U-03.");
    expect(ruta.operadorId).toBe("usr-017");
    expect(ruta.paradas.map((p) => p.estado)).toEqual([
      "ENTREGADA",
      "PENDIENTE",
      "PENDIENTE",
    ]);
    const entregada = await repoPedidos.obtener(ruta.paradas[0].pedidoId ?? "");
    expect(entregada?.estado).toBe("FACTURADO");

    const segunda = ruta.paradas[1];
    await llegarAParada(ruta.id, segunda.id);
    await conFotoYFirma(ruta.id, segunda.id);
    const resultado = await marcarEntregada(ruta.id, segunda.id);
    expect(resultado.motivoSinFactura).toBeUndefined();
    expect(resultado.factura).toMatch(/^A-/);
    const pedido = await repoPedidos.obtener(segunda.pedidoId ?? "");
    const factura = (await repoFacturasVenta.listarTodas()).find(
      (f) => f.id === pedido?.facturaId,
    );
    expect(factura?.folio).toBe(resultado.factura);
    const aviso = (await repoMensajes.listarTodas()).find(
      (m) => m.origen.id === idDeOrigenDeAviso(ruta.id, segunda.id, "ENTREGADO"),
    );
    expect(aviso?.cuerpo).toContain(resultado.factura);

    const ultima = ruta.paradas[2];
    const cerrada = await marcarNoEntregada(ruta.id, ultima.id, "Cliente ausente");
    expect(cerrada.paradas.map((p) => p.estado)).toEqual([
      "ENTREGADA",
      "ENTREGADA",
      "NO_ENTREGADA",
    ]);
  });
});
