import {
  ErrorDeNegocio,
  type DatosNuevos,
  type Entidad,
  type EntidadDeSucursal,
  type FechaISO,
} from "../tipos";
import { almacenActivo, fechaDeSiembra, modoDatos } from "./almacen";
import { contextoDatos } from "./contexto";
import { escribirEvento, siguienteId, type AccionBitacora } from "./eventos";

export interface Repositorio<T extends Entidad> {
  readonly coleccion: string;
  listar(): Promise<T[]>;
  /** Sin filtro de sucursal: para consecutivos, folios y validaciones de unicidad. */
  listarTodas(): Promise<T[]>;
  obtener(id: string): Promise<T | undefined>;
  crear(datos: DatosNuevos<T>): Promise<T>;
  actualizar(id: string, cambios: Partial<DatosNuevos<T>>): Promise<T>;
  eliminar(id: string): Promise<void>;
}

export interface OpcionesRepositorio<T extends Entidad> {
  /** Único, "modulo.nombre": "finanzas.cuentasPorCobrar". */
  coleccion: string;
  /** Nombre legible en plural, para la bitácora: "Cuentas por cobrar". */
  etiqueta: string;
  /** "cxc" -> ids nuevos "cxc-0001". */
  prefijoId: string;
  /** Pura y determinista; puede traer ids propios; recibe la fecha de siembra. */
  semilla: (hoy: FechaISO) => T[];
  /** Solo en entidades de sucursal: `listar` filtra por la sucursal activa y `crear` la estampa. */
  porSucursal?: T extends EntidadDeSucursal ? boolean : never;
  /** Se siembra también en modo "vacio". */
  esencial?: boolean;
  /** Texto para la bitácora. */
  describir?: (fila: T) => string;
  /** Conserva solo las `maximoFilas` más recientes: `crear` recorta sin escribir evento por fila borrada. */
  maximoFilas?: number;
  /** Interno: lo usa solo la propia bitácora. */
  sinBitacora?: true;
}

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";
const MENSAJE_NO_ENCONTRADO =
  "No se encontró el registro. Puede que alguien lo haya eliminado.";

function sucursalDe(fila: Entidad): string | undefined {
  return "sucursalId" in fila && typeof fila.sucursalId === "string"
    ? fila.sucursalId
    : undefined;
}

export function crearRepositorio<T extends Entidad>(
  opciones: OpcionesRepositorio<T>,
): Repositorio<T> {
  const { coleccion, etiqueta, prefijoId } = opciones;
  const porSucursal = opciones.porSucursal === true;

  /** Todas las filas; siembra la colección la primera vez que se lee. */
  function filas(): readonly T[] {
    const almacen = almacenActivo();
    const guardadas = almacen.leer<T>(coleccion);
    if (guardadas) {
      return guardadas;
    }
    const sembradas =
      modoDatos() === "demo" || opciones.esencial
        ? opciones.semilla(fechaDeSiembra(contextoDatos().hoy))
        : [];
    almacen.escribir(coleccion, sembradas);
    return sembradas;
  }

  function visible(fila: T, sucursalActiva: string | null): boolean {
    return !porSucursal || sucursalActiva === null || sucursalDe(fila) === sucursalActiva;
  }

  function registrar(accion: AccionBitacora, fila: T): void {
    if (opciones.sinBitacora) {
      return;
    }
    escribirEvento({
      accion,
      coleccion,
      etiqueta,
      entidadId: fila.id,
      descripcion: opciones.describir ? opciones.describir(fila) : fila.id,
    });
  }

  /** Para editar o eliminar: con "Todas" no se opera, y no se ve lo de otra sucursal. */
  function buscarParaEscribir(id: string): { fila: T; todas: readonly T[] } {
    const { sucursalActivaId } = contextoDatos();
    if (porSucursal && sucursalActivaId === null) {
      throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
    }
    const todas = filas();
    const fila = todas.find((f) => f.id === id);
    if (!fila || !visible(fila, sucursalActivaId)) {
      throw new ErrorDeNegocio(MENSAJE_NO_ENCONTRADO);
    }
    return { fila, todas };
  }

  return {
    coleccion,

    async listar() {
      const { sucursalActivaId } = contextoDatos();
      return filas().filter((fila) => visible(fila, sucursalActivaId));
    },

    async listarTodas() {
      return [...filas()];
    },

    async obtener(id) {
      const { sucursalActivaId } = contextoDatos();
      const fila = filas().find((f) => f.id === id);
      return fila && visible(fila, sucursalActivaId) ? fila : undefined;
    },

    async crear(datos) {
      const contexto = contextoDatos();
      const todas = filas();
      const base = { ...(datos as object) } as Record<string, unknown>;
      if (porSucursal) {
        const sucursalId =
          (base.sucursalId as string | undefined) ?? contexto.sucursalActivaId;
        if (!sucursalId) {
          throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
        }
        base.sucursalId = sucursalId;
      }
      const fila = {
        ...base,
        id: siguienteId(prefijoId, todas),
        creadoEn: contexto.ahora,
        actualizadoEn: contexto.ahora,
      } as unknown as T;
      const conservadas = [...todas, fila];
      almacenActivo().escribir(
        coleccion,
        opciones.maximoFilas === undefined
          ? conservadas
          : conservadas.slice(-opciones.maximoFilas),
      );
      registrar("CREAR", fila);
      return fila;
    },

    async actualizar(id, cambios) {
      const { fila, todas } = buscarParaEscribir(id);
      const actualizada = {
        ...fila,
        ...(cambios as object),
        id: fila.id,
        creadoEn: fila.creadoEn,
        actualizadoEn: contextoDatos().ahora,
      } as T;
      almacenActivo().escribir(
        coleccion,
        todas.map((f) => (f.id === id ? actualizada : f)),
      );
      registrar("EDITAR", actualizada);
      return actualizada;
    },

    async eliminar(id) {
      const { fila, todas } = buscarParaEscribir(id);
      almacenActivo().escribir(
        coleccion,
        todas.filter((f) => f.id !== id),
      );
      registrar("ELIMINAR", fila);
    },
  };
}
