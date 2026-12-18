import { mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { estadoDeLote } from "../dominio/exportacion";
import type {
  ConfiguracionDeIntegracion,
  LoteDeSincronizacion,
  RechazoDeSincronizacion,
} from "../dominio/tipos";

/*
 * Semilla de la sincronización con ERP externo (decisión 10 del 20c): la
 * configuración por omisión y seis lotes de los últimos días, uno con
 * rechazos, para que la bitácora no nazca vacía. Todos son de antes de hoy:
 * un lote automático con fecha de hoy haría creer a la tarea que ya corrió.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;
const ADMINISTRADOR = "usr-002";

/** Los momentos de semilla llevan el desfase fijo de la demo (lección 12). */
function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

export function semillaConfiguracionDeIntegracion(
  hoy: FechaISO,
): ConfiguracionDeIntegracion[] {
  return [
    {
      id: "cin-0001",
      destino: "SAP_BUSINESS_ONE",
      entidadesActivas: ["POLIZAS"],
      automatica: false,
      creadoEn: momento(hoy, "08:00:00"),
      actualizadoEn: momento(hoy, "08:00:00"),
    },
  ];
}

const RECHAZOS_DE_PROVEEDORES: readonly RechazoDeSincronizacion[] = [
  { referencia: "Transportes del Valle", motivo: "El RFC no es válido." },
  { referencia: "Ferretería La Esquina", motivo: "El RFC no es válido." },
];

type DefinicionDeLote = Pick<
  LoteDeSincronizacion,
  "destino" | "entidad" | "enviados" | "sucursalId"
> & {
  /** Días antes de hoy. */
  hace: number;
  /** Meses antes de hoy del periodo de las pólizas. */
  mesesDelPeriodo?: number;
  hora: string;
  rechazos?: readonly RechazoDeSincronizacion[];
  automatico: boolean;
};

const LOTES: readonly DefinicionDeLote[] = [
  {
    hace: 6,
    hora: "10:15:00",
    destino: "SAP_BUSINESS_ONE",
    entidad: "POLIZAS",
    mesesDelPeriodo: 2,
    sucursalId: GUADALAJARA,
    enviados: 18,
    automatico: false,
  },
  {
    hace: 5,
    hora: "06:00:00",
    destino: "SAP_BUSINESS_ONE",
    entidad: "CLIENTES",
    enviados: 42,
    automatico: true,
  },
  {
    hace: 4,
    hora: "12:40:00",
    destino: "SAP_BUSINESS_ONE",
    entidad: "PROVEEDORES",
    enviados: 19,
    rechazos: RECHAZOS_DE_PROVEEDORES,
    automatico: false,
  },
  {
    hace: 3,
    hora: "09:05:00",
    destino: "ODOO",
    entidad: "POLIZAS",
    mesesDelPeriodo: 1,
    sucursalId: MATRIZ,
    enviados: 24,
    automatico: false,
  },
  {
    hace: 2,
    hora: "06:00:00",
    destino: "SAP_BUSINESS_ONE",
    entidad: "CLIENTES",
    enviados: 42,
    automatico: true,
  },
  {
    hace: 1,
    hora: "06:00:00",
    destino: "SAP_BUSINESS_ONE",
    entidad: "PROVEEDORES",
    enviados: 21,
    automatico: true,
  },
];

export function semillaLotesDeSincronizacion(hoy: FechaISO): LoteDeSincronizacion[] {
  return LOTES.map((definicion, indice) => {
    const fecha = sumarDias(hoy, -definicion.hace);
    const rechazos = definicion.rechazos ?? [];
    const cuando = momento(fecha, definicion.hora);
    return {
      id: `lsi-${String(indice + 1).padStart(4, "0")}`,
      destino: definicion.destino,
      entidad: definicion.entidad,
      periodo:
        definicion.mesesDelPeriodo === undefined
          ? undefined
          : mesDe(sumarMeses(hoy, -definicion.mesesDelPeriodo)),
      sucursalId: definicion.sucursalId,
      fecha,
      enviados: definicion.enviados,
      rechazados: rechazos.length,
      motivosDeRechazo: [...rechazos],
      estado: estadoDeLote(definicion.enviados, rechazos.length),
      automatico: definicion.automatico,
      usuarioId: definicion.automatico ? USUARIO_SISTEMA : ADMINISTRADOR,
      creadoEn: cuando,
      actualizadoEn: cuando,
    };
  });
}
