import { repoProyectos } from "@/modulos/proyectos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import type { Coordenadas } from "@/nucleo/geo";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { normalizarZona, proyectoEnMapa, zonasDeSucursal } from "../dominio/operativo";
import type { UbicacionOperativa } from "../dominio/tipos";
import { repoUbicaciones } from "./repositorios";

/** Motivo con el que se deshabilitan Ubicar, Mover y Quitar con la sucursal en «Todas». */
export const MOTIVO_SIN_SUCURSAL = "Elige una sucursal";

/** Ubicar, mover y quitar se rechazan con «Todas»: devuelve la sucursal activa. */
function exigirSucursal(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(`${MOTIVO_SIN_SUCURSAL} para ubicar, mover o quitar.`);
  }
  return sucursalActivaId;
}

function validarCoordenadas({ lat, lng }: Coordenadas): void {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    throw new ErrorDeNegocio("El punto elegido no es una coordenada válida.");
  }
}

export interface EntradaUbicarObra {
  proyectoId: string;
  zona: string;
  coordenadas: Coordenadas;
}

/** Ubica en el mapa un proyecto de la sucursal activa que todavía no tiene ubicación. */
export async function ubicarObra(
  entrada: EntradaUbicarObra,
): Promise<UbicacionOperativa> {
  const sucursalId = exigirSucursal();
  validarCoordenadas(entrada.coordenadas);
  const proyecto = (await repoProyectos.listarTodas()).find(
    (p) => p.id === entrada.proyectoId,
  );
  if (!proyecto) {
    throw new ErrorDeNegocio(
      "No se encontró el proyecto. Puede que alguien lo haya eliminado.",
    );
  }
  if (proyecto.sucursalId !== sucursalId) {
    throw new ErrorDeNegocio(
      `«${proyecto.nombre}» es de otra sucursal: elige esa sucursal para ubicarlo.`,
    );
  }
  if (!proyectoEnMapa(proyecto)) {
    throw new ErrorDeNegocio(
      `«${proyecto.nombre}» está cancelado y no se ubica en el mapa.`,
    );
  }
  const ubicaciones = await repoUbicaciones.listarTodas();
  if (ubicaciones.some((u) => u.proyectoId === proyecto.id)) {
    throw new ErrorDeNegocio(
      `«${proyecto.nombre}» ya está en el mapa: muévelo en lugar de ubicarlo otra vez.`,
    );
  }
  const zona = normalizarZona(entrada.zona, zonasDeSucursal(ubicaciones, sucursalId));
  if (!zona) {
    throw new ErrorDeNegocio("Escribe la zona de la obra.");
  }
  return repoUbicaciones.crear({
    sucursalId,
    tipo: "OBRA",
    nombre: proyecto.nombre,
    zona,
    coordenadas: entrada.coordenadas,
    proyectoId: proyecto.id,
  });
}

/** Mueve una ubicación de la sucursal activa (obra, base u oficina) al punto dado. */
export async function moverUbicacion(
  id: string,
  coordenadas: Coordenadas,
): Promise<UbicacionOperativa> {
  exigirSucursal();
  validarCoordenadas(coordenadas);
  return repoUbicaciones.actualizar(id, { coordenadas });
}

/** Quita una obra del mapa; las bases y oficinas sembradas solo se mueven. */
export async function quitarUbicacion(id: string): Promise<void> {
  exigirSucursal();
  const ubicacion = await repoUbicaciones.obtener(id);
  if (ubicacion && ubicacion.tipo !== "OBRA") {
    throw new ErrorDeNegocio(
      "Las bases y oficinas no se quitan del mapa: solo se mueven.",
    );
  }
  await repoUbicaciones.eliminar(id);
}
