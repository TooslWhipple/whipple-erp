import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { repoFacturasSat, terceroDeFactura, type FacturaSat } from "@/modulos/finanzas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

import {
  anomaliasDeCfdi,
  resumenFiscalDelMes,
  type AnomaliaDeCfdi,
  type ResumenFiscal,
} from "../dominio/fiscal";

/** Lo que sale del Buzón SAT: los CFDI, lo que tienen raro y el resumen del mes. */
export interface RevisionDelBuzon {
  cfdi: readonly FacturaSat[];
  anomalias: readonly AnomaliaDeCfdi[];
  resumen: ResumenFiscal;
}

/** Lo que sabe la gestión fiscal; sin `buzon`, la solución Buzón SAT está apagada. */
export interface ContextoFiscal {
  hoy: FechaISO;
  buzon?: RevisionDelBuzon;
  faltantes: readonly IdSolucion[];
}

/**
 * Reúne una vez lo que revisa la gestión fiscal. El buzón es de la empresa, no
 * de una sucursal; la empresa es la activa, o la primera, como al sincronizar
 * el buzón. Solo lee: no escribe nada.
 */
export async function cargarContextoFiscal(): Promise<ContextoFiscal> {
  const { hoy } = contextoDatos();
  if (!(await solucionPrendida("buzon-sat"))) return { hoy, faltantes: ["buzon-sat"] };
  const [cfdi, proveedores, clientes, empresas] = await Promise.all([
    repoFacturasSat.listarTodas(),
    repoProveedores.listarTodas(),
    repoClientes.listarTodas(),
    repoEmpresas.listarTodas(),
  ]);
  const empresa = empresas.find((e) => e.activa) ?? empresas[0];
  return {
    hoy,
    buzon: {
      cfdi,
      anomalias: anomaliasDeCfdi(
        cfdi,
        empresa?.rfc,
        (factura) => terceroDeFactura(factura, proveedores, clientes) !== undefined,
        hoy,
      ),
      resumen: resumenFiscalDelMes(cfdi, hoy),
    },
    faltantes: [],
  };
}
