import type { IdResiduo } from "../dominio/tipos";

/*
 * Datos planos de la demostración de recolección. Las semillas, las pruebas y
 * la pantalla importan de aquí; no importa semillas, repositorios ni servicios.
 */

/** Un cliente generador de la demostración: su sucursal y lo que suele generar. */
export interface ClienteGeneradorDemo {
  clienteId: string;
  sucursalId: string;
  residuos: readonly IdResiduo[];
}

/** Grupo Industrial Valle Oriente: el que la pantalla abre por omisión. */
export const CLIENTE_GENERADOR_DEMO_ID = "cli-0002";

/** Su servicio pendiente de hoy, sin ruta: lo asigna la tarea diaria. */
export const SERVICIO_PENDIENTE_DEMO_ID = "rco-0001";

/** Los seis clientes generadores sembrados, tres por sucursal; el primero es el demo. */
export const CLIENTES_GENERADORES_DEMO: readonly ClienteGeneradorDemo[] = [
  {
    clienteId: CLIENTE_GENERADOR_DEMO_ID,
    sucursalId: "suc-001",
    residuos: ["carton", "basura", "plastico", "aceite-usado"],
  },
  {
    clienteId: "cli-0005",
    sucursalId: "suc-001",
    residuos: ["madera", "carton", "solventes", "estopas"],
  },
  {
    clienteId: "cli-0012",
    sucursalId: "suc-001",
    residuos: ["plastico", "carton", "solventes"],
  },
  {
    clienteId: "cli-0014",
    sucursalId: "suc-002",
    residuos: ["basura", "aceite-usado", "estopas"],
  },
  {
    clienteId: "cli-0017",
    sucursalId: "suc-002",
    residuos: ["carton", "basura", "plastico"],
  },
  {
    clienteId: "cli-0020",
    sucursalId: "suc-002",
    residuos: ["madera", "carton", "aceite-usado"],
  },
];
