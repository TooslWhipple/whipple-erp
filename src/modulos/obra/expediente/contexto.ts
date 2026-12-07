import type { Cliente, Proveedor } from "@/modulos/catalogos";
import type { Proyecto } from "@/modulos/proyectos";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  ActividadCronograma,
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  Licitacion,
} from "../dominio/tipos";

/** Lo que reciben todas las pestañas del expediente de un proyecto. */
export interface ContextoExpediente {
  proyecto: Proyecto;
  cliente: Cliente | undefined;
  contratos: readonly ContratoObra[];
  cronograma: readonly ActividadCronograma[];
  /** Cortes de los contratos del proyecto. */
  cortes: readonly CorteSemanal[];
  /** Estimaciones de los contratos del proyecto. */
  estimaciones: readonly EstimacionObra[];
  licitaciones: readonly Licitacion[];
  /** Padrón de proveedores, para nombrar a los contratistas. */
  proveedores: readonly Proveedor[];
  /** Usuarios, para nombrar a quien capturó, validó o autorizó. */
  usuarios: readonly Usuario[];
  hoy: FechaISO;
  puedeVerFinanzas: boolean;
  /** Cambia a otra pestaña del expediente por su id. */
  abrirPestana: (pestanaId: string) => void;
  /** Contrato que se abre al entrar a su pestaña (el que nació al adjudicar). */
  contratoEnfocadoId: string | null;
  /** Cambia a la pestaña de contratos con ese contrato abierto. */
  abrirContrato: (contratoId: string) => void;
}
