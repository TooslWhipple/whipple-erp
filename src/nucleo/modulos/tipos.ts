import type { LucideIcon } from "lucide-react";

export type IdModulo =
  | "tablero"
  | "proyectos"
  | "obra"
  | "finanzas"
  | "ventas"
  | "compras"
  | "inventario"
  | "contabilidad"
  | "catalogos"
  | "administracion";

/** Recurso con permisos: el código de cada acción es `<modulo>.<recurso>.<accion>`. */
export interface RecursoModulo {
  id: string;
  etiqueta: string;
  acciones: readonly string[];
}

/** Pantalla del menú: su ruta exige `permiso` (el `ver` de su recurso). */
export interface ItemNavegacion {
  ruta: string;
  etiqueta: string;
  icono: LucideIcon;
  permiso: string;
}

export interface ManifiestoModulo {
  id: IdModulo;
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  esencial: boolean;
  requiere: readonly IdModulo[];
  navegacion: readonly ItemNavegacion[];
  recursos: readonly RecursoModulo[];
}
