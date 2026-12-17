import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { inicioDeMes, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { normalizarBusqueda } from "@/nucleo/formato";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { tipoPersonaDeRfc } from "@/nucleo/rfc";
import { IDS_VENDEDORES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, Moneda, MomentoISO } from "@/nucleo/tipos";

import type {
  Categoria,
  ClasificacionGasto,
  Cliente,
  PartidaObra,
  Producto,
  Proveedor,
  Unidad,
} from "../dominio/tipos";
import { RFC_PUBLICO_EN_GENERAL } from "../identidad/dominio/coincidencia";

/*
 * Semillas de los catálogos: puras y deterministas. Cada una crea su propio
 * PRNG con semilla fija y recibe la fecha de siembra, así la misma fecha da
 * siempre las mismas filas. Nombres, RFC y correos son ficticios.
 */

const SEMILLA_CLIENTES = 2026_02_01;
const SEMILLA_PROVEEDORES = 2026_02_02;
const SEMILLA_PRODUCTOS = 2026_02_03;

/** Días hacia atrás en que se reparten las altas: 24 meses. */
const DIAS_DE_HISTORIA = 720;

const NOMBRES_CONTACTO = [
  "Alejandra",
  "Benjamín",
  "Carolina",
  "Eduardo",
  "Fernanda",
  "Gerardo",
  "Isabel",
  "Jorge",
  "Karla",
  "Leonardo",
  "Mónica",
  "Óscar",
  "Rebeca",
  "Samuel",
  "Verónica",
  "Tomás",
] as const;

const APELLIDOS_CONTACTO = [
  "Garza",
  "Treviño",
  "Leal",
  "Cantú",
  "Salinas",
  "Villarreal",
  "Rodríguez",
  "Martínez",
  "González",
  "Hernández",
  "Ramírez",
  "Flores",
  "Ortega",
  "Rivas",
  "Zambrano",
  "Quiroga",
] as const;

const PALABRAS_SIN_INICIAL = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "EL", "E"]);

function dosDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00`;
}

/** Palabras en mayúsculas, sin acentos ni signos. */
function palabras(texto: string): string[] {
  return normalizarBusqueda(texto)
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .split(" ")
    .filter((palabra) => palabra.length > 0);
}

/** Solo letras en minúsculas, para armar correos. */
function enCorreo(texto: string): string {
  return palabras(texto).join("").toLowerCase();
}

/** Razón social sin el régimen ("S.A. de C.V."). */
function nombreComercial(razonSocial: string): string {
  return razonSocial.split(",")[0];
}

/** Iniciales de una persona moral: la primera letra de sus tres primeras palabras con peso. */
function letrasMoral(razonSocial: string): string {
  const iniciales = palabras(nombreComercial(razonSocial))
    .filter((palabra) => !PALABRAS_SIN_INICIAL.has(palabra))
    .map((palabra) => palabra[0])
    .join("");
  return iniciales.slice(0, 3).padEnd(3, "X");
}

/** Letras de una persona física: "Roberto Treviño Salazar" -> "TRSR". */
function letrasFisica(nombreCompleto: string): string {
  const partes = palabras(nombreCompleto);
  const primerApellido = partes[partes.length - 2];
  const segundoApellido = partes[partes.length - 1];
  return `${primerApellido.slice(0, 2)}${segundoApellido[0]}${partes[0][0]}`;
}

/**
 * RFC ficticio con formato válido. La homoclave lleva la letra del catálogo y
 * el número de registro, así no se repite dentro del catálogo ni entre ellos.
 */
function rfcFicticio(
  letras: string,
  prng: Prng,
  letraCatalogo: string,
  numero: number,
): string {
  const anio = dosDigitos(prng.entero(0, 99));
  const mes = dosDigitos(prng.entero(1, 12));
  const dia = dosDigitos(prng.entero(1, 28));
  return `${letras}${anio}${mes}${dia}${letraCatalogo}${dosDigitos(numero)}`;
}

function telefono(prng: Prng, lada: "81" | "33"): string {
  return `${lada} ${prng.entero(1000, 9999)} ${prng.entero(1000, 9999)}`;
}

function contactoAleatorio(prng: Prng): { nombre: string; apellido: string } {
  return {
    nombre: prng.elegir(NOMBRES_CONTACTO),
    apellido: prng.elegir(APELLIDOS_CONTACTO),
  };
}

/** Fechas de alta ascendentes, repartidas en los 24 meses anteriores al mes de hoy. */
function fechasDeAlta(prng: Prng, hoy: FechaISO, cantidad: number): FechaISO[] {
  const inicio = inicioDeMes(hoy);
  return Array.from({ length: cantidad }, () =>
    sumarDias(inicio, -prng.entero(1, DIAS_DE_HISTORIA)),
  ).sort();
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/* ------------------------------------------------------------------ clientes */

interface DefinicionCliente {
  nombre: string;
  /** Persona física: el RFC lleva cuatro letras. */
  fisica?: true;
  inactivo?: true;
  notas?: string;
}

const CLIENTES: readonly DefinicionCliente[] = [
  { nombre: "Desarrollos Inmobiliarios Cumbres, S.A. de C.V." },
  { nombre: "Grupo Industrial Valle Oriente, S.A. de C.V." },
  {
    nombre: "Constructora y Urbanizadora del Norte, S.A. de C.V.",
    notas: "Factura por estimación; pide el contrato firmado antes de cada cobro.",
  },
  { nombre: "Inmobiliaria Sierra Madre, S.A. de C.V." },
  { nombre: "Parques Industriales de Apodaca, S.A. de C.V." },
  { nombre: "Roberto Treviño Salazar", fisica: true },
  { nombre: "Hoteles y Desarrollos del Pacífico, S.A. de C.V." },
  { nombre: "Logística Integral Escobedo, S.A. de C.V." },
  { nombre: "Centro Médico Santa Lucía, S.C." },
  { nombre: "Colegio Bilingüe Anáhuac del Valle, A.C.", inactivo: true },
  { nombre: "Comercializadora de Aceros Regios, S.A. de C.V." },
  { nombre: "Plásticos y Empaques de Guadalupe, S.A. de C.V." },
  { nombre: "María Fernanda Cantú Lozano", fisica: true },
  { nombre: "Autopartes Metalmecánicas del Bajío, S.A. de C.V." },
  {
    nombre: "Vivienda Digna de Nuevo León, S.A. de C.V.",
    notas: "Recibe facturas solo los martes y jueves.",
  },
  { nombre: "Plazas Comerciales Tapatías, S.A. de C.V." },
  { nombre: "Alimentos Procesados La Huasteca, S.A. de C.V." },
  { nombre: "Desarrolladora Zapopan Norte, S.A. de C.V." },
  { nombre: "Javier Elizondo Garza", fisica: true, inactivo: true },
  { nombre: "Bodegas y Almacenes del Occidente, S.A. de C.V." },
  { nombre: "Universidad Tecnológica Metropolitana, A.C." },
  { nombre: "Agroindustrias San Rafael, S.P.R. de R.L." },
  { nombre: "Corporativo Inmobiliario Andares, S.A. de C.V." },
  { nombre: "Manufacturas Eléctricas Saltillo, S.A. de C.V." },
  { nombre: "Distribuidora Ferretera del Noreste, S.A. de C.V." },
  { nombre: "Patricia Morales Villarreal", fisica: true },
  { nombre: "Clínicas Dentales Sonrisa Total, S.C." },
  { nombre: "Fraccionadora Los Encinos, S.A. de C.V." },
  { nombre: "Transportes Refrigerados del Golfo, S.A. de C.V.", inactivo: true },
  { nombre: "Gasolineras Express del Norte, S.A. de C.V." },
  { nombre: "Industrias Químicas Santa Catarina, S.A. de C.V." },
  { nombre: "Residencial Puerta de Hierro, S.A. de C.V." },
  { nombre: "Arturo Domínguez Ochoa", fisica: true },
  { nombre: "Cervecería Artesanal Montaña, S.A. de C.V." },
  { nombre: "Textiles Finos de Tlaquepaque, S.A. de C.V." },
  { nombre: "Centro de Distribución Mexicali, S.A. de C.V." },
  {
    nombre: "Hospital Privado San José del Valle, S.A. de C.V.",
    notas: "Toda obra se coordina con su área de mantenimiento.",
  },
  { nombre: "Lucía Benavides Rangel", fisica: true },
  { nombre: "Equipos de Bombeo Industrial, S.A. de C.V." },
  { nombre: "Grupo Restaurantero Fundidora, S.A. de C.V." },
];

const DIAS_CREDITO_CLIENTE = [0, 15, 30, 30, 45, 60, 90] as const;

/** Vendedor de la sucursal de Guadalajara: sus clientes llevan lada 33. */
const VENDEDOR_GUADALAJARA = "usr-012";

/**
 * Id del cliente «Público en general» de las ventas de mostrador (sub-plan 13
 * del catálogo 88): no acumula puntos. Lo siembra el punto de venta (14).
 */
export const ID_CLIENTE_PUBLICO_EN_GENERAL = "cli-publico-general";

/**
 * Cliente «Público en general» de las ventas de mostrador (sub-plan 14,
 * decisión 4). Va aparte de `semillaClientes`: otras semillas recorren esa
 * lista por índice y un cliente más movería sus datos calibrados.
 */
export function clientePublicoEnGeneral(hoy: FechaISO): Cliente {
  const creadoEn = momento(sumarMeses(hoy, -24));
  return {
    id: ID_CLIENTE_PUBLICO_EN_GENERAL,
    nombre: "Público en general",
    rfc: RFC_PUBLICO_EN_GENERAL,
    tipoPersona: tipoPersonaDeRfc(RFC_PUBLICO_EN_GENERAL),
    diasCredito: 0,
    activo: true,
    creadoEn,
    actualizadoEn: creadoEn,
  };
}

export function semillaClientes(hoy: FechaISO): Cliente[] {
  const prng = crearPrng(SEMILLA_CLIENTES);
  const altasDelMes = prng.entero(2, 4);
  const anteriores = fechasDeAlta(prng, hoy, CLIENTES.length - altasDelMes);
  const diasDelMes = Number(hoy.slice(8, 10));
  const recientes = Array.from({ length: altasDelMes }, () =>
    sumarDias(inicioDeMes(hoy), prng.entero(0, diasDelMes - 1)),
  ).sort();
  const fechas = [...anteriores, ...recientes];

  return CLIENTES.map((definicion, indice): Cliente => {
    const letras = definicion.fisica
      ? letrasFisica(definicion.nombre)
      : letrasMoral(definicion.nombre);
    const rfc = rfcFicticio(letras, prng, "C", indice + 1);
    const vendedorId = IDS_VENDEDORES_DEMO[indice % IDS_VENDEDORES_DEMO.length];
    const persona = contactoAleatorio(prng);
    const contacto = definicion.fisica
      ? definicion.nombre
      : `${persona.nombre} ${persona.apellido}`;
    const dominio = definicion.fisica
      ? "correo.ejemplo.mx"
      : `${enCorreo(palabras(nombreComercial(definicion.nombre)).slice(0, 2).join(" "))}.ejemplo.mx`;
    const [pila, apellido] = definicion.fisica
      ? [palabras(definicion.nombre)[0], palabras(definicion.nombre).slice(-2)[0]]
      : [persona.nombre, persona.apellido];
    const creadoEn = momento(fechas[indice]);
    return {
      id: idDe("cli", indice),
      nombre: definicion.nombre,
      rfc,
      tipoPersona: tipoPersonaDeRfc(rfc),
      correo: `${enCorreo(pila)}.${enCorreo(apellido)}@${dominio}`,
      telefono: telefono(prng, vendedorId === VENDEDOR_GUADALAJARA ? "33" : "81"),
      contacto,
      diasCredito: prng.elegir(DIAS_CREDITO_CLIENTE),
      vendedorId,
      activo: definicion.inactivo !== true,
      ...(definicion.notas ? { notas: definicion.notas } : {}),
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });
}

/* ------------------------------------------------------------------ proveedores */

interface DefinicionProveedor {
  nombre: string;
  /** Solo los contratistas: las partidas de obra que atienden. */
  partidas?: readonly PartidaObra[];
  lada?: "33";
  inactivo?: true;
  sinBanco?: true;
  notas?: string;
}

/** `prov-0001` es el contratista del usuario demo del portal (contrato C7). */
const PROVEEDORES: readonly DefinicionProveedor[] = [
  {
    nombre: "Acabados y Recubrimientos Aguirre, S.A. de C.V.",
    partidas: ["ACABADOS", "MUROS"],
    notas: "Contratista del portal de licitaciones.",
  },
  { nombre: "Cementos y Concretos del Norte, S.A. de C.V." },
  {
    nombre: "Terracerías del Norte, S.A. de C.V.",
    partidas: ["TERRACERIAS", "CIMENTACION"],
  },
  { nombre: "Aceros y Varillas Monterrey, S.A. de C.V." },
  {
    nombre: "Cimentaciones Profundas Regias, S.A. de C.V.",
    partidas: ["CIMENTACION", "ESTRUCTURA"],
  },
  { nombre: "Ferretería Industrial La Fragua, S.A. de C.V." },
  { nombre: "Maderas y Cimbras del Bajío, S.A. de C.V.", lada: "33" },
  {
    nombre: "Estructuras Metálicas Cumbres, S.A. de C.V.",
    partidas: ["ESTRUCTURA", "TECHOS"],
  },
  { nombre: "Renta de Maquinaria Pesada Titán, S.A. de C.V." },
  { nombre: "Agregados Pétreos San Nicolás, S.A. de C.V.", sinBanco: true },
  { nombre: "Albañilería y Muros Garza, S.A. de C.V.", partidas: ["MUROS", "ACABADOS"] },
  { nombre: "Block y Tabique Regiomontano, S.A. de C.V." },
  {
    nombre: "Hidrosanitarias del Bajío, S.A. de C.V.",
    partidas: ["INST_HIDRAULICAS"],
    lada: "33",
  },
  { nombre: "Pinturas y Recubrimientos Arcoíris, S.A. de C.V." },
  {
    nombre: "Instalaciones Eléctricas Industriales Leal, S.A. de C.V.",
    partidas: ["INST_ELECTRICAS"],
  },
  { nombre: "Material Eléctrico Volta, S.A. de C.V." },
  {
    nombre: "Electro Montajes del Noreste, S.A. de C.V.",
    partidas: ["INST_ELECTRICAS", "INST_HIDRAULICAS"],
  },
  { nombre: "Tubería y Conexiones Hidrotec, S.A. de C.V.", lada: "33" },
  { nombre: "Techos y Cubiertas Laminares, S.A. de C.V.", partidas: ["TECHOS"] },
  { nombre: "Combustibles y Lubricantes Express, S.A. de C.V.", sinBanco: true },
  { nombre: "Movimiento de Tierras San Pedro, S.A. de C.V.", partidas: ["TERRACERIAS"] },
  { nombre: "Seguridad Industrial Escudo, S.A. de C.V." },
  {
    nombre: "Plomería Integral Santa Catarina, S.A. de C.V.",
    partidas: ["INST_HIDRAULICAS"],
    sinBanco: true,
  },
  { nombre: "Transportes y Fletes Rápidos del Norte, S.A. de C.V." },
  {
    nombre: "Pisos y Acabados Finos de Occidente, S.A. de C.V.",
    partidas: ["ACABADOS", "TECHOS"],
    lada: "33",
  },
  { nombre: "Vidrios y Aluminios Cristalum, S.A. de C.V.", inactivo: true },
  { nombre: "Impermeabilizantes Techoseguro, S.A. de C.V." },
  {
    nombre: "Papelería y Consumibles Ágora, S.A. de C.V.",
    inactivo: true,
    sinBanco: true,
  },
  { nombre: "Herramientas Profesionales Forja, S.A. de C.V." },
  {
    nombre: "Laboratorio de Control de Calidad Geotest, S.C.",
    sinBanco: true,
    notas: "Pruebas de compresión de concreto y de compactación.",
  },
];

/** Banco y los tres dígitos con que empieza su CLABE. */
const BANCOS = [
  { nombre: "BBVA", clave: "012" },
  { nombre: "Banorte", clave: "072" },
  { nombre: "Santander", clave: "014" },
  { nombre: "Banamex", clave: "002" },
  { nombre: "HSBC", clave: "021" },
  { nombre: "Scotiabank", clave: "044" },
  { nombre: "Banregio", clave: "058" },
  { nombre: "BanBajío", clave: "030" },
] as const;

const DIAS_CREDITO_PROVEEDOR = [0, 15, 30, 30, 45, 60] as const;

function clabe(prng: Prng, claveBanco: string): string {
  const resto = Array.from({ length: 15 }, () => prng.entero(0, 9)).join("");
  return `${claveBanco}${resto}`;
}

export function semillaProveedores(hoy: FechaISO): Proveedor[] {
  const prng = crearPrng(SEMILLA_PROVEEDORES);
  const fechas = fechasDeAlta(prng, hoy, PROVEEDORES.length);

  return PROVEEDORES.map((definicion, indice): Proveedor => {
    const rfc = rfcFicticio(letrasMoral(definicion.nombre), prng, "P", indice + 1);
    const persona = contactoAleatorio(prng);
    const dominio = `${enCorreo(palabras(nombreComercial(definicion.nombre)).slice(0, 2).join(" "))}.ejemplo.mx`;
    const banco = prng.elegir(BANCOS);
    const cuentaBancaria = clabe(prng, banco.clave);
    const creadoEn = momento(fechas[indice]);
    return {
      id: idDe("prov", indice),
      nombre: definicion.nombre,
      rfc,
      correo: `${enCorreo(persona.nombre)}.${enCorreo(persona.apellido)}@${dominio}`,
      telefono: telefono(prng, definicion.lada ?? "81"),
      contacto: `${persona.nombre} ${persona.apellido}`,
      diasCredito: prng.elegir(DIAS_CREDITO_PROVEEDOR),
      ...(definicion.sinBanco ? {} : { banco: banco.nombre, cuentaBancaria }),
      esContratista: definicion.partidas !== undefined,
      partidasObra: [...(definicion.partidas ?? [])],
      activo: definicion.inactivo !== true,
      ...(definicion.notas ? { notas: definicion.notas } : {}),
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });
}

/* ------------------------------------------------------------------ productos */

interface DefinicionProducto {
  descripcion: string;
  unidad: Unidad;
  costo: number;
  marca?: string;
  modelo?: string;
  moneda?: Moneda;
  tasaIva?: number;
  inactivo?: true;
}

const PRODUCTOS: readonly DefinicionProducto[] = [
  {
    descripcion: "Cemento gris CPC 30R, saco de 50 kg",
    unidad: "PZA",
    costo: 245,
    marca: "Cementos Norte",
    modelo: "CPC 30R",
  },
  {
    descripcion: "Mortero para albañilería, saco de 50 kg",
    unidad: "PZA",
    costo: 198,
    marca: "Cementos Norte",
    modelo: "MX-50",
  },
  {
    descripcion: 'Varilla corrugada 3/8" de 12 m',
    unidad: "PZA",
    costo: 185,
    marca: "AceroMax",
    modelo: "VC-38",
  },
  {
    descripcion: 'Varilla corrugada 1/2" de 12 m',
    unidad: "PZA",
    costo: 320,
    marca: "AceroMax",
    modelo: "VC-12",
  },
  {
    descripcion: "Alambre recocido calibre 18",
    unidad: "KG",
    costo: 38,
    marca: "AceroMax",
    modelo: "AR-18",
  },
  {
    descripcion: "Malla electrosoldada 6-6/10-10, rollo",
    unidad: "PZA",
    costo: 1450,
    marca: "AceroMax",
    modelo: "ME-6610",
  },
  {
    descripcion: "Block de concreto 15 × 20 × 40",
    unidad: "PZA",
    costo: 14.5,
    marca: "Block Regio",
    modelo: "BC-15",
  },
  { descripcion: "Tabique rojo recocido", unidad: "PZA", costo: 4.2, inactivo: true },
  { descripcion: "Arena de río", unidad: "M3", costo: 380 },
  { descripcion: 'Grava de 3/4"', unidad: "M3", costo: 420 },
  {
    descripcion: "Concreto premezclado f'c 250",
    unidad: "M3",
    costo: 2150,
    marca: "Cementos Norte",
    modelo: "PM-250",
  },
  {
    descripcion: "Triplay para cimbra de 16 mm",
    unidad: "PZA",
    costo: 640,
    marca: "Maderas Bajío",
    modelo: "TP-16",
  },
  { descripcion: "Polín de pino 4 × 4 × 8'", unidad: "PZA", costo: 165 },
  {
    descripcion: 'Tubo PVC hidráulico 1/2", tramo de 6 m',
    unidad: "PZA",
    costo: 78,
    marca: "Hidrotec",
    modelo: "PVC-H12",
  },
  {
    descripcion: 'Tubo PVC sanitario 4", tramo de 6 m',
    unidad: "PZA",
    costo: 340,
    marca: "Hidrotec",
    modelo: "PVC-S4",
  },
  {
    descripcion: 'Tubo de cobre tipo M 1/2"',
    unidad: "ML",
    costo: 145,
    marca: "Hidrotec",
    modelo: "CU-M12",
  },
  {
    descripcion: "Tinaco de 1,100 litros",
    unidad: "PZA",
    costo: 2350,
    marca: "Hidrotec",
    modelo: "TN-1100",
  },
  {
    descripcion: "Calentador de paso de 6 litros",
    unidad: "PZA",
    costo: 4200,
    marca: "Hidrotec",
    modelo: "CP-6",
  },
  {
    descripcion: "Cable THW calibre 12",
    unidad: "ML",
    costo: 9.8,
    marca: "Volta",
    modelo: "THW-12",
  },
  {
    descripcion: "Cable THW calibre 10",
    unidad: "ML",
    costo: 15.2,
    marca: "Volta",
    modelo: "THW-10",
  },
  {
    descripcion: "Centro de carga de 12 circuitos",
    unidad: "PZA",
    costo: 1180,
    marca: "Volta",
    modelo: "CC-12",
  },
  {
    descripcion: "Interruptor termomagnético de 20 A",
    unidad: "PZA",
    costo: 165,
    marca: "Volta",
    modelo: "QO-20",
  },
  {
    descripcion: "Luminaria LED de panel 60 × 60",
    unidad: "PZA",
    costo: 34,
    marca: "Volta",
    modelo: "LP-6060",
    moneda: "USD",
  },
  {
    descripcion: 'Tubo conduit PVC 3/4"',
    unidad: "PZA",
    costo: 42,
    marca: "Volta",
    modelo: "CD-34",
  },
  {
    descripcion: "Pintura vinílica blanca, cubeta de 19 L",
    unidad: "PZA",
    costo: 1250,
    marca: "Arcoíris",
    modelo: "VN-19",
  },
  {
    descripcion: "Impermeabilizante acrílico 5 años, cubeta de 19 L",
    unidad: "PZA",
    costo: 1650,
    marca: "Techoseguro",
    modelo: "IA-5",
  },
  {
    descripcion: "Sellador acrílico, cubeta de 19 L",
    unidad: "PZA",
    costo: 890,
    marca: "Arcoíris",
    modelo: "SA-19",
  },
  {
    descripcion: "Piso cerámico 45 × 45",
    unidad: "M2",
    costo: 165,
    marca: "Cerámicas Andina",
    modelo: "CA-4545",
    tasaIva: 0.08,
  },
  {
    descripcion: "Adhesivo para piso, saco de 20 kg",
    unidad: "PZA",
    costo: 135,
    marca: "Pegamix",
    modelo: "PG-20",
    tasaIva: 0.08,
  },
  {
    descripcion: "Lámina galvanizada calibre 26",
    unidad: "PZA",
    costo: 410,
    marca: "AceroMax",
    modelo: "LG-26",
  },
  {
    descripcion: 'Perfil PTR 4 × 4" calibre 11, tramo de 6 m',
    unidad: "PZA",
    costo: 1680,
    marca: "AceroMax",
    modelo: "PTR-44",
  },
  {
    descripcion: "Vidrio claro de 6 mm",
    unidad: "M2",
    costo: 520,
    marca: "Cristalum",
    modelo: "VC-6",
  },
  {
    descripcion: "Cancel de aluminio corredizo de 1.20 m",
    unidad: "PZA",
    costo: 4800,
    marca: "Cristalum",
    modelo: "CA-120",
  },
  {
    descripcion: "Puerta de tambor de 90 cm",
    unidad: "PZA",
    costo: 1350,
    marca: "Maderas Bajío",
    modelo: "PT-90",
    inactivo: true,
  },
  {
    descripcion: "Casco de seguridad",
    unidad: "PZA",
    costo: 185,
    marca: "Escudo",
    modelo: "CS-1",
  },
  {
    descripcion: "Chaleco reflejante",
    unidad: "PZA",
    costo: 95,
    marca: "Escudo",
    modelo: "CR-2",
  },
  {
    descripcion: "Guantes de carnaza, par",
    unidad: "PZA",
    costo: 68,
    marca: "Escudo",
    modelo: "GC-3",
  },
  {
    descripcion: 'Rotomartillo de 1/2"',
    unidad: "PZA",
    costo: 128,
    marca: "Forja",
    modelo: "RM-750",
    moneda: "USD",
  },
  {
    descripcion: 'Disco de corte para concreto de 7"',
    unidad: "PZA",
    costo: 210,
    marca: "Forja",
    modelo: "DC-7",
  },
  { descripcion: 'Clavo estándar de 2½"', unidad: "KG", costo: 42 },
];

const SERVICIOS: readonly DefinicionProducto[] = [
  { descripcion: "Proyecto ejecutivo arquitectónico", unidad: "SERVICIO", costo: 85000 },
  { descripcion: "Cálculo estructural", unidad: "SERVICIO", costo: 62000 },
  { descripcion: "Estudio de mecánica de suelos", unidad: "SERVICIO", costo: 38000 },
  { descripcion: "Levantamiento topográfico", unidad: "SERVICIO", costo: 14500 },
  { descripcion: "Supervisión de obra", unidad: "HORA", costo: 650 },
  { descripcion: "Renta de retroexcavadora con operador", unidad: "HORA", costo: 950 },
  { descripcion: "Renta de grúa de 30 t con operador", unidad: "HORA", costo: 2400 },
  { descripcion: "Excavación con maquinaria", unidad: "M3", costo: 120 },
  { descripcion: "Acarreo de material fuera de obra", unidad: "M3", costo: 95 },
  { descripcion: "Colado de losa con bomba", unidad: "M3", costo: 310 },
  { descripcion: "Aplanado de muros con mortero", unidad: "M2", costo: 95 },
  { descripcion: "Instalación eléctrica por departamento", unidad: "LOTE", costo: 28000 },
  { descripcion: "Impermeabilización de azotea", unidad: "M2", costo: 145 },
  { descripcion: "Pintura de muros interiores", unidad: "M2", costo: 48 },
  { descripcion: "Colocación de piso cerámico", unidad: "M2", costo: 120 },
  { descripcion: "Limpieza fina de obra", unidad: "M2", costo: 18, inactivo: true },
  {
    descripcion: "Mantenimiento preventivo de subestación",
    unidad: "SERVICIO",
    costo: 22000,
  },
  {
    descripcion: "Gestión de trámites y licencias de construcción",
    unidad: "SERVICIO",
    costo: 18000,
  },
  {
    descripcion: "Capacitación en seguridad en obra",
    unidad: "SERVICIO",
    costo: 9500,
    tasaIva: 0,
  },
  { descripcion: "Instalación de cancelería de aluminio", unidad: "ML", costo: 350 },
];

function productoDe(
  definicion: DefinicionProducto,
  tipo: Producto["tipo"],
  indice: number,
  clave: string,
  fecha: FechaISO,
  prng: Prng,
): Producto {
  const margen = prng.entero(18, 45) / 100;
  const creadoEn = momento(fecha);
  return {
    id: idDe("prod", indice),
    clave,
    descripcion: definicion.descripcion,
    tipo,
    unidad: definicion.unidad,
    precioVenta: redondearCentavos(definicion.costo * (1 + margen)),
    costo: definicion.costo,
    moneda: definicion.moneda ?? "MXN",
    tasaIva: definicion.tasaIva ?? TASA_IVA,
    ...(definicion.marca ? { marca: definicion.marca } : {}),
    ...(definicion.modelo ? { modelo: definicion.modelo } : {}),
    inventariable: tipo === "PRODUCTO",
    activo: definicion.inactivo !== true,
    creadoEn,
    actualizadoEn: creadoEn,
  };
}

export function semillaProductos(hoy: FechaISO): Producto[] {
  const prng = crearPrng(SEMILLA_PRODUCTOS);
  const fechas = fechasDeAlta(prng, hoy, PRODUCTOS.length + SERVICIOS.length);
  const productos = PRODUCTOS.map((definicion, i) =>
    productoDe(
      definicion,
      "PRODUCTO",
      i,
      `MAT-${String(i + 1).padStart(3, "0")}`,
      fechas[i],
      prng,
    ),
  );
  const servicios = SERVICIOS.map((definicion, i) => {
    const indice = PRODUCTOS.length + i;
    return productoDe(
      definicion,
      "SERVICIO",
      indice,
      `SRV-${String(i + 1).padStart(3, "0")}`,
      fechas[indice],
      prng,
    );
  });
  return [...productos, ...servicios];
}

/* ------------------------------------------------------------------ categorías */

const CATEGORIAS: readonly { nombre: string; clasificacion?: ClasificacionGasto }[] = [
  { nombre: "Venta de obra" },
  { nombre: "Venta de materiales" },
  { nombre: "Servicios de mantenimiento" },
  { nombre: "Otros ingresos" },
  { nombre: "Materiales de construcción", clasificacion: "MATERIALES" },
  { nombre: "Acero y estructuras", clasificacion: "MATERIALES" },
  { nombre: "Herramienta y consumibles", clasificacion: "MATERIALES" },
  { nombre: "Subcontratos de obra", clasificacion: "MANO_DE_OBRA" },
  { nombre: "Nómina de obra", clasificacion: "MANO_DE_OBRA" },
  { nombre: "Renta de maquinaria", clasificacion: "OTROS" },
  { nombre: "Fletes y acarreos", clasificacion: "OTROS" },
  { nombre: "Gastos administrativos", clasificacion: "OTROS" },
];

export function semillaCategorias(hoy: FechaISO): Categoria[] {
  const creadoEn = momento(sumarMeses(inicioDeMes(hoy), -24));
  return CATEGORIAS.map((definicion, indice): Categoria => ({
    id: idDe("cat", indice),
    nombre: definicion.nombre,
    tipo: definicion.clasificacion ? "EGRESO" : "INGRESO",
    ...(definicion.clasificacion ? { clasificacion: definicion.clasificacion } : {}),
    activa: true,
    creadoEn,
    actualizadoEn: creadoEn,
  }));
}
