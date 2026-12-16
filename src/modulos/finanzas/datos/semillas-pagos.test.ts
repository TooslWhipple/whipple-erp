import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { inicioDeMes } from "@/nucleo/fechas";

import { esClabeValida } from "../dominio/clabe";
import { emparejarDeposito, type ContextoEmparejamiento } from "../dominio/conciliacion";
import { estadoDeLiga } from "../dominio/liga";
import {
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaMovimientosBancarios,
  semillaPagos,
} from "./semillas";
import { semillaClabes, semillaDepositos, semillaLigasDePago } from "./semillas-pagos";

const HOY = "2026-12-15";
const cuentas = semillaCuentasPorCobrar(HOY);
const pagos = semillaPagos(HOY);
const bancos = semillaCuentasBancarias(HOY);
const movimientos = semillaMovimientosBancarios(HOY);
const clabes = semillaClabes(HOY);
const depositos = semillaDepositos(HOY);
const ligas = semillaLigasDePago(HOY);

function contexto(cuentaBancariaId: string): ContextoEmparejamiento {
  const banco = bancos.find((candidato) => candidato.id === cuentaBancariaId);
  if (!banco) throw new Error(`No existe la cuenta bancaria ${cuentaBancariaId}.`);
  return {
    cuentaBancaria: banco,
    cuentasPorCobrar: cuentas,
    clabes,
    ligas,
    clientes: semillaClientes(HOY),
  };
}

describe("semillas de pagos y conciliación", () => {
  it("cada depósito aplicado apunta a un cobro sembrado de su cuenta, con su monto, conciliado y en pesos", () => {
    const aplicados = depositos.filter((deposito) => deposito.estado === "APLICADO");
    expect(aplicados.length).toBeGreaterThanOrEqual(25);
    for (const deposito of aplicados) {
      expect(deposito.aplicaciones).toHaveLength(1);
      const [aplicacion] = deposito.aplicaciones;
      const pago = pagos.find((candidato) => candidato.id === aplicacion.pagoId);
      expect(pago?.cuentaId).toBe(aplicacion.cuentaId);
      expect(pago?.monto).toBe(deposito.monto);
      expect(pago?.cuentaBancariaId).toBe(deposito.cuentaBancariaId);
      expect(cuentas.some((cuenta) => cuenta.id === aplicacion.cuentaId)).toBe(true);
      expect(
        movimientos.find((movimiento) => movimiento.pagoId === pago?.id)?.conciliado,
      ).toBe(true);
      expect(bancos.find((banco) => banco.id === deposito.cuentaBancariaId)?.moneda).toBe(
        "MXN",
      );
    }
    const metodos = new Set(aplicados.map((deposito) => deposito.metodoIdentificacion));
    expect(metodos).toContain("CLABE");
    expect(metodos).toContain("MANUAL");
    expect(metodos).toContain("LIGA");
  });

  it("todo depósito de tarjeta lleva su liga y ninguna CLABE, y es el de la liga pagada", () => {
    const deTarjeta = depositos.filter((deposito) => deposito.origen === "TARJETA_LIGA");
    expect(deTarjeta).toHaveLength(1);
    for (const deposito of deTarjeta) {
      expect(deposito.ligaId).toBeDefined();
      expect(deposito.clabe).toBeUndefined();
      expect(deposito.metodoIdentificacion).toBe("LIGA");
      const liga = ligas.find((candidata) => candidata.id === deposito.ligaId);
      expect(liga?.depositoId).toBe(deposito.id);
      expect(liga?.monto).toBe(deposito.monto);
      expect(liga?.cuentaId).toBe(deposito.aplicaciones[0].cuentaId);
    }
  });

  it("el emparejador aplica por completo cada recibido y deja sin identificar cada sin identificar", () => {
    const recibidos = depositos.filter((deposito) => deposito.estado === "RECIBIDO");
    expect(recibidos.length).toBeGreaterThanOrEqual(5);
    for (const deposito of recibidos) {
      const resultado = emparejarDeposito(deposito, contexto(deposito.cuentaBancariaId));
      expect(resultado.identificado && resultado.excedente).toBe(0);
      expect(deposito.fechaOperacion >= inicioDeMes(HOY)).toBe(true);
    }
    const sinIdentificar = depositos.filter(
      (deposito) => deposito.estado === "SIN_IDENTIFICAR",
    );
    expect(sinIdentificar.length).toBeGreaterThanOrEqual(3);
    for (const deposito of sinIdentificar) {
      expect(
        emparejarDeposito(deposito, contexto(deposito.cuentaBancariaId)).identificado,
      ).toBe(false);
      expect(deposito.motivoSinIdentificar).toBeTruthy();
    }
    const porRevisar = depositos.filter(
      (deposito) => deposito.estado === "IDENTIFICADO" && deposito.excedente > 0,
    );
    expect(porRevisar.length).toBeGreaterThanOrEqual(1);
    expect(porRevisar.length).toBeLessThanOrEqual(2);
  });

  it("las CLABE son válidas, únicas y una por cliente y banco", () => {
    expect(clabes.length).toBeGreaterThan(0);
    expect(clabes.length).toBeLessThanOrEqual(40);
    expect(clabes.every((clabe) => esClabeValida(clabe.clabe))).toBe(true);
    expect(new Set(clabes.map((clabe) => clabe.clabe)).size).toBe(clabes.length);
    expect(
      new Set(clabes.map((clabe) => `${clabe.clienteId}|${clabe.cuentaBancariaId}`)).size,
    ).toBe(clabes.length);
    for (const deposito of depositos) {
      if (deposito.estado !== "SIN_IDENTIFICAR" && deposito.clabe !== undefined) {
        expect(clabes.some((clabe) => clabe.clabe === deposito.clabe)).toBe(true);
      }
    }
  });

  it("siembra una liga pagada, una vencida, una cancelada y dos activas sobre cuentas reales", () => {
    const saldoDe = (cuentaId: string) =>
      cuentas.find((cuenta) => cuenta.id === cuentaId)?.saldo ?? 0;
    const estados = ligas.map((liga) => estadoDeLiga(liga, HOY, saldoDe(liga.cuentaId)));
    expect([...estados].sort()).toEqual(
      ["ACTIVA", "ACTIVA", "CANCELADA", "PAGADA", "VENCIDA"].sort(),
    );
    for (const liga of ligas) {
      expect(cuentas.some((cuenta) => cuenta.id === liga.cuentaId)).toBe(true);
    }
  });

  it("no siembra pagos y cada colección cabe en 300 filas", () => {
    expect(semillaPagos(HOY)).toHaveLength(pagos.length);
    for (const coleccion of [clabes, depositos, ligas]) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
    }
    expect(new Set(depositos.map((deposito) => deposito.id)).size).toBe(depositos.length);
  });

  it("con fechas de hoy distintas se arma sin errores", () => {
    for (const fecha of ["2026-12-01", "2026-12-31", "2027-01-03", "2027-03-15"]) {
      expect(semillaDepositos(fecha).length).toBeGreaterThan(30);
      expect(semillaLigasDePago(fecha)).toHaveLength(5);
    }
    expect(semillaDepositos(HOY)).toEqual(depositos);
  });
});
