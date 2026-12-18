import { redondearCentavos } from "@/nucleo/dinero";
import { anioDe, diasEntre, lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { faseEsperada, maizDelCierre, precioVigente } from "../dominio/alimentacion";
import {
  CLASE_POR_ZONA,
  CONSUMO_NORMAL_POR_FASE,
  consumoNormalPonderado,
  costoDeRacion,
  DIAS_DE_ADAPTACION,
  DIAS_DE_DESARROLLO,
  DIAS_DEL_CICLO_ESTANDAR,
  PARAMETROS_POR_CLASE,
  VENTANA_DE_CONSUMO,
} from "../dominio/parametros";
import { margenProyectado, pesoInicial } from "../dominio/proyeccion";
import type {
  CambioDeFase,
  CicloDeEngorda,
  ClaseDeGanado,
  ConsumoDiario,
  Corral,
  ListaDePrecio,
  Pesaje,
  ProveedorDeGanado,
  ZonaDeOrigen,
} from "../dominio/tipos";

/*
 * Semillas de ganadería (decisión 9 del sub-plan 19), deterministas y
 * calculadas desde `hoy`, con nombres inventados. Seis proveedores, 24
 * corrales, 12 ciclos abiertos escritos a mano para que cada pantalla enseñe
 * algo desde el primer día y 30 cerrados en los últimos 8 meses, con su
 * cierre y su reimplante. Las listas cubren la semana actual y las 8
 * anteriores. Precios y rangos son diseño propio, por validar con Allan.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

const ZONAS: readonly ZonaDeOrigen[] = ["NORTE", "CENTRO", "BAJIO"];
const CLASES: readonly ClaseDeGanado[] = ["A", "B", "C"];

/** Semanas de listas: la actual y las 8 anteriores. */
const SEMANAS_DE_LISTA = 9;

/** Precio de compra base por kilo en pie, por zona y clase. */
const COMPRA_BASE: Readonly<Record<ZonaDeOrigen, Record<ClaseDeGanado, number>>> = {
  NORTE: { A: 62, B: 58, C: 53 },
  CENTRO: { A: 61, B: 57, C: 52 },
  BAJIO: { A: 59, B: 55, C: 50 },
};

/** Precio de venta base por kilo de ganado terminado, por clase. */
const VENTA_BASE: Readonly<Record<ClaseDeGanado, number>> = { A: 52, B: 50, C: 47 };

/** Precio base del maíz por kilo. */
const MAIZ_BASE = 3.5;

/** La compra Norte B de esta semana sube sobre su promedio: la pantalla sugiere negociar. */
const ALZA_DE_COMPRA_NORTE_B = 1.035;

/** El maíz de esta semana baja de su promedio: la pantalla sugiere una ventana de compra. */
const BAJA_DE_MAIZ = 0.955;

/** Consumo de los días atípicos sembrados: 12 kg contra 10 de adaptación, como la captura. */
const CONSUMO_ATIPICO = 12;

const PROVEEDORES: readonly { nombre: string; zona: ZonaDeOrigen }[] = [
  { nombre: "Ganadera Los Encinos", zona: "NORTE" },
  { nombre: "Rancho Sierra Alta", zona: "NORTE" },
  { nombre: "Agropecuaria El Mezquite", zona: "CENTRO" },
  { nombre: "Ganados del Altiplano", zona: "CENTRO" },
  { nombre: "Rancho La Cañada", zona: "BAJIO" },
  { nombre: "Pecuaria San Isidro", zona: "BAJIO" },
];

const RESPONSABLES = [
  "Héctor Lozano Garza",
  "Rubén Cavazos Treviño",
  "Mariano Salinas Peña",
  "Gilberto Ochoa Rangel",
  "Saúl Montemayor Ríos",
  "Fermín Arreola Cantú",
];

/** 15 corrales en la Matriz y 9 en Guadalajara, con claves que no se repiten. */
const CORRALES_POR_SUCURSAL: readonly {
  sucursalId: string;
  cuantos: number;
  serie: number;
  letra: string;
}[] = [
  { sucursalId: MATRIZ, cuantos: 15, serie: 100, letra: "A" },
  { sucursalId: GUADALAJARA, cuantos: 9, serie: 200, letra: "B" },
];

/** Un ciclo abierto de la demostración (decisión 9). */
interface CicloAbiertoDemo {
  /** Días desde el ingreso hasta hoy. */
  edad: number;
  corral: number;
  proveedor: number;
  cabezas: number;
  pesoOrigen: number;
  /** Fracción del peso de origen que se pierde en ruta. */
  merma: number;
  /** Kilos que gana del peso de jaula al de trabajo; sin valor, no tiene peso de trabajo. */
  ganaAlReposo?: number;
  precioCompra: number;
  horasEnRuta: number;
  /** GDP real como fracción de la esperada de la clase. */
  factorGdp: number;
  /** Día del ciclo en que cambió a desarrollo. */
  desarrollo?: number;
  /** Día del ciclo en que cambió a finalización. */
  finalizacion?: number;
  idsDuplicados?: number;
  notaIdsDuplicados?: string;
  sinRemision?: true;
  /** Días antes de hoy sin consumo registrado. */
  sinConsumo?: readonly number[];
  /** Días antes de hoy con consumo atípico. */
  atipicos?: readonly number[];
}

/**
 * Los 12 abiertos. Garantías: el de 10 días con dos atípicos seguidos; el de
 * 16 con su cambio a desarrollo pendiente 2 días y el de 20 con 6; el de 63
 * con GDP real baja y margen bajo el objetivo; el de 88 que alcanza el
 * objetivo; los de 192 y 195 por cerrar, el segundo con un ID duplicado, sin
 * remisión y dos días sin consumo.
 */
const ABIERTOS: readonly CicloAbiertoDemo[] = [
  {
    edad: 10,
    corral: 0,
    proveedor: 2,
    cabezas: 140,
    pesoOrigen: 318,
    merma: 0.07,
    ganaAlReposo: 3,
    precioCompra: 57.4,
    horasEnRuta: 10,
    factorGdp: 1,
    atipicos: [3, 2],
  },
  {
    edad: 16,
    corral: 1,
    proveedor: 4,
    cabezas: 120,
    pesoOrigen: 305,
    merma: 0.08,
    ganaAlReposo: 2,
    precioCompra: 49.2,
    horasEnRuta: 7,
    factorGdp: 1,
  },
  {
    edad: 20,
    corral: 15,
    proveedor: 0,
    cabezas: 160,
    pesoOrigen: 322,
    merma: 0.06,
    ganaAlReposo: 3,
    precioCompra: 57.2,
    horasEnRuta: 12,
    factorGdp: 1,
  },
  {
    edad: 35,
    corral: 3,
    proveedor: 5,
    cabezas: 110,
    pesoOrigen: 310,
    merma: 0.09,
    precioCompra: 48.6,
    horasEnRuta: 8,
    factorGdp: 1,
    desarrollo: 14,
  },
  {
    edad: 45,
    corral: 4,
    proveedor: 1,
    cabezas: 150,
    pesoOrigen: 315,
    merma: 0.07,
    ganaAlReposo: 2,
    precioCompra: 57.4,
    horasEnRuta: 9,
    factorGdp: 1,
    desarrollo: 15,
  },
  {
    edad: 63,
    corral: 5,
    proveedor: 0,
    cabezas: 130,
    pesoOrigen: 320,
    merma: 0.065,
    ganaAlReposo: 3,
    precioCompra: 60.1,
    horasEnRuta: 11,
    factorGdp: 0.86,
    desarrollo: 14,
  },
  {
    edad: 88,
    corral: 6,
    proveedor: 3,
    cabezas: 170,
    pesoOrigen: 318,
    merma: 0.05,
    ganaAlReposo: 4,
    precioCompra: 56,
    horasEnRuta: 6,
    factorGdp: 1.06,
    desarrollo: 14,
    finalizacion: 74,
  },
  {
    edad: 110,
    corral: 7,
    proveedor: 1,
    cabezas: 145,
    pesoOrigen: 312,
    merma: 0.07,
    ganaAlReposo: 3,
    precioCompra: 57.8,
    horasEnRuta: 9,
    factorGdp: 1.01,
    desarrollo: 16,
    finalizacion: 78,
  },
  {
    edad: 135,
    corral: 2,
    proveedor: 2,
    cabezas: 125,
    pesoOrigen: 316,
    merma: 0.06,
    ganaAlReposo: 3,
    precioCompra: 56.9,
    horasEnRuta: 10,
    factorGdp: 0.98,
    desarrollo: 14,
    finalizacion: 79,
  },
  {
    edad: 160,
    corral: 16,
    proveedor: 5,
    cabezas: 135,
    pesoOrigen: 308,
    merma: 0.08,
    ganaAlReposo: 2,
    precioCompra: 49.6,
    horasEnRuta: 8,
    factorGdp: 1.02,
    desarrollo: 14,
    finalizacion: 74,
  },
  {
    edad: 192,
    corral: 17,
    proveedor: 3,
    cabezas: 150,
    pesoOrigen: 314,
    merma: 0.06,
    ganaAlReposo: 3,
    precioCompra: 56.6,
    horasEnRuta: 9,
    factorGdp: 1.03,
    desarrollo: 14,
    finalizacion: 75,
  },
  {
    edad: 195,
    corral: 18,
    proveedor: 4,
    cabezas: 118,
    pesoOrigen: 306,
    merma: 0.07,
    ganaAlReposo: 2,
    precioCompra: 50.2,
    horasEnRuta: 13,
    factorGdp: 0.99,
    desarrollo: 15,
    finalizacion: 75,
    idsDuplicados: 1,
    notaIdsDuplicados: "Arete repetido en dos cabezas del lote.",
    sinRemision: true,
    sinConsumo: [5, 4],
  },
];

/**
 * Los 30 cerrados: corral y días de hoy a su cierre. Un corral con un ciclo
 * abierto cerró el anterior antes de que este empezara; seis corrales
 * cerraron dos, uno hace más de 200 días y otro en el último mes.
 */
const CERRADOS: readonly { corral: number; cierreHace: number }[] = [
  { corral: 0, cierreHace: 18 },
  { corral: 0, cierreHace: 222 },
  { corral: 1, cierreHace: 25 },
  { corral: 1, cierreHace: 228 },
  { corral: 15, cierreHace: 28 },
  { corral: 15, cierreHace: 233 },
  { corral: 8, cierreHace: 8 },
  { corral: 8, cierreHace: 212 },
  { corral: 19, cierreHace: 12 },
  { corral: 19, cierreHace: 225 },
  { corral: 20, cierreHace: 33 },
  { corral: 20, cierreHace: 236 },
  { corral: 3, cierreHace: 60 },
  { corral: 4, cierreHace: 75 },
  { corral: 5, cierreHace: 90 },
  { corral: 6, cierreHace: 120 },
  { corral: 7, cierreHace: 150 },
  { corral: 2, cierreHace: 170 },
  { corral: 16, cierreHace: 185 },
  { corral: 17, cierreHace: 205 },
  { corral: 18, cierreHace: 215 },
  { corral: 9, cierreHace: 45 },
  { corral: 10, cierreHace: 100 },
  { corral: 11, cierreHace: 130 },
  { corral: 12, cierreHace: 160 },
  { corral: 13, cierreHace: 190 },
  { corral: 14, cierreHace: 230 },
  { corral: 21, cierreHace: 55 },
  { corral: 22, cierreHace: 140 },
  { corral: 23, cierreHace: 200 },
];

/** Día del reimplante: el de la captura, 49. Los cerrados varían entre 45 y 55. */
const DIA_DE_REIMPLANTE = 49;

/** Cada cuántos días se pesa un lote de rutina. */
const CADA_CUANTO_SE_PESA = 28;

/** Quien cerró los ciclos sembrados: el director general. */
const USUARIO_DE_CIERRE = "usr-001";

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00-06:00`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** Kilos con un decimal. */
function kilos(valor: number): number {
  return Math.round(valor * 10) / 10;
}

/** Un factor entre `1 − ancho` y `1 + ancho`. */
function ruido(prng: Prng, ancho: number): number {
  return 1 + (prng.siguiente() * 2 - 1) * ancho;
}

/** Todo lo de ganadería, a partir de la fecha de siembra. */
interface MundoGanadero {
  proveedores: ProveedorDeGanado[];
  corrales: Corral[];
  ciclos: CicloDeEngorda[];
  pesajes: Pesaje[];
  consumos: ConsumoDiario[];
  listas: ListaDePrecio[];
}

function sembrarProveedores(hoy: FechaISO): ProveedorDeGanado[] {
  return PROVEEDORES.map((p, i) => ({
    id: idDe("pga", i),
    creadoEn: momento(sumarDias(hoy, -500)),
    actualizadoEn: momento(sumarDias(hoy, -500)),
    nombre: p.nombre,
    zona: p.zona,
    activo: true,
  }));
}

function sembrarCorrales(hoy: FechaISO): Corral[] {
  const prng = crearPrng(semillaDeTexto("ganaderia.corrales"));
  const corrales: Corral[] = [];
  for (const { sucursalId, cuantos, serie, letra } of CORRALES_POR_SUCURSAL) {
    for (let i = 1; i <= cuantos; i += 1) {
      corrales.push({
        id: idDe("crl", corrales.length),
        sucursalId,
        creadoEn: momento(sumarDias(hoy, -500)),
        actualizadoEn: momento(sumarDias(hoy, -500)),
        clave: `${serie + i}-${letra}`,
        capacidad: prng.entero(18, 22) * 10,
        responsableDeTurno: RESPONSABLES[corrales.length % RESPONSABLES.length],
      });
    }
  }
  return corrales;
}

function sembrarListas(hoy: FechaISO): ListaDePrecio[] {
  const prng = crearPrng(semillaDeTexto("ganaderia.listas"));
  const lunes = lunesDeSemana(hoy);
  const listas: Omit<ListaDePrecio, "id">[] = [];
  for (let k = SEMANAS_DE_LISTA - 1; k >= 0; k -= 1) {
    const semana = sumarDias(lunes, -7 * k);
    const base = { creadoEn: momento(semana), actualizadoEn: momento(semana), semana };
    for (const zona of ZONAS) {
      for (const clase of CLASES) {
        const alza = zona === "NORTE" && clase === "B" ? ALZA_DE_COMPRA_NORTE_B : 1;
        const factor = k === 0 ? alza : ruido(prng, 0.005);
        listas.push({
          ...base,
          tipo: "COMPRA",
          zona,
          clase,
          precioPorKilo: redondearCentavos(COMPRA_BASE[zona][clase] * factor),
        });
      }
    }
    for (const clase of CLASES) {
      const factor = k === 0 ? 1 : ruido(prng, 0.01);
      listas.push({
        ...base,
        tipo: "VENTA",
        clase,
        precioPorKilo: redondearCentavos(VENTA_BASE[clase] * factor),
      });
    }
    const factorMaiz = k === 0 ? BAJA_DE_MAIZ : ruido(prng, 0.01);
    listas.push({
      ...base,
      tipo: "MAIZ",
      precioPorKilo: redondearCentavos(MAIZ_BASE * factorMaiz),
    });
  }
  return listas.map((lista, i) => ({ ...lista, id: idDe("lpr", i) }));
}

/** Un pesaje por sembrar, antes de ligarlo a su ciclo. */
interface PesajePorSembrar {
  dia: number;
  pesoPromedio: number;
  tipo: Pesaje["tipo"];
}

/** Lo que se siembra de un ciclo antes de numerarlo. */
interface CicloPorSembrar {
  ciclo: Omit<CicloDeEngorda, "id" | "folio">;
  pesajes: PesajePorSembrar[];
  consumos: { fecha: FechaISO; kgPorCabeza: number }[];
}

function pesosDeEntrada(pesoOrigen: number, merma: number, ganaAlReposo?: number) {
  const pesoJaula = kilos(pesoOrigen * (1 - merma));
  return {
    pesoJaula,
    pesoTrabajo: ganaAlReposo === undefined ? undefined : kilos(pesoJaula + ganaAlReposo),
  };
}

function cambiosDe(
  inicio: FechaISO,
  responsable: string,
  desarrollo?: number,
  finalizacion?: number,
): CambioDeFase[] {
  const cambios: CambioDeFase[] = [];
  if (desarrollo !== undefined) {
    cambios.push({
      fase: "DESARROLLO",
      fecha: sumarDias(inicio, desarrollo),
      responsable,
    });
  }
  if (finalizacion !== undefined) {
    cambios.push({
      fase: "FINALIZACION",
      fecha: sumarDias(inicio, finalizacion),
      responsable,
    });
  }
  return cambios;
}

/** Pesajes de un abierto: ingreso, rutina cada 28 días y el reimplante en el 49, hasta hoy. */
function pesajesDeAbierto(
  edad: number,
  inicial: number,
  gdp: number,
): PesajePorSembrar[] {
  const pesajes: PesajePorSembrar[] = [
    { dia: 0, pesoPromedio: inicial, tipo: "INGRESO" },
  ];
  const dias = new Set<number>();
  for (let dia = CADA_CUANTO_SE_PESA; dia <= edad; dia += CADA_CUANTO_SE_PESA)
    dias.add(dia);
  if (edad >= DIA_DE_REIMPLANTE) dias.add(DIA_DE_REIMPLANTE);
  for (const dia of [...dias].sort((a, b) => a - b)) {
    pesajes.push({
      dia,
      pesoPromedio: kilos(inicial + gdp * dia),
      tipo: dia === DIA_DE_REIMPLANTE ? "REIMPLANTE" : "RUTINA",
    });
  }
  return pesajes;
}

/**
 * Bitácora de consumo de un abierto: de `hoy − (VENTANA_DE_CONSUMO − 1)` a
 * ayer, sin bajar de su inicio; hoy queda libre para registrarlo.
 */
function consumosDeAbierto(
  demo: CicloAbiertoDemo,
  inicio: FechaISO,
  hoy: FechaISO,
  prng: Prng,
): CicloPorSembrar["consumos"] {
  const consumos: CicloPorSembrar["consumos"] = [];
  for (let hace = VENTANA_DE_CONSUMO - 1; hace >= 1; hace -= 1) {
    const fecha = sumarDias(hoy, -hace);
    const variacion = ruido(prng, 0.05);
    if (fecha < inicio || demo.sinConsumo?.includes(hace)) continue;
    const normal = CONSUMO_NORMAL_POR_FASE[faseEsperada(diasEntre(inicio, fecha))];
    consumos.push({
      fecha,
      kgPorCabeza: demo.atipicos?.includes(hace)
        ? CONSUMO_ATIPICO
        : kilos(normal * variacion),
    });
  }
  return consumos;
}

function abiertoPorSembrar(
  demo: CicloAbiertoDemo,
  hoy: FechaISO,
  corrales: readonly Corral[],
  proveedores: readonly ProveedorDeGanado[],
  prng: Prng,
): CicloPorSembrar {
  const corral = corrales[demo.corral];
  const proveedor = proveedores[demo.proveedor];
  const inicio = sumarDias(hoy, -demo.edad);
  const clase = CLASE_POR_ZONA[proveedor.zona];
  const entrada = pesosDeEntrada(demo.pesoOrigen, demo.merma, demo.ganaAlReposo);
  const gdp = PARAMETROS_POR_CLASE[clase].gdpEsperada * demo.factorGdp;
  return {
    ciclo: {
      sucursalId: corral.sucursalId,
      creadoEn: momento(inicio),
      actualizadoEn: momento(inicio),
      corralId: corral.id,
      proveedorId: proveedor.id,
      zona: proveedor.zona,
      clase,
      cabezas: demo.cabezas,
      inicio,
      diasDelCiclo: DIAS_DEL_CICLO_ESTANDAR,
      pesoOrigen: demo.pesoOrigen,
      ...entrada,
      precioCompraPorKilo: demo.precioCompra,
      horasEnRuta: demo.horasEnRuta,
      idsDuplicados: demo.idsDuplicados ?? 0,
      notaIdsDuplicados: demo.notaIdsDuplicados,
      remisionRecibida: demo.sinRemision === undefined,
      cambiosDeFase: cambiosDe(
        inicio,
        corral.responsableDeTurno,
        demo.desarrollo,
        demo.finalizacion,
      ),
      estado: "ABIERTO",
    },
    pesajes: pesajesDeAbierto(demo.edad, pesoInicial(entrada), gdp),
    consumos: consumosDeAbierto(demo, inicio, hoy, prng),
  };
}

/**
 * Un cerrado: su peso final queda a no más de 2 % del original, sus cabezas
 * en rastro son las del ciclo o hasta 2 % menos, y su margen real se calcula
 * con `margenProyectado` sobre los datos de su cierre.
 */
function cerradoPorSembrar(
  definicion: (typeof CERRADOS)[number],
  hoy: FechaISO,
  corrales: readonly Corral[],
  proveedores: readonly ProveedorDeGanado[],
  listas: readonly ListaDePrecio[],
  prng: Prng,
): CicloPorSembrar {
  const corral = corrales[definicion.corral];
  const proveedor = proveedores[prng.entero(0, proveedores.length - 1)];
  const clase = CLASE_POR_ZONA[proveedor.zona];
  const fechaDeCierre = sumarDias(hoy, -definicion.cierreHace);
  const inicio = sumarDias(fechaDeCierre, -DIAS_DEL_CICLO_ESTANDAR);
  const cabezas = Math.min(corral.capacidad, prng.entero(10, 18) * 10);
  const pesoOrigen = prng.entero(305, 325);
  const entrada = pesosDeEntrada(
    pesoOrigen,
    0.05 + prng.siguiente() * 0.04,
    prng.entero(2, 4),
  );
  const precioCompra = redondearCentavos(
    COMPRA_BASE[proveedor.zona][clase] * ruido(prng, 0.02),
  );
  const horasEnRuta = prng.entero(6, 14);
  const desarrollo = DIAS_DE_ADAPTACION + prng.entero(0, 2);
  const finalizacion = desarrollo + DIAS_DE_DESARROLLO + prng.entero(0, 2);
  const diaDeReimplante = prng.entero(45, 55);
  const inicial = pesoInicial(entrada);
  const gdp = PARAMETROS_POR_CLASE[clase].gdpEsperada;
  const pesoDeReimplante = kilos((inicial + gdp * diaDeReimplante) * ruido(prng, 0.04));
  const pesoFinal = kilos((inicial + gdp * DIAS_DEL_CICLO_ESTANDAR) * ruido(prng, 0.02));
  const cabezasEnRastro = cabezas - prng.entero(0, Math.floor(cabezas * 0.02));
  const ventaSinLista = redondearCentavos(VENTA_BASE[clase] * ruido(prng, 0.02));
  const precioVenta =
    precioVigente(listas, { tipo: "VENTA", clase }, fechaDeCierre) ?? ventaSinLista;
  const { margen } = margenProyectado({
    cabezas,
    cabezasVendidas: cabezasEnRastro,
    pesoFinal,
    precioVenta,
    pesoOrigen,
    precioCompra,
    consumoPorCabezaDia: consumoNormalPonderado(DIAS_DEL_CICLO_ESTANDAR),
    dias: DIAS_DEL_CICLO_ESTANDAR,
    costoRacion: costoDeRacion(maizDelCierre(listas, fechaDeCierre)),
  });
  return {
    ciclo: {
      sucursalId: corral.sucursalId,
      creadoEn: momento(inicio),
      actualizadoEn: momento(fechaDeCierre),
      corralId: corral.id,
      proveedorId: proveedor.id,
      zona: proveedor.zona,
      clase,
      cabezas,
      inicio,
      diasDelCiclo: DIAS_DEL_CICLO_ESTANDAR,
      pesoOrigen,
      ...entrada,
      precioCompraPorKilo: precioCompra,
      horasEnRuta,
      idsDuplicados: 0,
      remisionRecibida: true,
      cambiosDeFase: cambiosDe(
        inicio,
        corral.responsableDeTurno,
        desarrollo,
        finalizacion,
      ),
      estado: "CERRADO",
      cierre: {
        fecha: fechaDeCierre,
        cabezasEnRastro,
        pesoFinal,
        precioVentaPorKilo: precioVenta,
        margenReal: margen,
        usuarioId: USUARIO_DE_CIERRE,
      },
    },
    pesajes: [
      { dia: 0, pesoPromedio: inicial, tipo: "INGRESO" },
      { dia: diaDeReimplante, pesoPromedio: pesoDeReimplante, tipo: "REIMPLANTE" },
      { dia: DIAS_DEL_CICLO_ESTANDAR, pesoPromedio: pesoFinal, tipo: "SALIDA" },
    ],
    consumos: [],
  };
}

function construirMundo(hoy: FechaISO): MundoGanadero {
  const proveedores = sembrarProveedores(hoy);
  const corrales = sembrarCorrales(hoy);
  const listas = sembrarListas(hoy);
  const prng = crearPrng(semillaDeTexto("ganaderia.ciclos"));
  const porSembrar = [
    ...ABIERTOS.map((demo) => abiertoPorSembrar(demo, hoy, corrales, proveedores, prng)),
    ...CERRADOS.map((def) =>
      cerradoPorSembrar(def, hoy, corrales, proveedores, listas, prng),
    ),
  ].sort((a, b) =>
    a.ciclo.inicio < b.ciclo.inicio ? -1 : a.ciclo.inicio > b.ciclo.inicio ? 1 : 0,
  );

  const ciclos: CicloDeEngorda[] = [];
  const pesajes: Pesaje[] = [];
  const consumos: ConsumoDiario[] = [];
  for (const { ciclo, pesajes: susPesajes, consumos: susConsumos } of porSembrar) {
    const numerado: CicloDeEngorda = {
      ...ciclo,
      id: idDe("cic", ciclos.length),
      folio: siguienteFolio(
        "C",
        ciclos.map((c) => c.folio),
        anioDe(ciclo.inicio),
      ),
    };
    ciclos.push(numerado);
    for (const pesaje of susPesajes) {
      const fecha = sumarDias(ciclo.inicio, pesaje.dia);
      pesajes.push({
        ...pesaje,
        id: idDe("psj", pesajes.length),
        sucursalId: ciclo.sucursalId,
        creadoEn: momento(fecha),
        actualizadoEn: momento(fecha),
        cicloId: numerado.id,
        fecha,
      });
    }
    for (const consumo of susConsumos) {
      consumos.push({
        ...consumo,
        id: idDe("cdi", consumos.length),
        sucursalId: ciclo.sucursalId,
        creadoEn: momento(consumo.fecha),
        actualizadoEn: momento(consumo.fecha),
        cicloId: numerado.id,
      });
    }
  }
  return { proveedores, corrales, ciclos, pesajes, consumos, listas };
}

export function semillaProveedoresDeGanado(hoy: FechaISO): ProveedorDeGanado[] {
  return sembrarProveedores(hoy);
}

export function semillaCorrales(hoy: FechaISO): Corral[] {
  return sembrarCorrales(hoy);
}

export function semillaListasDePrecio(hoy: FechaISO): ListaDePrecio[] {
  return sembrarListas(hoy);
}

export function semillaCiclos(hoy: FechaISO): CicloDeEngorda[] {
  return construirMundo(hoy).ciclos;
}

export function semillaPesajes(hoy: FechaISO): Pesaje[] {
  return construirMundo(hoy).pesajes;
}

export function semillaConsumos(hoy: FechaISO): ConsumoDiario[] {
  return construirMundo(hoy).consumos;
}
