import { puede } from "./permisos";
import type { Rol, Usuario } from "./tipos";

/*
 * De quién son los datos que muestra un portal externo. Un usuario externo ve
 * siempre lo suyo (su liga); quien supervisa los portales los abre como el
 * titular que elija. Nadie más ve datos: sin liga y sin permiso no hay titular.
 */

/** Los portales para gente de fuera de la empresa. */
export type PortalExterno =
  "proveedor" | "contratista" | "cliente" | "inversionista" | "paciente";

/** Permiso para abrir los portales externos como cualquiera de sus titulares. */
export const PERMISO_VISTA_DE_PORTALES = "administracion.vista-de-portales.ver";

interface DefinicionDePortal {
  /** El campo del usuario que lo liga a su titular. */
  liga: "proveedorId" | "clienteId" | "inversionistaId" | "pacienteId";
  /** El permiso de la pantalla de entrada: distingue al proveedor del contratista. */
  permiso: string;
}

export const PORTALES_EXTERNOS: Readonly<Record<PortalExterno, DefinicionDePortal>> = {
  proveedor: { liga: "proveedorId", permiso: "portales.proveedor-inicio.ver" },
  contratista: { liga: "proveedorId", permiso: "obra.portal-contratista.ver" },
  cliente: { liga: "clienteId", permiso: "portales.cliente-inicio.ver" },
  inversionista: {
    liga: "inversionistaId",
    permiso: "portales.inversionista-inicio.ver",
  },
  paciente: { liga: "pacienteId", permiso: "portales.salud-inicio.ver" },
};

export interface TitularDePortal {
  titularId: string | undefined;
  /** La sesión ve el portal como otra persona y puede cambiar de titular. */
  supervisa: boolean;
}

/** El titular de la primera cuenta activa que entra a ese portal. */
function titularPorOmision(
  portal: PortalExterno,
  usuarios: readonly Usuario[],
  roles: readonly Rol[],
): string | undefined {
  const { liga, permiso } = PORTALES_EXTERNOS[portal];
  const conAcceso = new Set(roles.filter((r) => puede(r, permiso)).map((r) => r.id));
  return usuarios.find(
    (u) => u.activo && u[liga] !== undefined && conAcceso.has(u.rolId),
  )?.[liga];
}

/**
 * El titular del portal para la sesión. La liga propia manda siempre, también
 * sobre el permiso de supervisar; lo elegido solo cuenta para quien supervisa.
 */
export function titularDePortal(
  portal: PortalExterno,
  sesion: { usuario: Usuario | undefined; rol: Rol | undefined },
  elegidoId: string | undefined,
  usuarios: readonly Usuario[],
  roles: readonly Rol[],
): TitularDePortal {
  const propio = sesion.usuario?.[PORTALES_EXTERNOS[portal].liga];
  if (propio !== undefined) {
    return { titularId: propio, supervisa: false };
  }
  if (!sesion.usuario || !puede(sesion.rol, PERMISO_VISTA_DE_PORTALES)) {
    return { titularId: undefined, supervisa: false };
  }
  return {
    titularId: elegidoId ?? titularPorOmision(portal, usuarios, roles),
    supervisa: true,
  };
}
