import type { IdModulo } from "../modulos/tipos";
import type { EntidadDeSucursal, MomentoISO } from "../tipos";

export type CanalMensaje = "WHATSAPP" | "CORREO";

/** Mensaje «enviado»: es una simulación, nada sale de la aplicación. */
export interface MensajeEnviado extends EntidadDeSucursal {
  canal: CanalMensaje;
  destinatario: { nombre: string; contacto?: string };
  asunto?: string;
  cuerpo: string;
  /** El registro que originó el aviso. */
  origen: { modulo: IdModulo; id: string; etiqueta: string };
  automatico: boolean;
  estado: "ENVIADO" | "FALLIDO";
  motivoFalla?: string;
  enviadoEn: MomentoISO;
}
