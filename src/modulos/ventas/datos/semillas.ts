import {
  semillaClientes,
  semillaProductos,
  type Cliente,
  type Producto,
} from "@/modulos/catalogos";
import { semillaCuentasPorCobrar, type CuentaPorCobrar } from "@/modulos/finanzas";
import { redondearCentavos, TASA_IVA } from "@/nucleo/dinero";
import { diasEntre, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import {
  IDS_SUCURSALES_DEMO,
  IDS_VENDEDORES_DEMO,
  semillaUsuarios,
} from "@/nucleo/sesion/semilla";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { semillaDeTexto, totalesDeDocumento, uuidDeFactura } from "../dominio/documentos";
import { anioDe } from "../dominio/reportes";
import type {
  ActividadProspecto,
  Cotizacion,
  CotizacionSolicitud,
  EstadoCotizacion,
  EtapaProspecto,
  FacturaVenta,
  LineaCotizacionSolicitud,
  MetaVendedor,
  OrigenProspecto,
  PartidaSolicitud,
  PartidaVenta,
  Pedido,
  Prospecto,
  SolicitudCotizacion,
  TipoActividad,
  VentaHistorica,
} from "../dominio/tipos";

/*
 * Semillas de ventas (decisiones 8, 9 y 11). Puras y deterministas sobre la
 * fecha de siembra. Las facturas salen de las cuentas por cobrar que finanzas
 * siembra con origen FACTURA_VENTA: misma sucursal, cliente, folio, fecha e
 * importes, y el id igual al `origenId` de la cuenta.
 */

const SEMILLA_VENTAS = 50_505;
const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

const PEDIDOS_ABIERTOS = 20;
const PEDIDOS_DE_COTIZACION = 3;
const MESES_HISTORIAL = 24;
const CLIENTES_PRINCIPALES_POR_VENDEDOR = 2;

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function menorFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

/** Folios `<prefijo>-AAAA-NNNN` consecutivos por año, en orden de fecha. */
function asignarFolios<T extends { fecha: FechaISO; id: string; folio: string }>(
  prefijo: string,
  filas: T[],
): void {
  const asignados: string[] = [];
  for (const fila of [...filas].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id),
  )) {
    fila.folio = siguienteFolio(prefijo, asignados, anioDe(fila.fecha));
    asignados.push(fila.folio);
  }
}

/* ------------------------------------------------------------------ referencias */

interface Referencias {
  hoy: FechaISO;
  prng: Prng;
  usuarios: readonly Usuario[];
  sucursalDeUsuario: ReadonlyMap<string, string>;
  clientes: readonly Cliente[];
  clientesConVendedor: readonly Cliente[];
  productos: readonly Producto[];
}

function referencias(hoy: FechaISO): Referencias {
  const usuarios = semillaUsuarios(hoy);
  const clientes = semillaClientes(hoy);
  return {
    hoy,
    prng: crearPrng(SEMILLA_VENTAS),
    usuarios,
    sucursalDeUsuario: new Map(usuarios.map((u) => [u.id, u.sucursalId])),
    clientes,
    clientesConVendedor: clientes.filter(
      (c) =>
        c.activo &&
        c.vendedorId !== undefined &&
        IDS_VENDEDORES_DEMO.includes(c.vendedorId),
    ),
    productos: semillaProductos(hoy).filter((p) => p.activo && p.moneda === "MXN"),
  };
}

function sucursalDe(ref: Referencias, vendedorId: string): string {
  return ref.sucursalDeUsuario.get(vendedorId) ?? MATRIZ;
}

/** El vendedor del cliente si es de la sucursal; si no, el primer vendedor activo de la sucursal. */
function vendedorParaCuenta(ref: Referencias, cuenta: CuentaPorCobrar): string {
  const cliente = ref.clientes.find((c) => c.id === cuenta.clienteId);
  if (
    cliente?.vendedorId &&
    ref.sucursalDeUsuario.get(cliente.vendedorId) === cuenta.sucursalId
  ) {
    return cliente.vendedorId;
  }
  const deSucursal = ref.usuarios
    .filter((u) => u.esVendedor && u.activo && u.sucursalId === cuenta.sucursalId)
    .sort((a, b) => a.id.localeCompare(b.id));
  return deSucursal[0]?.id ?? IDS_VENDEDORES_DEMO[0];
}

/** Partidas de productos del catálogo en MXN, con descuento ocasional. */
function partidasDeProductos(ref: Referencias, cuantas: number): PartidaVenta[] {
  const { prng } = ref;
  return prng
    .barajar(ref.productos)
    .slice(0, cuantas)
    .map((producto) => ({
      productoId: producto.id,
      descripcion: producto.descripcion,
      cantidad: producto.tipo === "SERVICIO" ? prng.entero(1, 6) : prng.entero(4, 60),
      unidad: producto.unidad,
      precioUnitario: producto.precioVenta,
      descuento: prng.prob(0.3) ? prng.elegir([5, 10]) : 0,
    }));
}

/* ------------------------------------------------------------------ facturas y pedidos */

/** Una o dos partidas sin descuento que suman exactamente el subtotal de la cuenta. */
function partidasQueSuman(prng: Prng, cuenta: CuentaPorCobrar): PartidaVenta[] {
  if (cuenta.subtotal < 1_000 || prng.prob(0.4)) {
    return [
      {
        descripcion: cuenta.descripcion,
        cantidad: 1,
        unidad: "LOTE",
        precioUnitario: cuenta.subtotal,
        descuento: 0,
      },
    ];
  }
  const flete = redondearCentavos(cuenta.subtotal * (prng.entero(3, 8) / 100));
  return [
    {
      descripcion: cuenta.descripcion,
      cantidad: 1,
      unidad: "LOTE",
      precioUnitario: redondearCentavos(cuenta.subtotal - flete),
      descuento: 0,
    },
    {
      descripcion: "Flete y maniobras de entrega",
      cantidad: 1,
      unidad: "SERVICIO",
      precioUnitario: flete,
      descuento: 0,
    },
  ];
}

interface FacturasYPedidos {
  facturas: FacturaVenta[];
  pedidos: Pedido[];
}

function facturasSembradas(ref: Referencias): FacturasYPedidos {
  const cuentas = semillaCuentasPorCobrar(ref.hoy)
    .filter(
      (cuenta) => cuenta.origen === "FACTURA_VENTA" && cuenta.origenId !== undefined,
    )
    .sort(
      (a, b) =>
        a.fechaEmision.localeCompare(b.fechaEmision) || a.folio.localeCompare(b.folio),
    );
  const facturas: FacturaVenta[] = [];
  const pedidos: Pedido[] = [];
  cuentas.forEach((cuenta, i) => {
    const facturaId = cuenta.origenId as string;
    const pedidoId = idDe("ped", i);
    const vendedorId = vendedorParaCuenta(ref, cuenta);
    const partidas = partidasQueSuman(ref.prng, cuenta);
    const totales = totalesDeDocumento(partidas, TASA_IVA);
    const creadoEn = momento(cuenta.fechaEmision);
    const comun = {
      sucursalId: cuenta.sucursalId,
      fecha: cuenta.fechaEmision,
      vendedorId,
      clienteId: cuenta.clienteId,
      partidas,
      tasaIva: TASA_IVA,
      ...totales,
      creadoEn,
      actualizadoEn: creadoEn,
    };
    facturas.push({
      ...comun,
      id: facturaId,
      serie: "A",
      folio: cuenta.folio,
      pedidoId,
      moneda: "MXN",
      uuid: uuidDeFactura(crearPrng(semillaDeTexto(cuenta.folio))),
      estado: cuenta.cancelada ? "CANCELADA" : "VIGENTE",
    });
    pedidos.push({
      ...comun,
      partidas: partidas.map((p) => ({ ...p })),
      id: pedidoId,
      folio: "",
      estado: cuenta.cancelada ? "ABIERTO" : "FACTURADO",
      ...(cuenta.cancelada ? {} : { facturaId }),
      fechaEntrega: cuenta.fechaEmision,
    });
  });
  return { facturas, pedidos };
}

function referenciaCliente(prng: Prng): { referenciaCliente?: string } {
  return prng.prob(0.7) ? { referenciaCliente: `OC-${prng.entero(10_000, 99_999)}` } : {};
}

function pedidosAbiertos(
  ref: Referencias,
  desdeIndice: number,
  aceptadas: readonly Cotizacion[],
): Pedido[] {
  const { prng, hoy } = ref;
  const pedidos: Pedido[] = [];
  for (let i = 0; i < PEDIDOS_ABIERTOS; i++) {
    const cotizacion = aceptadas[i];
    const conCotizacion =
      i < PEDIDOS_DE_COTIZACION && cotizacion?.clienteId !== undefined;
    const cliente = conCotizacion ? undefined : prng.elegir(ref.clientesConVendedor);
    const vendedorId = conCotizacion
      ? cotizacion.vendedorId
      : (cliente?.vendedorId as string);
    const fecha = conCotizacion
      ? menorFecha(hoy, sumarDias(cotizacion.fecha, prng.entero(2, 6)))
      : sumarDias(hoy, -prng.entero(0, 60));
    const partidas = conCotizacion
      ? cotizacion.partidas.map((p) => ({ ...p }))
      : partidasDeProductos(ref, prng.entero(1, 3));
    const creadoEn = momento(fecha, "12:00:00");
    pedidos.push({
      id: idDe("ped", desdeIndice + i),
      sucursalId: conCotizacion ? cotizacion.sucursalId : sucursalDe(ref, vendedorId),
      folio: "",
      fecha,
      vendedorId,
      clienteId: conCotizacion
        ? (cotizacion.clienteId as string)
        : (cliente as Cliente).id,
      ...(conCotizacion ? { cotizacionId: cotizacion.id } : {}),
      fechaEntrega: sumarDias(fecha, prng.entero(7, 30)),
      ...referenciaCliente(prng),
      partidas,
      tasaIva: TASA_IVA,
      ...totalesDeDocumento(partidas, TASA_IVA),
      estado: "ABIERTO",
      creadoEn,
      actualizadoEn: creadoEn,
    });
  }
  return pedidos;
}

/* ------------------------------------------------------------------ prospectos */

const EMPRESAS_PROSPECTO: readonly string[] = [
  "Inmobiliaria Sierra Alta",
  "Constructora Puerta del Sol",
  "Grupo Logístico Anáhuac",
  "Desarrollos Valle Escondido",
  "Naves Industriales del Bajío",
  "Hotelera Costa Esmeralda",
  "Clínica Santa Fe del Norte",
  "Colegio Montessori Linda Vista",
  "Agroindustrias La Huerta",
  "Plaza Comercial Las Torres",
  "Corporativo Fundidora",
  "Universidad Regional del Golfo",
  "Parque Industrial Escobedo",
  "Residencial Bosques de Ébano",
  "Distribuidora Ferretera Mitras",
  "Grupo Restaurantero El Fogón",
  "Centro de Distribución Apodaca",
  "Torre Médica Cumbres",
  "Club Deportivo Las Palmas",
  "Bodegas y Almacenes del Pacífico",
  "Vivienda Social Nuevo Amanecer",
  "Fraccionamiento Real de Minas",
  "Laboratorios Químicos Oriente",
  "Transportes Unidos de Jalisco",
  "Tienda de Autoservicio La Canasta",
  "Oficinas Corporativas Andares",
  "Planta Embotelladora del Norte",
  "Hospital General de Zapopan",
  "Escuela Técnica Industrial 12",
  "Centro Comercial Galerías Poniente",
];

const CONTACTOS: readonly string[] = [
  "Mariana Treviño",
  "Jorge Elizondo",
  "Paola Garza",
  "Ricardo Salinas Ortiz",
  "Fernanda Villarreal",
  "Héctor Cantú",
  "Lucía Ramírez",
  "Óscar Benavides",
  "Daniela Montemayor",
  "Arturo Leal",
];

const ORIGENES: readonly OrigenProspecto[] = [
  "REFERIDO",
  "SITIO_WEB",
  "LLAMADA",
  "EXPOSICION",
  "REDES",
  "CARTERA",
];

const TIPOS: readonly TipoActividad[] = [
  "LLAMADA",
  "CORREO",
  "VISITA",
  "WHATSAPP",
  "REUNION",
];

const NOTAS: Record<TipoActividad, readonly string[]> = {
  LLAMADA: [
    "Llamada de presentación.",
    "Confirmó interés; pide precios.",
    "Dar seguimiento la próxima semana.",
  ],
  CORREO: [
    "Envié catálogo y lista de precios.",
    "Mandé la propuesta por correo.",
    "Respondió con dudas sobre tiempos.",
  ],
  VISITA: ["Visita a la obra para levantar medidas.", "Recorrido con el residente."],
  WHATSAPP: ["Mensaje de seguimiento.", "Pidió fotos de producto."],
  REUNION: [
    "Reunión con compras para revisar alcance.",
    "Negociamos condiciones de pago.",
  ],
};

const MOTIVOS_PERDIDA: readonly string[] = [
  "Eligió a otro proveedor por precio.",
  "El proyecto se pospuso.",
  "No hubo presupuesto este año.",
  "Tiempo de entrega fuera de su plan.",
];

/** Etapa de cada uno de los 30 prospectos: 6, 6, 5, 4, 5 y 4. */
const REPARTO_ETAPAS: readonly [EtapaProspecto, number][] = [
  ["NUEVO", 6],
  ["CONTACTADO", 6],
  ["COTIZADO", 5],
  ["NEGOCIACION", 4],
  ["GANADO", 5],
  ["PERDIDO", 4],
];

const ACTIVIDADES_POR_ETAPA: Record<EtapaProspecto, [number, number]> = {
  NUEVO: [0, 0],
  CONTACTADO: [1, 2],
  COTIZADO: [2, 3],
  NEGOCIACION: [3, 4],
  GANADO: [2, 4],
  PERDIDO: [2, 3],
};

function prospectosSembrados(ref: Referencias): Prospecto[] {
  const { prng, hoy } = ref;
  const etapas = REPARTO_ETAPAS.flatMap(([etapa, cuantos]) =>
    Array.from({ length: cuantos }, () => etapa),
  );
  return etapas.map((etapa, i): Prospecto => {
    const vendedorId = IDS_VENDEDORES_DEMO[i % IDS_VENDEDORES_DEMO.length];
    const alta = sumarDias(hoy, -prng.entero(3, 110));
    const [minimo, maximo] = ACTIVIDADES_POR_ETAPA[etapa];
    // Una tercera parte de los vivos lleva semanas sin contacto: tibios y fríos.
    const ultimoContacto = prng.prob(0.35)
      ? sumarDias(hoy, -prng.entero(16, 45))
      : sumarDias(hoy, -prng.entero(0, 10));
    const hasta = ultimoContacto < alta ? alta : ultimoContacto;
    const actividad: ActividadProspecto[] = Array.from(
      { length: prng.entero(minimo, maximo) },
      () => {
        const tipo = prng.elegir(TIPOS);
        const dias = prng.entero(0, Math.max(0, diasEntre(alta, hasta)));
        return { fecha: sumarDias(alta, dias), tipo, nota: prng.elegir(NOTAS[tipo]) };
      },
    ).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const ultima = actividad.at(-1)?.fecha ?? alta;
    const cerrado = etapa === "GANADO" || etapa === "PERDIDO";
    const creadoEn = momento(alta, "09:30:00");
    const telefono = `81 ${prng.entero(1000, 9999)} ${prng.entero(1000, 9999)}`;
    const empresa = EMPRESAS_PROSPECTO[i];
    const ganadoConCliente = etapa === "GANADO" && prng.prob(0.6);
    return {
      id: idDe("pros", i),
      sucursalId: sucursalDe(ref, vendedorId),
      empresa,
      contacto: CONTACTOS[i % CONTACTOS.length],
      telefono,
      correo: `contacto${i + 1}@prospecto.ejemplo.mx`,
      origen: prng.elegir(ORIGENES),
      etapa,
      valorEstimado: prng.entero(40, 1_500) * 1_000,
      vendedorId,
      ...(ganadoConCliente
        ? {
            clienteId: prng.elegir(
              ref.clientesConVendedor.filter((c) => c.vendedorId === vendedorId),
            ).id,
          }
        : {}),
      actividad,
      ...(cerrado ? { fechaCierre: ultima } : {}),
      ...(etapa === "PERDIDO" ? { motivoPerdida: prng.elegir(MOTIVOS_PERDIDA) } : {}),
      creadoEn,
      actualizadoEn: momento(ultima, "18:00:00"),
    };
  });
}

/* ------------------------------------------------------------------ cotizaciones */

/** Estado de cada una de las 25 cotizaciones; las enviadas vencidas se marcan aparte. */
const REPARTO_COTIZACIONES: readonly { estado: EstadoCotizacion; vencida?: true }[] = [
  ...Array.from({ length: 5 }, () => ({ estado: "BORRADOR" as const })),
  ...Array.from({ length: 5 }, () => ({ estado: "ENVIADA" as const })),
  ...Array.from({ length: 3 }, () => ({
    estado: "ENVIADA" as const,
    vencida: true as const,
  })),
  ...Array.from({ length: 6 }, () => ({ estado: "ACEPTADA" as const })),
  ...Array.from({ length: 6 }, () => ({ estado: "RECHAZADA" as const })),
];

const MOTIVOS_RECHAZO: readonly string[] = [
  "El cliente consiguió mejor precio.",
  "Cambió el alcance de la obra.",
  "Tiempo de entrega muy largo.",
];

/**
 * Antigüedad de cada cotización según su estado, en días. Las aceptadas son de
 * los últimos 50 días para que sus pedidos queden dentro de los últimos 60.
 */
const DIAS_ATRAS_COTIZACION: Record<EstadoCotizacion, [number, number]> = {
  BORRADOR: [0, 7],
  ENVIADA: [0, 10],
  ACEPTADA: [8, 50],
  RECHAZADA: [8, 90],
};
const DIAS_ATRAS_VENCIDA: [number, number] = [20, 60];

/** Índices de las cotizaciones que van a un prospecto y no a un cliente. */
const COTIZACIONES_A_PROSPECTO = new Set([1, 6]);

function cotizacionesSembradas(
  ref: Referencias,
  prospectos: readonly Prospecto[],
): Cotizacion[] {
  const { prng, hoy } = ref;
  const enCotizacion = prospectos.filter(
    (p) => p.etapa === "COTIZADO" || p.etapa === "NEGOCIACION",
  );
  const cotizaciones = REPARTO_COTIZACIONES.map(({ estado, vencida }, i): Cotizacion => {
    const prospecto = COTIZACIONES_A_PROSPECTO.has(i)
      ? prng.elegir(enCotizacion)
      : undefined;
    const cliente = prospecto ? undefined : prng.elegir(ref.clientesConVendedor);
    const vendedorId = prospecto?.vendedorId ?? (cliente?.vendedorId as string);
    const [minimo, maximo] = vencida ? DIAS_ATRAS_VENCIDA : DIAS_ATRAS_COTIZACION[estado];
    const fecha = sumarDias(hoy, -prng.entero(minimo, maximo));
    const partidas = partidasDeProductos(ref, prng.entero(1, 4));
    const creadoEn = momento(fecha, "11:00:00");
    return {
      id: idDe("cot", i),
      sucursalId: sucursalDe(ref, vendedorId),
      folio: "",
      fecha,
      vigencia: sumarDias(fecha, 15),
      vendedorId,
      ...(cliente ? { clienteId: cliente.id } : {}),
      ...(prospecto ? { prospectoId: prospecto.id } : {}),
      partidas,
      tasaIva: TASA_IVA,
      ...totalesDeDocumento(partidas, TASA_IVA),
      estado,
      ...(estado === "RECHAZADA" ? { motivoRechazo: prng.elegir(MOTIVOS_RECHAZO) } : {}),
      creadoEn,
      actualizadoEn: creadoEn,
    };
  });
  asignarFolios("COT", cotizaciones);
  return cotizaciones;
}

/* ------------------------------------------------------------------ metas e historial */

/** Meta mensual del año en curso de cada vendedor de la demo; el año anterior, 10% menos. */
const META_BASE: readonly number[] = [850_000, 780_000, 720_000, 650_000];

function metasSembradas(hoy: FechaISO): MetaVendedor[] {
  const anio = anioDe(hoy);
  const creadoEn = momento(`${anio}-01-02`);
  return [anio - 1, anio]
    .flatMap((anioMeta) =>
      IDS_VENDEDORES_DEMO.map((vendedorId, i) => ({
        vendedorId,
        anio: anioMeta,
        metaMensual:
          anioMeta === anio
            ? META_BASE[i % META_BASE.length]
            : Math.round(META_BASE[i % META_BASE.length] * 0.9),
        creadoEn,
        actualizadoEn: creadoEn,
      })),
    )
    .map((meta, i) => ({ ...meta, id: idDe("meta", i) }));
}

/**
 * Historial agregado (decisión 8): los 24 meses anteriores al mes de corte, que
 * es el de la factura sembrada más antigua. Por mes y vendedor, una fila por
 * cada uno de sus dos clientes principales y una sin cliente con el resto.
 */
function historialSembrado(
  ref: Referencias,
  facturas: readonly FacturaVenta[],
): VentaHistorica[] {
  const { prng } = ref;
  const corte = facturas.reduce(
    (min, f) => (mesDe(f.fecha) < min ? mesDe(f.fecha) : min),
    mesDe(ref.hoy),
  );
  const filas: Omit<VentaHistorica, "id">[] = [];
  for (let atras = MESES_HISTORIAL; atras >= 1; atras--) {
    const mes = mesDe(sumarMeses(`${corte}-01`, -atras));
    const estacional = 1 + 0.12 * Math.sin((Number(mes.slice(5, 7)) / 12) * 2 * Math.PI);
    const crecimiento = 0.78 + 0.22 * ((MESES_HISTORIAL - atras) / MESES_HISTORIAL);
    IDS_VENDEDORES_DEMO.forEach((vendedorId, v) => {
      const principales = ref.clientes
        .filter((c) => c.vendedorId === vendedorId)
        .slice(0, CLIENTES_PRINCIPALES_POR_VENDEDOR);
      const totalMes = redondearCentavos(
        META_BASE[v % META_BASE.length] *
          crecimiento *
          estacional *
          (prng.entero(85, 112) / 100),
      );
      const partes = [prng.entero(22, 30) / 100, prng.entero(12, 18) / 100];
      const importes = partes.map((parte) => redondearCentavos(totalMes * parte));
      const resto = redondearCentavos(totalMes - importes[0] - importes[1]);
      const creadoEn = momento(`${mes}-28`, "23:00:00");
      const base = {
        mes,
        vendedorId,
        sucursalId: sucursalDe(ref, vendedorId),
        creadoEn,
        actualizadoEn: creadoEn,
      };
      principales.forEach((cliente, c) => {
        filas.push({
          ...base,
          clienteId: cliente.id,
          facturado: importes[c],
          facturas: prng.entero(1, 3),
          pedidos: redondearCentavos(importes[c] * (prng.entero(95, 112) / 100)),
        });
      });
      filas.push({
        ...base,
        facturado: resto,
        facturas: prng.entero(3, 9),
        pedidos: redondearCentavos(resto * (prng.entero(95, 112) / 100)),
      });
    });
  }
  return filas.map((fila, i) => ({ ...fila, id: idDe("vh", i) }));
}

/* ------------------------------------------------------------------ solicitudes */

export interface ModeloCatalogo {
  marca: string;
  modelo: string;
  descripcion: string;
  proveedor: string;
  costo: number;
  importado: boolean;
}

/** Modelos que se repiten entre solicitudes, para poder reutilizar líneas (decisión 16). */
const MODELOS_SOLICITUD: readonly ModeloCatalogo[] = [
  {
    marca: "SKF",
    modelo: "6205-2RS",
    descripcion: "Rodamiento rígido de bolas de 25 mm",
    proveedor: "Rodamientos y Transmisiones del Norte",
    costo: 86,
    importado: true,
  },
  {
    marca: "Festo",
    modelo: "DSBC-50-100",
    descripcion: "Cilindro neumático ISO de 50 × 100 mm",
    proveedor: "Neumática Industrial de Monterrey",
    costo: 2_450,
    importado: true,
  },
  {
    marca: "Siemens",
    modelo: "3RT2026-1AP00",
    descripcion: "Contactor de 25 A, bobina 230 V",
    proveedor: "Eléctrica Automatización Regia",
    costo: 1_380,
    importado: true,
  },
  {
    marca: "Schneider",
    modelo: "LC1D18M7",
    descripcion: "Contactor TeSys de 18 A",
    proveedor: "Eléctrica Automatización Regia",
    costo: 1_120,
    importado: false,
  },
  {
    marca: "Gates",
    modelo: "B-62",
    descripcion: "Banda en V sección B de 62 pulgadas",
    proveedor: "Rodamientos y Transmisiones del Norte",
    costo: 210,
    importado: false,
  },
  {
    marca: "Parker",
    modelo: "PV-090",
    descripcion: "Válvula solenoide de 1/2 pulgada",
    proveedor: "Hidráulica y Sellos del Bajío",
    costo: 1_860,
    importado: true,
  },
  {
    marca: "Omron",
    modelo: "E2E-X5ME1",
    descripcion: "Sensor inductivo M18 de 5 mm",
    proveedor: "Neumática Industrial de Monterrey",
    costo: 640,
    importado: true,
  },
  {
    marca: "Truper",
    modelo: "LLA-24",
    descripcion: "Llave ajustable de 24 pulgadas",
    proveedor: "Ferretera Industrial Mitras",
    costo: 520,
    importado: false,
  },
  {
    marca: "3M",
    modelo: "6200-M",
    descripcion: "Respirador media cara talla mediana",
    proveedor: "Seguridad Industrial del Norte",
    costo: 385,
    importado: false,
  },
  {
    marca: "Loctite",
    modelo: "243-50",
    descripcion: "Fijador de roscas de 50 ml",
    proveedor: "Hidráulica y Sellos del Bajío",
    costo: 295,
    importado: true,
  },
];

const TIEMPOS_ENTREGA: readonly string[] = [
  "Inmediato",
  "3 días hábiles",
  "1 semana",
  "2 semanas",
  "4 semanas",
];

type TipoSolicitud =
  "VENCIDA" | "URGENTE" | "A_TIEMPO" | "COTIZADA_RECIENTE" | "COTIZADA_ANTIGUA";

/** Las 20 solicitudes: 10 abiertas (4 vencidas, 3 urgentes y 3 a tiempo) y 10 cotizadas. */
const REPARTO_SOLICITUDES: readonly { tipo: TipoSolicitud; sucursal: string }[] = [
  { tipo: "VENCIDA", sucursal: MATRIZ },
  { tipo: "VENCIDA", sucursal: MATRIZ },
  { tipo: "VENCIDA", sucursal: MATRIZ },
  { tipo: "VENCIDA", sucursal: GUADALAJARA },
  { tipo: "URGENTE", sucursal: MATRIZ },
  { tipo: "URGENTE", sucursal: MATRIZ },
  { tipo: "URGENTE", sucursal: MATRIZ },
  { tipo: "A_TIEMPO", sucursal: MATRIZ },
  { tipo: "A_TIEMPO", sucursal: MATRIZ },
  { tipo: "A_TIEMPO", sucursal: GUADALAJARA },
  { tipo: "COTIZADA_RECIENTE", sucursal: MATRIZ },
  { tipo: "COTIZADA_RECIENTE", sucursal: MATRIZ },
  ...Array.from({ length: 8 }, () => ({
    tipo: "COTIZADA_ANTIGUA" as const,
    sucursal: MATRIZ,
  })),
];

function fechasDeSolicitud(
  prng: Prng,
  hoy: FechaISO,
  tipo: TipoSolicitud,
): { fecha: FechaISO; vigencia: FechaISO } {
  switch (tipo) {
    case "VENCIDA": {
      const fecha = sumarDias(hoy, -prng.entero(20, 40));
      return { fecha, vigencia: sumarDias(fecha, prng.entero(7, 10)) };
    }
    case "URGENTE":
      return {
        fecha: sumarDias(hoy, -prng.entero(0, 3)),
        vigencia: sumarDias(hoy, prng.entero(3, 8)),
      };
    case "A_TIEMPO":
      return {
        fecha: sumarDias(hoy, -prng.entero(0, 5)),
        vigencia: sumarDias(hoy, prng.entero(7, 14)),
      };
    case "COTIZADA_RECIENTE": {
      const fecha = sumarDias(hoy, -prng.entero(2, 5));
      return { fecha, vigencia: sumarDias(hoy, 7) };
    }
    case "COTIZADA_ANTIGUA": {
      const fecha = sumarDias(hoy, -prng.entero(30, 150));
      return { fecha, vigencia: sumarDias(fecha, 10) };
    }
  }
}

export function partidasDeSolicitud(
  prng: Prng,
  fecha: FechaISO,
  modelos: readonly ModeloCatalogo[],
  urgentes: boolean,
): PartidaSolicitud[] {
  return modelos.map((modelo, i) => ({
    numero: i + 1,
    descripcion: `${modelo.descripcion} (${modelo.marca} ${modelo.modelo} o equivalente)`,
    cantidad: prng.entero(2, 40),
    unidad: "PZA",
    urgente: urgentes && (i === 0 || prng.prob(0.3)),
    fechaRequerida: sumarDias(fecha, urgentes ? prng.entero(3, 6) : prng.entero(10, 30)),
  }));
}

/** Línea cotizada de una partida a partir de su modelo, con el costo variando poco. */
function lineaDeModelo(
  prng: Prng,
  partida: PartidaSolicitud,
  modelo: ModeloCatalogo,
): LineaCotizacionSolicitud {
  const costo = redondearCentavos(modelo.costo * (prng.entero(92, 110) / 100));
  return {
    numeroPartida: partida.numero,
    cantidad: partida.cantidad,
    marca: modelo.marca,
    modelo: modelo.modelo,
    proveedor: modelo.proveedor,
    tiempoEntrega: prng.elegir(TIEMPOS_ENTREGA),
    costoUnitario: costo,
    impuestoImportacion: modelo.importado ? redondearCentavos(costo * 0.05) : 0,
    impuestoProducto: 0,
    costoEnvio: prng.entero(0, 12) * 5,
  };
}

/** Modelos de una solicitud nueva: `cuantos` distintos, barajados. */
export function modelosAlAzar(prng: Prng, cuantos: number): ModeloCatalogo[] {
  return prng.barajar(MODELOS_SOLICITUD).slice(0, cuantos);
}

function solicitudesSembradas(ref: Referencias): {
  solicitudes: SolicitudCotizacion[];
  cotizaciones: CotizacionSolicitud[];
} {
  const { prng, hoy } = ref;
  const clientesMatriz = ref.clientesConVendedor.filter(
    (c) => sucursalDe(ref, c.vendedorId as string) === MATRIZ,
  );
  const solicitudes: SolicitudCotizacion[] = [];
  const cotizaciones: CotizacionSolicitud[] = [];
  REPARTO_SOLICITUDES.forEach(({ tipo, sucursal }, i) => {
    const { fecha, vigencia } = fechasDeSolicitud(prng, hoy, tipo);
    const cotizada = tipo === "COTIZADA_RECIENTE" || tipo === "COTIZADA_ANTIGUA";
    const cuantas = tipo === "COTIZADA_ANTIGUA" ? 5 : prng.entero(1, 4);
    const modelos = modelosAlAzar(prng, cuantas);
    const partidas = partidasDeSolicitud(prng, fecha, modelos, tipo === "URGENTE");
    const creadoEn = momento(fecha, "08:15:00");
    const solicitud: SolicitudCotizacion = {
      id: idDe("sol", i),
      sucursalId: sucursal,
      folio: "",
      clienteId: prng.elegir(clientesMatriz).id,
      fecha,
      vigencia,
      partidas,
      creadoEn,
      actualizadoEn: creadoEn,
    };
    solicitudes.push(solicitud);
    if (cotizada) {
      const fechaCotizacion = menorFecha(hoy, sumarDias(fecha, prng.entero(1, 3)));
      const moneda = prng.prob(0.3) ? "USD" : "MXN";
      const creadaEn = momento(fechaCotizacion, "16:00:00");
      cotizaciones.push({
        id: idDe("cs", cotizaciones.length),
        sucursalId: sucursal,
        solicitudId: solicitud.id,
        fecha: fechaCotizacion,
        moneda,
        tipoCambio: moneda === "USD" ? prng.entero(1_720, 1_980) / 100 : 1,
        margen: prng.elegir([0.2, 0.25, 0.25, 0.3]),
        tasaIva: TASA_IVA,
        lineas: partidas.map((partida, p) => lineaDeModelo(prng, partida, modelos[p])),
        creadoEn: creadaEn,
        actualizadoEn: creadaEn,
      });
    }
  });
  asignarFolios("SOL", solicitudes);
  return { solicitudes, cotizaciones };
}

/* ------------------------------------------------------------------ armado */

interface DatosVentas {
  prospectos: Prospecto[];
  cotizaciones: Cotizacion[];
  pedidos: Pedido[];
  facturas: FacturaVenta[];
  metas: MetaVendedor[];
  historicas: VentaHistorica[];
  solicitudes: SolicitudCotizacion[];
  cotizacionesSolicitud: CotizacionSolicitud[];
}

function construir(hoy: FechaISO): DatosVentas {
  const ref = referencias(hoy);
  const { facturas, pedidos: facturados } = facturasSembradas(ref);
  const prospectos = prospectosSembrados(ref);
  const cotizaciones = cotizacionesSembradas(ref, prospectos);
  const aceptadas = cotizaciones.filter(
    (c) => c.estado === "ACEPTADA" && c.clienteId !== undefined,
  );
  const pedidos = [...facturados, ...pedidosAbiertos(ref, facturados.length, aceptadas)];
  asignarFolios("PED", pedidos);
  const { solicitudes, cotizaciones: cotizacionesSolicitud } = solicitudesSembradas(ref);
  return {
    prospectos,
    cotizaciones,
    pedidos,
    facturas,
    metas: metasSembradas(hoy),
    historicas: historialSembrado(ref, facturas),
    solicitudes,
    cotizacionesSolicitud,
  };
}

let ultima: { hoy: FechaISO; datos: DatosVentas } | undefined;

function datosDe(hoy: FechaISO): DatosVentas {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos;
}

/* Cada exportación entrega copias: quien las recibe puede guardarlas sin tocar la caché. */

export function semillaProspectos(hoy: FechaISO): Prospecto[] {
  return structuredClone(datosDe(hoy).prospectos);
}

export function semillaCotizaciones(hoy: FechaISO): Cotizacion[] {
  return structuredClone(datosDe(hoy).cotizaciones);
}

export function semillaPedidos(hoy: FechaISO): Pedido[] {
  return structuredClone(datosDe(hoy).pedidos);
}

export function semillaFacturasVenta(hoy: FechaISO): FacturaVenta[] {
  return structuredClone(datosDe(hoy).facturas);
}

export function semillaMetas(hoy: FechaISO): MetaVendedor[] {
  return structuredClone(datosDe(hoy).metas);
}

export function semillaVentasHistoricas(hoy: FechaISO): VentaHistorica[] {
  return structuredClone(datosDe(hoy).historicas);
}

export function semillaSolicitudes(hoy: FechaISO): SolicitudCotizacion[] {
  return structuredClone(datosDe(hoy).solicitudes);
}

export function semillaCotizacionesSolicitud(hoy: FechaISO): CotizacionSolicitud[] {
  return structuredClone(datosDe(hoy).cotizacionesSolicitud);
}
