import { semillaClientes } from "@/modulos/catalogos";
import { semillaPedidos, type Pedido } from "@/modulos/ventas";
import { anioDe, inicioDeMes, sumarDiasHabiles, sumarMeses } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import type { Coordenadas } from "@/nucleo/geo";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import { pedidosPorRepartir } from "../dominio/candidatos";
import { sumarMinutos } from "../dominio/horario";
import { horariosDeRuta, ordenarParadas } from "../dominio/rutas";
import { PARAMETROS_DE_TRASLADO_POR_OMISION } from "../dominio/traslados";
import type {
  EstadoParada,
  EstadoRuta,
  HoraDelDia,
  ParadaDeRuta,
  ParametrosDeTraslado,
  RutaDeReparto,
  TipoDeRuta,
  UnidadDeReparto,
} from "../dominio/tipos";
import { IDS_UNIDADES_DEMO, OPERADOR_DEMO_ID, SALIDA_DE_VISITAS } from "./demo";
import { coordenadasDeCliente, ubicacionDeSucursal } from "./ubicacion";

/*
 * Semillas de logística (decisiones 19 y 23). Todas las fechas salen de `hoy`,
 * la fecha de siembra: las rutas «del día» son las del día en que se sembró.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

function momento(fecha: FechaISO): string {
  return `${fecha}T08:00:00`;
}

/** Valores iniciales de la ruta del día: los de `PARAMETROS_DE_TRASLADO_POR_OMISION`. */
export function semillaParametrosDeTraslado(hoy: FechaISO): ParametrosDeTraslado[] {
  return [
    {
      id: "ptr-0001",
      ...PARAMETROS_DE_TRASLADO_POR_OMISION,
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    },
  ];
}

const UNIDADES: readonly Omit<UnidadDeReparto, "id" | "creadoEn" | "actualizadoEn">[] = [
  {
    sucursalId: MATRIZ,
    clave: "U-03",
    descripcion: "Camioneta de 3.5 t",
    placa: "RN-4821-A",
  },
  { sucursalId: MATRIZ, clave: "U-05", descripcion: "Camión rabón", placa: "RN-5307-B" },
  {
    sucursalId: MATRIZ,
    clave: "U-07",
    descripcion: "Camioneta de 1.5 t",
    placa: "RN-6194-C",
  },
  { sucursalId: MATRIZ, clave: "U-11", descripcion: "Camión torton", placa: "RN-7752-D" },
  {
    sucursalId: GUADALAJARA,
    clave: "U-02",
    descripcion: "Camioneta de 3.5 t",
    placa: "JL-2215-A",
  },
  {
    sucursalId: GUADALAJARA,
    clave: "U-04",
    descripcion: "Camión rabón",
    placa: "JL-3368-B",
  },
];

export function semillaUnidades(hoy: FechaISO): UnidadDeReparto[] {
  return UNIDADES.map((u, i) => ({
    ...u,
    id: IDS_UNIDADES_DEMO[i],
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}

/** Una ruta antes de tomar id y folio. */
type RutaSinFolio = Omit<RutaDeReparto, "id" | "folio" | "creadoEn" | "actualizadoEn">;

/** Una parada por sembrar: a quién, por qué y cómo quedó. */
interface ParadaPorSembrar {
  id: string;
  clienteId: string;
  pedidoId?: string;
  motivo: string;
}

/** Cómo quedó cada parada y cuántos minutos tarde llegó (contra su horario planeado). */
interface Resultado {
  estado: EstadoParada;
  retraso?: number;
  motivoDeCierre?: string;
}

/** Paradas que se ordenan juntas, con cómo quedó cada una en ese orden. */
interface TramoPorSembrar {
  paradas: readonly ParadaPorSembrar[];
  resultados: (cuantas: number) => readonly Resultado[];
}

/**
 * Arma una ruta con sus paradas por tramos: cada tramo va en orden de
 * cercanía desde donde terminó el anterior (el primero, desde la sucursal),
 * así las paradas ya resueltas quedan antes que las que faltan. Las paradas
 * con resultado llevan su llegada real contra el horario planeado.
 */
function armarRuta(entrada: {
  tipo: TipoDeRuta;
  sucursalId: string;
  fecha: FechaISO;
  nombre: string;
  estado: EstadoRuta;
  salida: HoraDelDia;
  salidaReal?: HoraDelDia;
  operadorId?: string;
  unidadId?: string;
  sinSenal?: boolean;
  tramos: readonly TramoPorSembrar[];
}): RutaSinFolio {
  const base = ubicacionDeSucursal(entrada.sucursalId);
  let desde = base;
  const ordenadas: (ParadaPorSembrar & {
    coordenadas: Coordenadas;
    resultado: Resultado;
  })[] = [];
  for (const tramo of entrada.tramos) {
    const enOrden = ordenarParadas(
      desde,
      tramo.paradas.map((p) => ({
        ...p,
        coordenadas: coordenadasDeCliente(p.clienteId, entrada.sucursalId),
      })),
    );
    const resultados = tramo.resultados(enOrden.length);
    enOrden.forEach((p, i) =>
      ordenadas.push({ ...p, resultado: resultados[i] ?? { estado: "PENDIENTE" } }),
    );
    desde = enOrden.at(-1)?.coordenadas ?? desde;
  }
  const llegadas = horariosDeRuta(entrada.salida, base, ordenadas);
  const paradas: ParadaDeRuta[] = ordenadas.map((p, i) => {
    const { resultado } = p;
    const parada: ParadaDeRuta = {
      id: `p-${i + 1}`,
      orden: i + 1,
      clienteId: p.clienteId,
      motivo: p.motivo,
      estado: resultado.estado,
    };
    if (p.pedidoId) parada.pedidoId = p.pedidoId;
    if (resultado.retraso !== undefined) {
      parada.llegadaReal = sumarMinutos(llegadas[i], resultado.retraso);
    }
    if (resultado.motivoDeCierre) parada.motivoDeCierre = resultado.motivoDeCierre;
    return parada;
  });
  const ruta: RutaSinFolio = {
    tipo: entrada.tipo,
    sucursalId: entrada.sucursalId,
    fecha: entrada.fecha,
    nombre: entrada.nombre,
    estado: entrada.estado,
    salida: entrada.salida,
    paradas,
  };
  if (entrada.salidaReal) ruta.salidaReal = entrada.salidaReal;
  if (entrada.operadorId) ruta.operadorId = entrada.operadorId;
  if (entrada.unidadId) ruta.unidadId = entrada.unidadId;
  if (entrada.sinSenal) ruta.sinSenal = true;
  return ruta;
}

function paradaDePedido(pedido: Pedido): ParadaPorSembrar {
  return {
    id: pedido.id,
    clienteId: pedido.clienteId,
    pedidoId: pedido.id,
    motivo: `Entrega del pedido ${pedido.folio}`,
  };
}

/**
 * Los pedidos facturados de la sucursal con entrega hasta hoy, del más
 * reciente al más viejo: los que las rutas de hoy ya entregaron. Una parada
 * sembrada como entregada lleva un pedido facturado, como deja la app de
 * campo al marcar una entrega (decisión 7 del sub-plan 11b).
 */
function pedidosEntregables(
  pedidos: readonly Pedido[],
  sucursalId: string,
  hoy: FechaISO,
): Pedido[] {
  return pedidos
    .filter(
      (p) =>
        p.sucursalId === sucursalId &&
        p.estado === "FACTURADO" &&
        p.fechaEntrega !== undefined &&
        p.fechaEntrega <= hoy,
    )
    .sort(
      (a, b) =>
        (b.fechaEntrega ?? "").localeCompare(a.fechaEntrega ?? "") ||
        b.folio.localeCompare(a.folio),
    );
}

const MOTIVOS_DE_VISITA: readonly string[] = [
  "Visita de seguimiento",
  "Presentar cotización",
  "Revisar pedido pendiente",
  "Cobranza de factura",
  "Levantar pedido de recompra",
];

/** `n` resultados iguales seguidos de pendientes. */
function primeras(
  n: number,
  resultado: (i: number) => Resultado,
): (cuantas: number) => Resultado[] {
  return (cuantas) =>
    Array.from({ length: cuantas }, (_, i) =>
      i < n ? resultado(i) : { estado: "PENDIENTE" },
    );
}

/** Todas las paradas del tramo con el mismo resultado. */
function todas(resultado: (i: number) => Resultado): (cuantas: number) => Resultado[] {
  return (cuantas) => Array.from({ length: cuantas }, (_, i) => resultado(i));
}

/** Cuántas paradas vencidas lleva cada unidad de la Matriz: U-07 dos, U-11 una y U-05 el resto. */
const VENCIDOS_DE_U07 = 2;
const VENCIDOS_DE_U11 = 1;

/**
 * Entrega sembrada: el pedido facturado y cuántos minutos tarde llegó. Sin
 * pedido facturado el tramo queda vacío.
 */
function entregada(pedido: Pedido | undefined, retraso: number): TramoPorSembrar {
  return {
    paradas: pedido ? [paradaDePedido(pedido)] : [],
    resultados: todas(() => ({ estado: "ENTREGADA", retraso })),
  };
}

/**
 * Rutas de reparto de hoy. Las paradas ya entregadas van primero y llevan
 * pedidos facturados (`pedidosEntregables`); las que faltan, los pedidos por
 * repartir de la sucursal. En la Matriz, U-03 (la del operador de la demo)
 * lleva los que aún no vencen, entregas comprometidas con el cliente; los
 * vencidos se reparten entre U-07, U-11 y U-05.
 */
function rutasDeRepartoDeHoy(hoy: FechaISO): RutaSinFolio[] {
  const pedidos = semillaPedidos(hoy);
  const porRepartir = (sucursalId: string) =>
    pedidosPorRepartir(
      pedidos.filter((p) => p.sucursalId === sucursalId),
      [],
      hoy,
    );
  const [u03, u05, u07, u11, u02] = IDS_UNIDADES_DEMO;
  const deMatriz = porRepartir(MATRIZ);
  const aTiempo = deMatriz.filter(
    (p) => p.fechaEntrega !== undefined && p.fechaEntrega >= hoy,
  );
  const vencidos = deMatriz.filter((p) => !aTiempo.includes(p));
  const deU07 = vencidos.slice(0, VENCIDOS_DE_U07);
  const deU11 = vencidos.slice(VENCIDOS_DE_U07, VENCIDOS_DE_U07 + VENCIDOS_DE_U11);
  const deU05 = vencidos.slice(VENCIDOS_DE_U07 + VENCIDOS_DE_U11);
  // Una entrega hecha por cada unidad que ya salió, del pedido facturado más reciente al más viejo.
  const [entregaU03, entregaU07, entregaU11] = pedidosEntregables(pedidos, MATRIZ, hoy);
  const [entregaU02] = pedidosEntregables(pedidos, GUADALAJARA, hoy);

  const rutas: RutaSinFolio[] = [];
  const reparto = (
    unidadId: string,
    clave: string,
    sucursalId: string,
    datos: Pick<RutaSinFolio, "estado" | "salida" | "salidaReal" | "operadorId"> & {
      tramos: readonly TramoPorSembrar[];
    },
  ) => {
    if (datos.tramos.every((t) => t.paradas.length === 0)) return;
    rutas.push(
      armarRuta({
        tipo: "REPARTO",
        sucursalId,
        fecha: hoy,
        nombre: `Reparto ${clave}`,
        unidadId,
        ...datos,
      }),
    );
  };

  // U-03 en riesgo: su primera parada se entregó 25 minutos tarde y le faltan las demás.
  reparto(u03, "U-03", MATRIZ, {
    estado: "EN_CURSO",
    salida: "08:30",
    salidaReal: "08:35",
    operadorId: OPERADOR_DEMO_ID,
    tramos: [
      entregada(entregaU03, 25),
      { paradas: aTiempo.map(paradaDePedido), resultados: () => [] },
    ],
  });
  // U-07 entregando: una entregada a tiempo y la siguiente en el lugar.
  reparto(u07, "U-07", MATRIZ, {
    estado: "EN_CURSO",
    salida: "09:00",
    salidaReal: "09:04",
    tramos: [
      entregada(entregaU07, 4),
      {
        paradas: deU07.map(paradaDePedido),
        resultados: primeras(1, () => ({ estado: "EN_CURSO", retraso: 6 })),
      },
    ],
  });
  // U-11 regresando: todas resueltas, la última sin entregar, y la ruta sin cerrar.
  reparto(u11, "U-11", MATRIZ, {
    estado: "EN_CURSO",
    salida: "08:00",
    salidaReal: "08:02",
    tramos: [
      entregada(entregaU11, 2),
      {
        paradas: deU11.map(paradaDePedido),
        resultados: todas(() => ({
          estado: "NO_ENTREGADA",
          retraso: 5,
          motivoDeCierre: "El cliente no estaba: reprogramar.",
        })),
      },
    ],
  });
  // U-05 cargando en patio.
  reparto(u05, "U-05", MATRIZ, {
    estado: "PROGRAMADA",
    salida: "12:10",
    tramos: [{ paradas: deU05.map(paradaDePedido), resultados: () => [] }],
  });
  // Guadalajara: una ruta en curso, a tiempo.
  reparto(u02, "U-02", GUADALAJARA, {
    estado: "EN_CURSO",
    salida: "09:00",
    salidaReal: "09:03",
    tramos: [
      entregada(entregaU02, 3),
      { paradas: porRepartir(GUADALAJARA).map(paradaDePedido), resultados: () => [] },
    ],
  });
  return rutas;
}

/** Clientes activos de cada vendedor, por id. */
function clientesActivosPorVendedor(hoy: FechaISO): Map<string, string[]> {
  const porVendedor = new Map<string, string[]>();
  for (const cliente of semillaClientes(hoy)) {
    if (!cliente.activo || !cliente.vendedorId) continue;
    porVendedor.set(cliente.vendedorId, [
      ...(porVendedor.get(cliente.vendedorId) ?? []),
      cliente.id,
    ]);
  }
  for (const ids of porVendedor.values()) ids.sort();
  return porVendedor;
}

/** `cuantas` clientes activos del vendedor, barajados de forma estable por `clave`. */
function paradasDeVisita(
  activos: readonly string[],
  vendedorId: string,
  clave: string,
  cuantas: number,
): ParadaPorSembrar[] {
  const prng = crearPrng(semillaDeTexto(`logistica:${vendedorId}:${clave}`));
  return prng
    .barajar(activos)
    .slice(0, cuantas)
    .map((clienteId) => ({
      id: clienteId,
      clienteId,
      motivo: prng.elegir(MOTIVOS_DE_VISITA),
    }));
}

/** Vendedores con historia de visitas: dos de la Matriz y uno de Guadalajara. */
const VENDEDORES_CON_HISTORIA: readonly string[] = ["usr-010", "usr-011", "usr-012"];

/**
 * Visitas de los vendedores: la historia del mes anterior completo y del mes
 * en curso (una ruta completada por día hábil anterior a hoy) y las de hoy.
 * Cada ruta va en la sucursal de su vendedor, para que el costo de traslados
 * por sucursal del mes anterior tenga datos en las dos.
 */
function rutasDeVisitas(hoy: FechaISO): RutaSinFolio[] {
  const usuarios = new Map(semillaUsuarios(hoy).map((u) => [u.id, u]));
  const usuarioDe = (vendedorId: string) => {
    const usuario = usuarios.get(vendedorId);
    if (!usuario) throw new Error(`La semilla de usuarios no trae a ${vendedorId}.`);
    return usuario;
  };
  const activos = clientesActivosPorVendedor(hoy);
  const activosDe = (vendedorId: string) => activos.get(vendedorId) ?? [];
  const visitas = (
    vendedorId: string,
    fecha: FechaISO,
    paradas: readonly ParadaPorSembrar[],
    {
      resultados,
      ...datos
    }: Pick<RutaSinFolio, "estado" | "salidaReal" | "sinSenal"> & {
      resultados: (cuantas: number) => readonly Resultado[];
    },
  ) =>
    armarRuta({
      tipo: "VISITAS",
      sucursalId: usuarioDe(vendedorId).sucursalId,
      fecha,
      nombre: `Visitas de ${usuarioDe(vendedorId).nombre}`,
      salida: SALIDA_DE_VISITAS,
      operadorId: vendedorId,
      tramos: [{ paradas, resultados }],
      ...datos,
    });
  const visitada = (i: number): Resultado => ({
    estado: "VISITADA",
    retraso: (i * 3) % 7,
  });

  const rutas: RutaSinFolio[] = [];
  // Historia: una ruta completada por cada día hábil anterior a hoy, desde el
  // primer día del mes anterior.
  const desde = inicioDeMes(sumarMeses(hoy, -1));
  for (const vendedorId of VENDEDORES_CON_HISTORIA) {
    for (
      let fecha = sumarDiasHabiles(hoy, -1);
      fecha >= desde;
      fecha = sumarDiasHabiles(fecha, -1)
    ) {
      const cuantas = 5 + (semillaDeTexto(`${vendedorId}:${fecha}`) % 4);
      rutas.push(
        visitas(
          vendedorId,
          fecha,
          paradasDeVisita(activosDe(vendedorId), vendedorId, fecha, cuantas),
          {
            estado: "COMPLETADA",
            salidaReal: "09:05",
            resultados: (n) => Array.from({ length: n }, (_, i) => visitada(i)),
          },
        ),
      );
    }
  }
  // Hoy: verde (7 de 9), ámbar (5 de 9) y roja sin señal (2 de 6).
  const deHoy: readonly [string, number, number, boolean][] = [
    ["usr-010", 9, 7, false],
    ["usr-011", 9, 5, false],
    ["usr-009", 6, 2, true],
  ];
  for (const [vendedorId, cuantas, hechas, sinSenal] of deHoy) {
    rutas.push(
      visitas(
        vendedorId,
        hoy,
        paradasDeVisita(activosDe(vendedorId), vendedorId, hoy, cuantas),
        {
          estado: "EN_CURSO",
          salidaReal: "09:04",
          sinSenal,
          resultados: primeras(hechas, visitada),
        },
      ),
    );
  }
  return rutas;
}

/**
 * Rutas de la demo: las del día (reparto y visitas) y la historia de visitas
 * del mes anterior y del en curso, con id y folio consecutivos por fecha.
 */
export function semillaRutas(hoy: FechaISO): RutaDeReparto[] {
  const porFecha = [...rutasDeVisitas(hoy), ...rutasDeRepartoDeHoy(hoy)].sort((a, b) =>
    a.fecha.localeCompare(b.fecha),
  );
  const folios: string[] = [];
  return porFecha.map((ruta, i) => {
    const folio = siguienteFolio("RUT", folios, anioDe(ruta.fecha));
    folios.push(folio);
    return {
      ...ruta,
      id: `rut-${String(i + 1).padStart(4, "0")}`,
      folio,
      creadoEn: momento(ruta.fecha),
      actualizadoEn: momento(ruta.fecha),
    };
  });
}
