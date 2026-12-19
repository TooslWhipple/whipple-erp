import type { IdPaquete } from "@/nucleo/modulos/paquetes";

import { FLUJOS_APP_DE_CAMPO } from "./flujos-app-de-campo";
import { FLUJOS_COMERCIAL } from "./flujos-comercial";
import { FLUJOS_COMERCIO_EXTERIOR } from "./flujos-comercio-exterior";
import { FLUJOS_COPILOTOS } from "./flujos-copilotos";
import { FLUJOS_DIRECCION } from "./flujos-direccion";
import { FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE } from "./flujos-espacios-y-portal-del-cliente";
import { FLUJOS_FISCAL_E_INTELIGENCIA } from "./flujos-fiscal-e-inteligencia";
import { FLUJOS_GANADERIA } from "./flujos-ganaderia";
import { FLUJOS_GANADERIA_COMPRA_Y_CIERRE } from "./flujos-ganaderia-compra-y-cierre";
import { FLUJOS_INTEGRACIONES } from "./flujos-integraciones";
import { FLUJOS_INVERSIONISTAS } from "./flujos-inversionistas";
import { FLUJOS_SALUD } from "./flujos-salud";
import { FLUJOS_LICITACIONES } from "./flujos-licitaciones";
import { FLUJOS_LOGISTICA } from "./flujos-logistica";
import { FLUJOS_OLEADA_1 } from "./flujos-oleada-1";
import { FLUJOS_OLEADA_2 } from "./flujos-oleada-2";
import { FLUJOS_OPERACION_DE_PLAZAS } from "./flujos-operacion-de-plazas";
import { FLUJOS_PERSONAL } from "./flujos-personal";
import { FLUJOS_PUNTO_DE_VENTA } from "./flujos-punto-de-venta";
import { FLUJOS_RECOLECCION } from "./flujos-recoleccion";
import { FLUJOS_SERVICIOS } from "./flujos-servicios";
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
      "Su obra, sus compras y su contabilidad son un solo sistema, y ahora también sus servicios, sus licitaciones y sus rutas: lo que se vende se mide contra lo que cuesta.",
    diferenciador:
      "Frente a un sistema grande, caro y difícil de instalar, esto ya viene armado: suma logística con mapa, comercio exterior y un tablero operativo, y solo falta montarlo.",
    flujos: [
      FLUJOS_OLEADA_2.obra,
      FLUJOS_LICITACIONES.licitaciones,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OPERACION_DE_PLAZAS["cobranza-de-rentas"],
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_LOGISTICA.logistica,
      FLUJOS_APP_DE_CAMPO["app-de-campo"],
      FLUJOS_RECOLECCION.recoleccion,
      FLUJOS_COMERCIO_EXTERIOR["comercio-exterior"],
      FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["oficinas-y-salas"],
      FLUJOS_SERVICIOS.servicios,
      FLUJOS_SERVICIOS.eficiencia,
      FLUJOS_DIRECCION.direccion,
      FLUJOS_COPILOTOS.copilotos,
      FLUJOS_FISCAL_E_INTELIGENCIA["gestion-fiscal"],
      FLUJOS_FISCAL_E_INTELIGENCIA.inteligencia,
      FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"],
    ],
  },
  {
    paquete: "distribuidora",
    frase:
      "Cada venta queda ligada a su entrega, a su cobro y a su cliente, desde el mostrador hasta la ruta: cotiza, cobra en caja, reparte y mide el día.",
    diferenciador:
      "Frente a sistemas separados para vender, repartir y cobrar, aquí el punto de venta, la ruta y la cuenta por cobrar comparten los mismos datos.",
    flujos: [
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_COMERCIAL.comercial,
      FLUJOS_PUNTO_DE_VENTA["punto-de-venta"],
      FLUJOS_OLEADA_2.abasto,
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_LOGISTICA.logistica,
      FLUJOS_APP_DE_CAMPO["app-de-campo"],
      FLUJOS_RECOLECCION.recoleccion,
      FLUJOS_COMERCIO_EXTERIOR["comercio-exterior"],
      FLUJOS_SERVICIOS.eficiencia,
      FLUJOS_DIRECCION.direccion,
      FLUJOS_COPILOTOS.copilotos,
      FLUJOS_FISCAL_E_INTELIGENCIA["gestion-fiscal"],
      FLUJOS_FISCAL_E_INTELIGENCIA.inteligencia,
      FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"],
    ],
  },
  {
    paquete: "plazas",
    frase:
      "Cada local se ve en su plano, con su renta cobrada y su cliente atendido; la arrendataria paga y reporta desde su propio portal y el proveedor se atiende solo.",
    diferenciador:
      "Frente a hojas de cálculo y sistemas aparte por plaza, el plano, la renta, el servicio a clientes y el tablero de la plaza viven juntos.",
    flujos: [
      FLUJOS_OLEADA_1.plazas,
      FLUJOS_OPERACION_DE_PLAZAS["cobranza-de-rentas"],
      FLUJOS_OPERACION_DE_PLAZAS["servicio-a-clientes"],
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2.proveedor,
      FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["oficinas-y-salas"],
      FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["app-del-cliente"],
      FLUJOS_INVERSIONISTAS["portal-de-inversionistas"],
      FLUJOS_SALUD["app-de-salud"],
      FLUJOS_SERVICIOS.eficiencia,
      FLUJOS_DIRECCION.direccion,
      FLUJOS_FISCAL_E_INTELIGENCIA["gestion-fiscal"],
      FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"],
    ],
  },
  {
    paquete: "servicios-industriales",
    frase:
      "Cada equipo tiene su historia, cada servicio su expediente y su riesgo, y cada técnico su capacitación al día: quien gasta de más pide autorización antes de gastar.",
    diferenciador:
      "Frente a llevar servicios, rutas y personal en papel o en hojas de cálculo, aquí el servicio activo, su costo, su ruta y la capacitación comparten los mismos datos.",
    flujos: [
      FLUJOS_OLEADA_1["proyectos-campo"],
      FLUJOS_LICITACIONES.licitaciones,
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_LOGISTICA.logistica,
      FLUJOS_APP_DE_CAMPO["app-de-campo"],
      FLUJOS_RECOLECCION.recoleccion,
      FLUJOS_COMERCIO_EXTERIOR["comercio-exterior"],
      FLUJOS_SERVICIOS.servicios,
      FLUJOS_PERSONAL.personal,
      FLUJOS_COPILOTOS.copilotos,
      FLUJOS_FISCAL_E_INTELIGENCIA.inteligencia,
      FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"],
    ],
  },
  {
    paquete: "completo",
    frase:
      "Todo en un solo sistema, y solo se prende lo que cada cliente necesita: de la obra y la plaza al mostrador, la ruta y el tablero.",
    diferenciador:
      "Frente a comprar un sistema entero, aquí se prende lo que hace falta y lo demás se suma después.",
    flujos: [
      FLUJOS_OLEADA_2.obra,
      FLUJOS_OLEADA_2["factura-poliza"],
      FLUJOS_OLEADA_2.cobranza,
      FLUJOS_OLEADA_2.abasto,
      FLUJOS_OLEADA_1.mantenimiento,
      FLUJOS_OLEADA_2.clientes,
      FLUJOS_COMERCIAL.comercial,
      FLUJOS_PUNTO_DE_VENTA["punto-de-venta"],
      FLUJOS_LICITACIONES.licitaciones,
      FLUJOS_OLEADA_1.plazas,
      FLUJOS_OPERACION_DE_PLAZAS["cobranza-de-rentas"],
      FLUJOS_OPERACION_DE_PLAZAS["servicio-a-clientes"],
      FLUJOS_OLEADA_2.proveedor,
      FLUJOS_LOGISTICA.logistica,
      FLUJOS_APP_DE_CAMPO["app-de-campo"],
      FLUJOS_RECOLECCION.recoleccion,
      FLUJOS_COMERCIO_EXTERIOR["comercio-exterior"],
      FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["oficinas-y-salas"],
      FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["app-del-cliente"],
      FLUJOS_INVERSIONISTAS["portal-de-inversionistas"],
      FLUJOS_SALUD["app-de-salud"],
      FLUJOS_SERVICIOS.servicios,
      FLUJOS_SERVICIOS.eficiencia,
      FLUJOS_PERSONAL.personal,
      FLUJOS_DIRECCION.direccion,
      FLUJOS_COPILOTOS.copilotos,
      FLUJOS_FISCAL_E_INTELIGENCIA["gestion-fiscal"],
      FLUJOS_FISCAL_E_INTELIGENCIA.inteligencia,
      FLUJOS_GANADERIA["ganaderia-engorda"],
      FLUJOS_GANADERIA_COMPRA_Y_CIERRE["ganaderia-compra-y-cierre"],
      FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"],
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
