import { semillaDeTexto } from "../prng";

import type { ArchivoAdjunto, CategoriaFoto } from "./tipos";

/** Tamaño máximo de un archivo subido: 4 MB. */
export const TAMANO_MAXIMO_ARCHIVO = 4 * 1024 * 1024;

export const TIPOS_PERMITIDOS: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
];

const CREADO_EN_CATALOGO = "2026-01-01T00:00:00-06:00";

interface FilaFoto {
  categoria: CategoriaFoto;
  carpeta: string;
  numero: string;
  nombre: string;
  tamano: number;
}

/** Las 36 fotos de `public/demo/fotos`; sus fuentes constan en `creditos.md`. */
const FILAS: readonly FilaFoto[] = [
  {
    categoria: "local-vacio",
    carpeta: "vacio",
    numero: "01",
    nombre: "Local comercial vacío en obra gris",
    tamano: 80998,
  },
  {
    categoria: "local-vacio",
    carpeta: "vacio",
    numero: "02",
    nombre: "Espacio comercial vacío con vitrina",
    tamano: 111880,
  },
  {
    categoria: "local-vacio",
    carpeta: "vacio",
    numero: "03",
    nombre: "Local desocupado listo para remodelar",
    tamano: 120600,
  },
  {
    categoria: "local-vacio",
    carpeta: "vacio",
    numero: "04",
    nombre: "Local vacío con piso y muros a la vista",
    tamano: 83000,
  },
  {
    categoria: "local-alimentos",
    carpeta: "alimentos",
    numero: "01",
    nombre: "Cafetería con mesas y barra",
    tamano: 99170,
  },
  {
    categoria: "local-alimentos",
    carpeta: "alimentos",
    numero: "02",
    nombre: "Salón de cafetería con ventanal",
    tamano: 83892,
  },
  {
    categoria: "local-alimentos",
    carpeta: "alimentos",
    numero: "03",
    nombre: "Cafetería con mobiliario de madera",
    tamano: 79190,
  },
  {
    categoria: "local-alimentos",
    carpeta: "alimentos",
    numero: "04",
    nombre: "Restaurante con mesas puestas",
    tamano: 137320,
  },
  {
    categoria: "local-moda",
    carpeta: "moda",
    numero: "01",
    nombre: "Joyería con vitrinas iluminadas",
    tamano: 96032,
  },
  {
    categoria: "local-moda",
    carpeta: "moda",
    numero: "02",
    nombre: "Tienda de perlas con mostradores",
    tamano: 133122,
  },
  {
    categoria: "local-moda",
    carpeta: "moda",
    numero: "03",
    nombre: "Escaparate interior de joyería",
    tamano: 115104,
  },
  {
    categoria: "local-moda",
    carpeta: "moda",
    numero: "04",
    nombre: "Zapatería con anaqueles de calzado",
    tamano: 106300,
  },
  {
    categoria: "local-salud",
    carpeta: "salud",
    numero: "01",
    nombre: "Farmacia con mostrador y anaqueles",
    tamano: 146534,
  },
  {
    categoria: "local-salud",
    carpeta: "salud",
    numero: "02",
    nombre: "Interior de farmacia",
    tamano: 146510,
  },
  {
    categoria: "local-salud",
    carpeta: "salud",
    numero: "03",
    nombre: "Botica con mobiliario clásico",
    tamano: 142016,
  },
  {
    categoria: "local-salud",
    carpeta: "salud",
    numero: "04",
    nombre: "Consultorio dental equipado",
    tamano: 72646,
  },
  {
    categoria: "local-bienestar",
    carpeta: "bienestar",
    numero: "01",
    nombre: "Gimnasio con equipo de pesas",
    tamano: 69124,
  },
  {
    categoria: "local-bienestar",
    carpeta: "bienestar",
    numero: "02",
    nombre: "Gimnasio amplio con máquinas",
    tamano: 83648,
  },
  {
    categoria: "local-bienestar",
    carpeta: "bienestar",
    numero: "03",
    nombre: "Barbería con sillones",
    tamano: 129504,
  },
  {
    categoria: "local-bienestar",
    carpeta: "bienestar",
    numero: "04",
    nombre: "Barbería con espejos y estaciones",
    tamano: 86852,
  },
  {
    categoria: "local-servicios",
    carpeta: "servicios",
    numero: "01",
    nombre: "Papelería con exhibidores",
    tamano: 132420,
  },
  {
    categoria: "local-servicios",
    carpeta: "servicios",
    numero: "02",
    nombre: "Lavandería con lavadoras en fila",
    tamano: 131634,
  },
  {
    categoria: "local-servicios",
    carpeta: "servicios",
    numero: "03",
    nombre: "Lavandería de autoservicio",
    tamano: 63992,
  },
  {
    categoria: "local-servicios",
    carpeta: "servicios",
    numero: "04",
    nombre: "Sucursal bancaria con módulos de atención",
    tamano: 116572,
  },
  {
    categoria: "mantenimiento-pintura",
    carpeta: "pintura",
    numero: "01",
    nombre: "Técnico aplicando pintura a un muro con rodillo",
    tamano: 140134,
  },
  {
    categoria: "mantenimiento-pintura",
    carpeta: "pintura",
    numero: "02",
    nombre: "Rodillo pintando un muro de ladrillo",
    tamano: 142628,
  },
  {
    categoria: "mantenimiento-impermeabilizacion",
    carpeta: "impermeabilizacion",
    numero: "01",
    nombre: "Azotea con membrana impermeabilizante en rollos",
    tamano: 73568,
  },
  {
    categoria: "mantenimiento-impermeabilizacion",
    carpeta: "impermeabilizacion",
    numero: "02",
    nombre: "Azotea con impermeabilizante líquido terminado",
    tamano: 48390,
  },
  {
    categoria: "mantenimiento-electrico",
    carpeta: "electrico",
    numero: "01",
    nombre: "Electricista conectando cableado con herramientas",
    tamano: 147040,
  },
  {
    categoria: "mantenimiento-electrico",
    carpeta: "electrico",
    numero: "02",
    nombre: "Electricista trabajando en un tablero eléctrico",
    tamano: 91344,
  },
  {
    categoria: "mantenimiento-plomeria",
    carpeta: "plomeria",
    numero: "01",
    nombre: "Plomero instalando tubería en un muro",
    tamano: 109274,
  },
  {
    categoria: "mantenimiento-plomeria",
    carpeta: "plomeria",
    numero: "02",
    nombre: "Plomeros armando tuberías en un taller",
    tamano: 135148,
  },
  {
    categoria: "mantenimiento-clima",
    carpeta: "clima",
    numero: "01",
    nombre: "Técnico revisando la presión de un equipo de aire acondicionado",
    tamano: 76962,
  },
  {
    categoria: "mantenimiento-clima",
    carpeta: "clima",
    numero: "02",
    nombre: "Técnica dando servicio a una unidad exterior de clima",
    tamano: 74576,
  },
  {
    categoria: "mantenimiento-limpieza",
    carpeta: "limpieza",
    numero: "01",
    nombre: "Personal puliendo el piso de un salón con máquina",
    tamano: 45528,
  },
  {
    categoria: "mantenimiento-limpieza",
    carpeta: "limpieza",
    numero: "02",
    nombre: "Pasillo de oficinas recién limpiado",
    tamano: 23876,
  },
];

const CATALOGO: readonly { categoria: CategoriaFoto; adjunto: ArchivoAdjunto }[] =
  FILAS.map((fila) => ({
    categoria: fila.categoria,
    adjunto: {
      id: `foto-${fila.carpeta}-${fila.numero}`,
      nombre: fila.nombre,
      tipo: "image/webp",
      tamano: fila.tamano,
      origen: "CATALOGO",
      ruta: `/demo/fotos/${fila.carpeta}/${fila.numero}.webp`,
      creadoEn: CREADO_EN_CATALOGO,
    },
  }));

/**
 * Hasta `cuantas` fotos del catálogo de la categoría, rotadas por el hash de `semilla`:
 * la misma semilla da siempre las mismas y no se repite ninguna dentro de la llamada.
 */
export function fotosDeCatalogo(
  categoria: CategoriaFoto,
  semilla: string,
  cuantas: number,
): ArchivoAdjunto[] {
  const disponibles = CATALOGO.filter((foto) => foto.categoria === categoria).map(
    (foto) => foto.adjunto,
  );
  if (disponibles.length === 0) {
    return [];
  }
  const total = Math.min(Math.max(0, Math.floor(cuantas)), disponibles.length);
  const desfase = semillaDeTexto(semilla) % disponibles.length;
  return Array.from({ length: total }, (_, i) => {
    return { ...disponibles[(desfase + i) % disponibles.length] };
  });
}

/** Devuelve el motivo por el que un archivo no se acepta, o `null` si es válido: imágenes y PDF de hasta 4 MB. */
export function errorDeArchivo(archivo: { type: string; size: number }): string | null {
  if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
    return "Solo se aceptan imágenes (PNG, JPEG o WebP) y PDF.";
  }
  if (archivo.size > TAMANO_MAXIMO_ARCHIVO) {
    return "El archivo pesa más de 4 MB. Elige uno más ligero.";
  }
  return null;
}
