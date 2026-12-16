import type { IdPaquete } from "@/nucleo/modulos/paquetes";

import { FLUJOS_OLEADA_1 } from "./flujos-oleada-1";
import { FLUJOS_OLEADA_2 } from "./flujos-oleada-2";
import type { RecorridoDePaquete } from "./tipos";

/*
 * El Recorrido de demo de cada paquete, en el orden de `PAQUETES`: la frase
 * que abre el giro, lo que gana ese tipo de empresa y sus flujos en orden.
 * `datos.test.ts` vigila que cada paso apunte a una pantalla real.
 */
export const RECORRIDOS: readonly RecorridoDePaquete[] = [
  {
    paquete: "constructora",
    frase:
      "Su obra, sus compras y su contabilidad son un solo sistema: lo que el residente pide en la obra llega hasta la póliza.",
    diferenciador:
      "Frente a un sistema grande, caro y difícil de instalar, esto ya viene armado: solo falta montarlo.",
    flujos: [
      FLUJOS_OLEADA_2.obra,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
    ],
  },
  {
    paquete: "distribuidora",
    frase:
      "Cada venta queda ligada a su entrega, a su cobro y a su cliente: sabe qué le deben, qué le falta en bodega y a quién llamar hoy.",
    diferenciador:
      "Frente a sistemas separados para vender, comprar y cobrar, aquí todo comparte los mismos datos.",
    flujos: [
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_OLEADA_2.abasto,
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2["factura-poliza"],
    ],
  },
  {
    paquete: "plazas",
    frase:
      "Cada local se ve en su plano, con su precio mínimo vigilado y su renta cobrada; el proveedor se atiende solo desde su portal.",
    diferenciador:
      "Frente a hojas de cálculo y sistemas aparte por plaza, el plano, el precio, el contrato y la cobranza viven juntos.",
    flujos: [
      FLUJOS_OLEADA_1.plazas,
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2.proveedor,
    ],
  },
  {
    paquete: "servicios-industriales",
    frase:
      "Cada equipo tiene su historia y cada servicio su costo: quien gasta de más pide autorización antes de gastar.",
    diferenciador:
      "Frente a llevar equipos y servicios en papel o en hojas de cálculo, cada equipo tiene historia, costo y responsable.",
    flujos: [
      FLUJOS_OLEADA_1["proyectos-campo"],
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
    ],
  },
  {
    paquete: "completo",
    frase: "Todo en un solo sistema, y solo se prende lo que cada cliente necesita.",
    diferenciador:
      "Frente a comprar un sistema entero, aquí se prende lo que hace falta y lo demás se suma después.",
    flujos: [
      FLUJOS_OLEADA_2.obra,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2.abasto,
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_OLEADA_1.plazas,
      FLUJOS_OLEADA_2.proveedor,
    ],
  },
];

/** El recorrido de un paquete; `datos.test.ts` garantiza que todo paquete tiene el suyo. */
export function recorridoDe(paquete: IdPaquete): RecorridoDePaquete {
  const recorrido = RECORRIDOS.find((r) => r.paquete === paquete);
  if (!recorrido) {
    throw new Error(`El paquete ${paquete} no tiene recorrido de demo.`);
  }
  return recorrido;
}
