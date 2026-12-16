import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import type { ClabeDeCliente, DepositoBancario } from "../dominio/conciliacion";
import type { LigaDePago } from "../dominio/liga";
import { semillaClabes, semillaDepositos, semillaLigasDePago } from "./semillas-pagos";

/* Pagos STP y liga de pago (sub-plan 07): todo es por sucursal (decisión 21). */

export const repoClabes: Repositorio<ClabeDeCliente> = crearRepositorio<ClabeDeCliente>({
  coleccion: "finanzas.clabes",
  etiqueta: "CLABE de clientes",
  prefijoId: "clb",
  porSucursal: true,
  semilla: semillaClabes,
  describir: (clabe) => `CLABE ${clabe.clabe}`,
});

export const repoDepositos: Repositorio<DepositoBancario> =
  crearRepositorio<DepositoBancario>({
    coleccion: "finanzas.depositos",
    etiqueta: "Depósitos bancarios",
    prefijoId: "dep",
    porSucursal: true,
    semilla: semillaDepositos,
    describir: (deposito) =>
      `Depósito ${deposito.claveRastreo} de ${formatMoneda(deposito.monto)}`,
  });

export const repoLigasDePago: Repositorio<LigaDePago> = crearRepositorio<LigaDePago>({
  coleccion: "finanzas.ligasDePago",
  etiqueta: "Ligas de pago",
  prefijoId: "lig",
  porSucursal: true,
  semilla: semillaLigasDePago,
  describir: (liga) => `Liga de pago de ${formatMoneda(liga.monto)}`,
});
