import { configurarAlmacen, crearAlmacenMemoria } from "./almacen";
import { configurarContextoDatos, type ContextoDatos } from "./contexto";

/** Contexto fijo de las pruebas: un usuario, la matriz y un día conocido. */
const CONTEXTO_DE_PRUEBA: ContextoDatos = {
  usuarioId: "usr-001",
  sucursalActivaId: "suc-001",
  hoy: "2026-12-07",
  ahora: "2026-12-07T10:00:00-06:00",
};

/** Solo para pruebas: almacén en memoria nuevo y contexto fijo (con lo que se sobrescriba). */
export function prepararDatosDePrueba(opciones?: Partial<ContextoDatos>): void {
  configurarAlmacen(crearAlmacenMemoria());
  const contexto: ContextoDatos = { ...CONTEXTO_DE_PRUEBA, ...opciones };
  configurarContextoDatos(() => contexto);
}
