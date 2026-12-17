import {
  ETIQUETA_PARTIDA,
  proveedoresDePartida,
  semillaProveedores,
  type PartidaObra,
  type Proveedor,
  type Unidad,
} from "@/modulos/catalogos";
import { semillaProyectos, type Proyecto } from "@/modulos/proyectos";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre, lunesDeSemana, sumarDias } from "@/nucleo/fechas";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { firmarEstimacion, resolverEstimacion } from "../dominio/estimaciones";
import { montoDePrecios } from "../dominio/licitacion";
import {
  ANTICIPO_PCT,
  FONDO_GARANTIA_PCT,
  OBRA_COMPLETA,
  avanceFisicoContrato,
  avancePlaneadoContrato,
  cierreSemana,
  montoContrato,
  siguienteFolioObra,
} from "../dominio/obra";
import type {
  ActividadCronograma,
  CanalInvitacion,
  ConceptoLicitacion,
  ConceptoObra,
  ContratoObra,
  CorteSemanal,
  EstimacionObra,
  InvitacionLicitacion,
  Licitacion,
  PrecioConcepto,
  PropuestaRonda,
  RondaLicitacion,
  VolumenCorte,
} from "../dominio/tipos";

/*
 * Semilla de obra: pura y determinista, relativa a la fecha de siembra
 * (decisiones 9, 10 y 13 del sub-plan). Para los cinco proyectos en curso y el
 * terminado arma contratos de 8 a 12 semanas, sus cortes semanales hasta la
 * semana pasada, estimaciones autorizadas (y una por autorizar en cada obra en
 * curso), el cronograma por fases y seis licitaciones. El avance de cada obra
 * se calibra contra el planeado para que el semáforo tenga los tres colores en
 * la matriz.
 */

const SEMILLA_OBRA = 2026_04_01;

/** Contratista del usuario demo del portal (contrato C7). */
export const PROVEEDOR_PORTAL = "prov-0001";

/** Proyecto en curso de la matriz que abre el recorrido de la demo. */
export const PROYECTO_RECORRIDO = "proy-0001";

/** Semanas que un contrato en ejecución deja validadas sin estimar. */
const SEMANAS_SIN_ESTIMAR = 2;

/** Semanas de cortes que agrupa cada estimación histórica. */
const SEMANAS_POR_ESTIMACION = 4;

/** [clave, descripción, unidad, volumen base, precio unitario base]. */
type DefinicionConcepto = readonly [string, string, Unidad, number, number];

const CONCEPTOS_PARTIDA: Readonly<Record<PartidaObra, readonly DefinicionConcepto[]>> = {
  TERRACERIAS: [
    ["TER-01", "Excavación a cielo abierto con maquinaria", "M3", 6_800, 185],
    ["TER-02", "Relleno compactado con material de banco", "M3", 4_900, 310],
    ["TER-03", "Acarreo de material sobrante fuera de obra", "M3", 3_200, 120],
  ],
  CIMENTACION: [
    ["CIM-01", "Zapatas aisladas de concreto armado", "M3", 420, 4_850],
    ["CIM-02", "Contratrabes de liga de concreto armado", "M3", 260, 5_300],
    ["CIM-03", "Plantilla de concreto pobre", "M2", 1_900, 240],
  ],
  ESTRUCTURA: [
    ["EST-01", "Columnas de acero estructural", "KG", 58_000, 46],
    ["EST-02", "Losacero con capa de compresión", "M2", 3_100, 690],
    ["EST-03", "Trabes de concreto armado", "M3", 210, 6_200],
  ],
  MUROS: [
    ["MUR-01", "Muro de block de concreto de 15 cm", "M2", 4_600, 410],
    ["MUR-02", "Castillos y dalas de concreto armado", "ML", 2_800, 260],
    ["MUR-03", "Aplanado de mezcla en muros", "M2", 6_200, 145],
  ],
  INST_HIDRAULICAS: [
    ["HID-01", "Tubería de cobre para agua fría y caliente", "ML", 2_400, 380],
    ["HID-02", "Red sanitaria de PVC", "ML", 1_800, 290],
    ["HID-03", "Salidas hidrosanitarias", "PZA", 260, 1_850],
  ],
  INST_ELECTRICAS: [
    ["ELE-01", "Canalización con tubería conduit", "ML", 5_200, 165],
    ["ELE-02", "Cableado de alumbrado y contactos", "ML", 9_800, 58],
    ["ELE-03", "Tableros de distribución", "PZA", 18, 24_500],
  ],
  TECHOS: [
    ["TEC-01", "Cubierta de lámina pintro calibre 24", "M2", 3_600, 520],
    ["TEC-02", "Impermeabilización prefabricada", "M2", 3_400, 210],
    ["TEC-03", "Canalones y bajadas pluviales", "ML", 640, 480],
  ],
  ACABADOS: [
    ["ACA-01", "Piso de porcelanato en áreas comunes", "M2", 2_900, 640],
    ["ACA-02", "Pintura vinílica en muros y plafones", "M2", 9_400, 85],
    ["ACA-03", "Plafón de tablaroca", "M2", 2_300, 390],
  ],
};

/** Ventana de un contrato: semana de arranque (desde el inicio de la obra) y duración en semanas. */
interface Ventana {
  partida: PartidaObra;
  semana: number;
  semanas: number;
}

interface PlanObra {
  proyectoId: string;
  /** SPI al que se calibra el avance validado (los terminados van al 100%). */
  objetivoSpi: number;
  contratos: readonly Ventana[];
  /** El primer contrato nació de una licitación adjudicada. */
  conLicitacionAdjudicada?: true;
}

const PLANES: readonly PlanObra[] = [
  {
    proyectoId: "proy-0001",
    objetivoSpi: 0.9,
    conLicitacionAdjudicada: true,
    contratos: [
      { partida: "TERRACERIAS", semana: 0, semanas: 8 },
      { partida: "CIMENTACION", semana: 4, semanas: 12 },
      { partida: "ESTRUCTURA", semana: 10, semanas: 10 },
    ],
  },
  {
    proyectoId: "proy-0002",
    objetivoSpi: 0.72,
    conLicitacionAdjudicada: true,
    contratos: [
      { partida: "CIMENTACION", semana: 0, semanas: 8 },
      { partida: "ESTRUCTURA", semana: 4, semanas: 12 },
      { partida: "TECHOS", semana: 10, semanas: 10 },
    ],
  },
  {
    proyectoId: "proy-0003",
    objetivoSpi: 1.05,
    contratos: [
      { partida: "TERRACERIAS", semana: 0, semanas: 8 },
      { partida: "MUROS", semana: 4, semanas: 12 },
      { partida: "INST_HIDRAULICAS", semana: 10, semanas: 10 },
    ],
  },
  {
    proyectoId: "proy-0005",
    objetivoSpi: 1,
    contratos: [
      { partida: "CIMENTACION", semana: 0, semanas: 8 },
      { partida: "ESTRUCTURA", semana: 4, semanas: 10 },
      { partida: "ACABADOS", semana: 10, semanas: 8 },
    ],
  },
  {
    proyectoId: "proy-0006",
    objetivoSpi: 1.05,
    conLicitacionAdjudicada: true,
    contratos: [
      { partida: "TERRACERIAS", semana: 0, semanas: 8 },
      { partida: "ESTRUCTURA", semana: 4, semanas: 12 },
    ],
  },
  {
    proyectoId: "proy-0007",
    objetivoSpi: 0.9,
    contratos: [
      { partida: "CIMENTACION", semana: 0, semanas: 8 },
      { partida: "MUROS", semana: 4, semanas: 12 },
      { partida: "INST_ELECTRICAS", semana: 10, semanas: 10 },
    ],
  },
];

/** Licitaciones en curso: el proyecto, la partida y hasta dónde avanzaron. */
interface PlanLicitacionEnCurso {
  proyectoId: string;
  partida: PartidaObra;
  etapa: "RONDA_2_ABIERTA" | "RONDA_1_ABIERTA" | "SIN_CATALOGO";
}

const LICITACIONES_EN_CURSO: readonly PlanLicitacionEnCurso[] = [
  { proyectoId: PROYECTO_RECORRIDO, partida: "ACABADOS", etapa: "RONDA_2_ABIERTA" },
  { proyectoId: "proy-0003", partida: "INST_ELECTRICAS", etapa: "RONDA_1_ABIERTA" },
  { proyectoId: "proy-0006", partida: "TECHOS", etapa: "SIN_CATALOGO" },
];

export interface SemillaObra {
  contratos: ContratoObra[];
  cortes: CorteSemanal[];
  estimaciones: EstimacionObra[];
  licitaciones: Licitacion[];
  cronograma: ActividadCronograma[];
}

/**
 * Id de semilla del elemento en la posición `indice` (desde cero): el primero
 * es `<prefijo>-0001`. Única fuente para todas las semillas del módulo.
 */
export function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00`;
}

function menor(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

function mayor(a: FechaISO, b: FechaISO): FechaISO {
  return a > b ? a : b;
}

/** Reparte `total` en `partes` iguales a dos decimales; la última absorbe el redondeo. */
function repartir(total: number, partes: number): number[] {
  const parte = redondearCentavos(total / partes);
  return Array.from({ length: partes }, (_, i) =>
    i === partes - 1 ? redondearCentavos(total - parte * (partes - 1)) : parte,
  );
}

/** Lunes de las semanas de un contrato que ya cerraron a `hoy`. */
function semanasCerradas(contrato: ContratoObra, hoy: FechaISO): FechaISO[] {
  const ultima = menor(
    lunesDeSemana(contrato.finPlan),
    sumarDias(lunesDeSemana(hoy), -7),
  );
  const semanas: FechaISO[] = [];
  for (let s = lunesDeSemana(contrato.inicioPlan); s <= ultima; s = sumarDias(s, 7)) {
    semanas.push(s);
  }
  return semanas;
}

/** Quién captura (residente) y quién valida (control de obra o, si no hay, el director) en una sucursal. */
function firmantes(
  hoy: FechaISO,
  sucursalId: string,
): { residente: string; control: string } {
  const usuarios = semillaUsuarios(hoy);
  const director = usuarios.find((u) => u.rolId === "rol-director");
  const deRol = (rolId: string) =>
    usuarios.find((u) => u.rolId === rolId && u.sucursalId === sucursalId) ?? director;
  const residente = deRol("rol-residente");
  const control = deRol("rol-control-obra");
  if (!residente || !control) {
    throw new Error(
      `La semilla de usuarios no trae firmantes de obra para ${sucursalId}.`,
    );
  }
  return { residente: residente.id, control: control.id };
}

function conceptosDe(partida: PartidaObra, prng: Prng): ConceptoObra[] {
  return CONCEPTOS_PARTIDA[partida].map(
    ([clave, descripcion, unidad, volumen, pu], i) => ({
      id: `c${i + 1}`,
      clave,
      descripcion,
      unidad,
      volumenContratado: Math.round(volumen * (prng.entero(80, 125) / 100)),
      precioUnitario: redondearCentavos(pu * (prng.entero(92, 110) / 100)),
    }),
  );
}

/** Contratistas de la partida, con el que se pide primero y los demás barajados. */
function contratistas(
  padron: readonly Proveedor[],
  partida: PartidaObra,
  prng: Prng,
  primero?: string,
): string[] {
  const ids = prng.barajar(proveedoresDePartida(padron, partida).map((p) => p.id));
  return primero ? [primero, ...ids.filter((id) => id !== primero)] : ids;
}

function preciosCon(
  conceptos: readonly { id: string; precioUnitario: number }[],
  factor: (i: number) => number,
): PrecioConcepto[] {
  return conceptos.map((c, i) => ({
    conceptoId: c.id,
    precioUnitario: redondearCentavos(c.precioUnitario * factor(i)),
  }));
}

function respuesta(
  conceptos: readonly ConceptoLicitacion[],
  proveedorId: string,
  precios: PrecioConcepto[],
  fecha: FechaISO,
): PropuestaRonda {
  return {
    proveedorId,
    respondio: true,
    monto: montoDePrecios(conceptos, precios),
    precios,
    capturadaPor: "CONTRATISTA",
    respondidaEl: fecha,
  };
}

function invitar(
  proveedorIds: readonly string[],
  ronda: number,
  fecha: FechaISO,
  prng: Prng,
): InvitacionLicitacion[] {
  const canales: readonly CanalInvitacion[] = ["WHATSAPP", "CORREO"];
  return proveedorIds.map((proveedorId) => ({
    proveedorId,
    canal: prng.elegir(canales),
    enviadaEl: fecha,
    hora: `${String(prng.entero(9, 17)).padStart(2, "0")}:${prng.elegir(["00", "15", "30", "45"])}`,
    ronda,
  }));
}

interface Contexto {
  hoy: FechaISO;
  prng: Prng;
  padron: readonly Proveedor[];
  resultado: SemillaObra;
}

/** Contratos, cortes, estimaciones y cronograma de una obra. */
function sembrarObra(ctx: Contexto, plan: PlanObra, proyecto: Proyecto): void {
  const { hoy, prng, padron, resultado } = ctx;
  const terminado = proyecto.estado === "TERMINADO";
  const { residente, control } = firmantes(hoy, proyecto.sucursalId);
  const base = { sucursalId: proyecto.sucursalId };

  // Arranque de la obra: dos semanas después del inicio del proyecto y, en las
  // obras en curso, a lo más 18 semanas atrás para no pasar del tope de cortes.
  const inicioObra = terminado
    ? sumarDias(lunesDeSemana(proyecto.fechaFinEstimada ?? hoy), -20 * 7)
    : lunesDeSemana(mayor(sumarDias(proyecto.fechaInicio, 14), sumarDias(hoy, -18 * 7)));
  const semanaEnCurso = lunesDeSemana(hoy);

  const contratos: ContratoObra[] = plan.contratos.map((ventana) => {
    let inicioPlan = sumarDias(inicioObra, ventana.semana * 7);
    // Un contrato no arranca en la semana en curso: así todo contrato iniciado
    // tiene al menos una semana cerrada para reportar.
    if (inicioPlan === semanaEnCurso) inicioPlan = sumarDias(inicioPlan, 7);
    const alta = sumarDias(inicioPlan, -10);
    const contrato: ContratoObra = {
      ...base,
      id: idDe("co", resultado.contratos.length),
      folio: siguienteFolioObra(
        "CO",
        proyecto.clave,
        resultado.contratos.map((c) => c.folio),
      ),
      proyectoId: proyecto.id,
      partida: ventana.partida,
      proveedorId: prng.elegir(contratistas(padron, ventana.partida, prng)),
      conceptos: conceptosDe(ventana.partida, prng),
      inicioPlan,
      finPlan: sumarDias(inicioPlan, ventana.semanas * 7 - 3),
      anticipoPct: ANTICIPO_PCT,
      fondoGarantiaPct: FONDO_GARANTIA_PCT,
      creadoEn: momento(alta),
      actualizadoEn: momento(alta),
    };
    resultado.contratos.push(contrato);
    return contrato;
  });

  // Contrato que deja un corte por validar: el último en ejecución con al menos tres semanas.
  const conPendiente = terminado
    ? undefined
    : contratos
        .filter(
          (c) =>
            semanasCerradas(c, hoy).length >= 3 &&
            lunesDeSemana(c.finPlan) >= semanaEnCurso,
        )
        .at(-1);

  const estimacionesObra: EstimacionObra[] = [];
  contratos.forEach((contrato, indice) => {
    const semanas = semanasCerradas(contrato, hoy);
    if (semanas.length === 0) return;
    const planeado = avancePlaneadoContrato(contrato, hoy);
    const fraccion = terminado ? 1 : Math.min(1, plan.objetivoSpi * planeado);
    const pendiente = contrato === conPendiente ? semanas.at(-1) : undefined;
    const validadas = pendiente ? semanas.slice(0, -1) : semanas;

    const porConcepto = contrato.conceptos.map((c) =>
      repartir(c.volumenContratado * fraccion, validadas.length),
    );
    const corte = (
      semana: FechaISO,
      volumenes: VolumenCorte[],
      parcial: Partial<CorteSemanal>,
    ): CorteSemanal => {
      const firmadoEn = menor(sumarDias(semana, 7), hoy);
      const fila: CorteSemanal = {
        ...base,
        id: idDe("cor", resultado.cortes.length),
        contratoObraId: contrato.id,
        semana,
        volumenes,
        estado: "VALIDADO_PMO",
        capturadoPor: residente,
        firmadoPor: residente,
        firmadoEn,
        validadoPor: control,
        validadoEn: menor(sumarDias(semana, 8), hoy),
        creadoEn: momento(firmadoEn),
        actualizadoEn: momento(firmadoEn),
        ...parcial,
      };
      resultado.cortes.push(fila);
      return fila;
    };

    const cortesValidados = validadas.map((semana, i) => {
      const volumenes = contrato.conceptos.map((c, j) => ({
        conceptoId: c.id,
        volumen: porConcepto[j][i],
      }));
      // El primer contrato tiene la segunda semana rechazada y luego recapturada.
      if (indice === 0 && i === 1) {
        corte(
          semana,
          volumenes.map((v) => ({ ...v, volumen: redondearCentavos(v.volumen * 1.4) })),
          {
            estado: "RECHAZADO",
            validadoEn: menor(sumarDias(semana, 8), hoy),
            comentario:
              "El volumen no coincide con la bitácora de la semana; recaptúralo.",
          },
        );
        return corte(semana, volumenes, {
          firmadoEn: menor(sumarDias(semana, 8), hoy),
          validadoEn: menor(sumarDias(semana, 9), hoy),
          nota: "Recaptura con el volumen de la bitácora.",
        });
      }
      return corte(semana, volumenes, {});
    });

    if (pendiente) {
      // Lo por validar no pasa de lo contratado: a lo más una semana promedio.
      const volumenes = contrato.conceptos
        .map((c, j) => ({
          conceptoId: c.id,
          volumen: redondearCentavos(
            Math.min(porConcepto[j][0], c.volumenContratado * (1 - fraccion)),
          ),
        }))
        .filter((v) => v.volumen > 0);
      if (volumenes.length > 0) {
        corte(pendiente, volumenes, {
          estado: "FIRMADO_SUPERVISOR",
          validadoPor: undefined,
          validadoEn: undefined,
        });
      }
    }

    // Estimaciones de cuatro semanas; un contrato en ejecución deja las últimas sin estimar.
    const enEjecucion = lunesDeSemana(contrato.finPlan) >= semanaEnCurso;
    const estimables = enEjecucion
      ? cortesValidados.slice(
          0,
          Math.max(0, cortesValidados.length - SEMANAS_SIN_ESTIMAR),
        )
      : cortesValidados;
    const previas: EstimacionObra[] = [];
    for (let i = 0; i < estimables.length; i += SEMANAS_POR_ESTIMACION) {
      const bloque = estimables.slice(i, i + SEMANAS_POR_ESTIMACION);
      const ultima = bloque[bloque.length - 1];
      const registro = sumarDias(cierreSemana(ultima.semana), 4);
      const resolucion = sumarDias(registro, 2);
      if (resolucion > hoy) break;
      const datos = firmarEstimacion(
        contrato,
        {
          contratoObraId: contrato.id,
          volumenes: contrato.conceptos.map((c) => ({
            conceptoId: c.id,
            volumen: redondearCentavos(
              bloque.reduce(
                (s, k) =>
                  s + (k.volumenes.find((v) => v.conceptoId === c.id)?.volumen ?? 0),
                0,
              ),
            ),
          })),
        },
        previas,
        residente,
        registro,
      );
      const registrada: EstimacionObra = {
        ...datos,
        ...base,
        id: idDe("est", resultado.estimaciones.length + estimacionesObra.length),
        creadoEn: momento(registro),
        actualizadoEn: momento(resolucion),
      };
      const autorizada = resolverEstimacion(
        registrada,
        "AUTORIZADA_PMO",
        control,
        resolucion,
      );
      previas.push(autorizada);
      estimacionesObra.push(autorizada);
    }
  });

  // En una obra en curso, la estimación más reciente queda por autorizar.
  if (!terminado && estimacionesObra.length > 0) {
    const ultima = estimacionesObra.reduce((a, b) =>
      b.registradaEn > a.registradaEn ? b : a,
    );
    const indice = estimacionesObra.indexOf(ultima);
    estimacionesObra[indice] = {
      ...ultima,
      estado: "VALIDADA_SUPERVISOR",
      autorizadaPor: undefined,
      resueltaEn: undefined,
      actualizadoEn: ultima.creadoEn,
    };
  }
  resultado.estimaciones.push(...estimacionesObra);

  sembrarCronograma(ctx, proyecto, inicioObra, contratos);
}

/** Fases previas, una actividad de construcción por contrato y la entrega. */
function sembrarCronograma(
  ctx: Contexto,
  proyecto: Proyecto,
  inicioObra: FechaISO,
  contratos: readonly ContratoObra[],
): void {
  const { hoy, prng, resultado } = ctx;
  const actividad = (
    datos: Omit<
      ActividadCronograma,
      "id" | "creadoEn" | "actualizadoEn" | "sucursalId" | "proyectoId"
    >,
  ) => {
    const fila: ActividadCronograma = {
      id: idDe("act", resultado.cronograma.length),
      sucursalId: proyecto.sucursalId,
      proyectoId: proyecto.id,
      creadoEn: momento(proyecto.fechaInicio),
      actualizadoEn: momento(proyecto.fechaInicio),
      ...datos,
    };
    resultado.cronograma.push(fila);
  };
  const real = (inicio: FechaISO, fin: FechaISO, atraso: number) => {
    const inicioReal = sumarDias(inicio, atraso);
    const finReal = sumarDias(fin, atraso);
    return {
      ...(inicioReal <= hoy ? { inicioReal } : {}),
      ...(finReal <= hoy ? { finReal } : {}),
    };
  };

  // Diseño, presupuesto y licitación ocupan del inicio del proyecto al arranque de la obra.
  const span = Math.max(9, diasEntre(proyecto.fechaInicio, inicioObra) - 1);
  const limites = [0, Math.round(span * 0.4), Math.round(span * 0.65), span];
  const previas = [
    { fase: "DISENO", titulo: "Proyecto ejecutivo y permisos" },
    { fase: "PRESUPUESTO", titulo: "Presupuesto de obra" },
    { fase: "LICITACION", titulo: "Licitación y adjudicación de contratos" },
  ] as const;
  previas.forEach(({ fase, titulo }, i) => {
    const inicioPlan = sumarDias(proyecto.fechaInicio, limites[i] + (i === 0 ? 0 : 1));
    const finPlan = sumarDias(proyecto.fechaInicio, limites[i + 1]);
    const atraso = prng.entero(0, 3);
    actividad({
      fase,
      titulo,
      inicioPlan,
      finPlan,
      inicioReal: sumarDias(inicioPlan, atraso),
      finReal: menor(sumarDias(finPlan, atraso), sumarDias(inicioObra, -1)),
    });
  });

  for (const contrato of contratos) {
    const completo =
      avanceFisicoContrato(contrato, resultado.cortes, hoy) >= OBRA_COMPLETA;
    const fechasReales = real(contrato.inicioPlan, contrato.finPlan, prng.entero(0, 4));
    actividad({
      fase: "CONSTRUCCION",
      titulo: `${ETIQUETA_PARTIDA[contrato.partida]} · ${contrato.folio}`,
      inicioPlan: contrato.inicioPlan,
      finPlan: contrato.finPlan,
      contratoObraId: contrato.id,
      ...(fechasReales.inicioReal ? { inicioReal: fechasReales.inicioReal } : {}),
      ...(completo && fechasReales.finReal ? { finReal: fechasReales.finReal } : {}),
    });
  }

  // La entrega cierra después de la última obra y no antes de la fecha de fin del
  // proyecto: en una obra en curso, el cronograma no puede entregar antes de su cierre.
  const finObra = contratos.reduce((m, c) => mayor(m, c.finPlan), inicioObra);
  const finEntrega =
    proyecto.estado !== "TERMINADO" && proyecto.fechaFinEstimada
      ? mayor(sumarDias(finObra, 17), proyecto.fechaFinEstimada)
      : sumarDias(finObra, 17);
  const inicioEntrega = sumarDias(finEntrega, -14);
  actividad({
    fase: "ENTREGA",
    titulo: "Entrega al cliente",
    inicioPlan: inicioEntrega,
    finPlan: finEntrega,
    ...(proyecto.estado === "TERMINADO" ? real(inicioEntrega, finEntrega, 0) : {}),
  });
}

/** Licitación adjudicada de la que nació el primer contrato de la obra. */
function sembrarLicitacionAdjudicada(
  ctx: Contexto,
  proyecto: Proyecto,
  contrato: ContratoObra,
): void {
  const { prng, padron, resultado, hoy } = ctx;
  const { control } = firmantes(hoy, proyecto.sucursalId);
  const conceptos: ConceptoLicitacion[] = contrato.conceptos.map((c) => ({
    id: c.id,
    clave: c.clave,
    descripcion: c.descripcion,
    unidad: c.unidad,
    volumen: c.volumenContratado,
  }));
  const invitados = contratistas(
    padron,
    contrato.partida,
    prng,
    contrato.proveedorId,
  ).slice(0, 4);
  const fechaRonda1 = sumarDias(contrato.inicioPlan, -35);
  const fechaRonda2 = sumarDias(contrato.inicioPlan, -21);

  const ronda1: PropuestaRonda[] = invitados.map((id, i) =>
    respuesta(
      conceptos,
      id,
      preciosCon(contrato.conceptos, () =>
        i === 0 ? 1.06 : 1 + prng.entero(3, 20) / 100,
      ),
      sumarDias(fechaRonda1, 3),
    ),
  );
  // Con tres o más, el de la propuesta más cara sale de la competencia.
  const caro =
    ronda1.length >= 3
      ? ronda1.reduce((a, b) => ((b.monto ?? 0) > (a.monto ?? 0) ? b : a))
      : undefined;
  const descartados = caro
    ? [
        {
          proveedorId: caro.proveedorId,
          ronda: 1,
          motivo: "Propuesta muy por encima del presupuesto base.",
        },
      ]
    : [];
  const activos = ronda1
    .map((p) => p.proveedorId)
    .filter((id) => id !== caro?.proveedorId);
  const ronda2: PropuestaRonda[] = activos.map((id) =>
    respuesta(
      conceptos,
      id,
      preciosCon(contrato.conceptos, () =>
        id === contrato.proveedorId ? 1 : 1 + prng.entero(1, 8) / 100,
      ),
      sumarDias(fechaRonda2, 3),
    ),
  );
  const rondas: RondaLicitacion[] = [
    { numero: 1, fecha: fechaRonda1, estado: "CERRADA", propuestas: ronda1 },
    { numero: 2, fecha: fechaRonda2, estado: "CERRADA", propuestas: ronda2 },
  ];
  const monto = montoContrato(contrato);
  const adjudicadaEn = sumarDias(contrato.inicioPlan, -14);
  const licitacion: Licitacion = {
    id: idDe("lic", resultado.licitaciones.length),
    sucursalId: proyecto.sucursalId,
    folio: siguienteFolioObra(
      "LIC",
      proyecto.clave,
      resultado.licitaciones.map((l) => l.folio),
    ),
    proyectoId: proyecto.id,
    partida: contrato.partida,
    presupuestoBase: Math.round((monto * 1.04) / 1_000) * 1_000,
    invitados,
    descartados,
    rondas,
    estado: "ADJUDICADA",
    ganadorId: contrato.proveedorId,
    montoAdjudicado: monto,
    motivoSeleccion:
      "Mejor precio en la última ronda y experiencia comprobada en la partida.",
    adjudicadaPor: control,
    adjudicadaEn,
    contratoObraId: contrato.id,
    conceptos,
    invitaciones: [
      ...invitar(invitados, 1, fechaRonda1, prng),
      ...invitar(activos, 2, fechaRonda2, prng),
    ],
    creadoEn: momento(sumarDias(fechaRonda1, -7)),
    actualizadoEn: momento(adjudicadaEn),
  };
  resultado.licitaciones.push(licitacion);
  const indice = resultado.contratos.indexOf(contrato);
  resultado.contratos[indice] = { ...contrato, licitacionId: licitacion.id };
}

/** Licitación en curso, armada hasta la etapa del plan. */
function sembrarLicitacionEnCurso(
  ctx: Contexto,
  plan: PlanLicitacionEnCurso,
  proyecto: Proyecto,
): void {
  const { prng, padron, resultado, hoy } = ctx;
  const primero = plan.proyectoId === PROYECTO_RECORRIDO ? PROVEEDOR_PORTAL : undefined;
  const invitados = contratistas(padron, plan.partida, prng, primero).slice(0, 3);
  const referencia = conceptosDe(plan.partida, prng);
  const conceptos: ConceptoLicitacion[] =
    plan.etapa === "SIN_CATALOGO"
      ? []
      : referencia.map((c) => ({
          id: c.id,
          clave: c.clave,
          descripcion: c.descripcion,
          unidad: c.unidad,
          volumen: c.volumenContratado,
        }));
  const presupuestoBase =
    Math.round(montoContrato({ conceptos: referencia }) / 1_000) * 1_000;

  let rondas: RondaLicitacion[] = [];
  let invitaciones: InvitacionLicitacion[] = [];
  if (plan.etapa === "RONDA_2_ABIERTA") {
    const fecha1 = sumarDias(hoy, -12);
    const fecha2 = sumarDias(hoy, -3);
    const ronda1 = invitados.map((id) =>
      respuesta(
        conceptos,
        id,
        preciosCon(referencia, () => 1 + prng.entero(2, 15) / 100),
        sumarDias(fecha1, 2),
      ),
    );
    // En la ronda 2 ya respondió un contratista; el del portal sigue por responder.
    const ronda2 = invitados.map((id, i) =>
      i === 1
        ? respuesta(
            conceptos,
            id,
            preciosCon(referencia, () => 1 + prng.entero(0, 6) / 100),
            sumarDias(fecha2, 1),
          )
        : { proveedorId: id, respondio: false },
    );
    rondas = [
      { numero: 1, fecha: fecha1, estado: "CERRADA", propuestas: ronda1 },
      { numero: 2, fecha: fecha2, estado: "ABIERTA", propuestas: ronda2 },
    ];
    invitaciones = [
      ...invitar(invitados, 1, fecha1, prng),
      ...invitar(invitados, 2, fecha2, prng),
    ];
  } else if (plan.etapa === "RONDA_1_ABIERTA") {
    const fecha1 = sumarDias(hoy, -5);
    rondas = [
      {
        numero: 1,
        fecha: fecha1,
        estado: "ABIERTA",
        propuestas: invitados.map((id, i) =>
          i === 0
            ? respuesta(
                conceptos,
                id,
                preciosCon(referencia, () => 1 + prng.entero(0, 10) / 100),
                sumarDias(fecha1, 2),
              )
            : { proveedorId: id, respondio: false },
        ),
      },
    ];
    invitaciones = invitar(invitados, 1, fecha1, prng);
  }

  const alta = sumarDias(hoy, -20);
  resultado.licitaciones.push({
    id: idDe("lic", resultado.licitaciones.length),
    sucursalId: proyecto.sucursalId,
    folio: siguienteFolioObra(
      "LIC",
      proyecto.clave,
      resultado.licitaciones.map((l) => l.folio),
    ),
    proyectoId: proyecto.id,
    partida: plan.partida,
    presupuestoBase,
    invitados,
    descartados: [],
    rondas,
    estado: "EN_CURSO",
    conceptos,
    invitaciones,
    creadoEn: momento(alta),
    actualizadoEn: momento(rondas.at(-1)?.fecha ?? alta),
  });
}

function calcularSemilla(hoy: FechaISO): SemillaObra {
  const prng = crearPrng(SEMILLA_OBRA);
  const proyectos = new Map(semillaProyectos(hoy).map((p) => [p.id, p]));
  const proyectoDe = (id: string): Proyecto => {
    const proyecto = proyectos.get(id);
    if (!proyecto) {
      throw new Error(`La semilla de proyectos no trae ${id}, que la de obra necesita.`);
    }
    return proyecto;
  };
  const ctx: Contexto = {
    hoy,
    prng,
    padron: semillaProveedores(hoy),
    resultado: {
      contratos: [],
      cortes: [],
      estimaciones: [],
      licitaciones: [],
      cronograma: [],
    },
  };

  for (const plan of PLANES) {
    const proyecto = proyectoDe(plan.proyectoId);
    const desde = ctx.resultado.contratos.length;
    sembrarObra(ctx, plan, proyecto);
    if (plan.conLicitacionAdjudicada) {
      sembrarLicitacionAdjudicada(ctx, proyecto, ctx.resultado.contratos[desde]);
    }
  }
  for (const plan of LICITACIONES_EN_CURSO) {
    sembrarLicitacionEnCurso(ctx, plan, proyectoDe(plan.proyectoId));
  }
  return ctx.resultado;
}

let memoria: { hoy: FechaISO; semilla: SemillaObra } | undefined;

/** Toda la semilla de obra para una fecha de siembra (se calcula una vez por fecha). */
export function semillaObra(hoy: FechaISO): SemillaObra {
  if (memoria?.hoy !== hoy) {
    memoria = { hoy, semilla: calcularSemilla(hoy) };
  }
  return memoria.semilla;
}

export function semillaContratosObra(hoy: FechaISO): ContratoObra[] {
  return [...semillaObra(hoy).contratos];
}

export function semillaCortes(hoy: FechaISO): CorteSemanal[] {
  return [...semillaObra(hoy).cortes];
}

export function semillaEstimaciones(hoy: FechaISO): EstimacionObra[] {
  return [...semillaObra(hoy).estimaciones];
}

export function semillaLicitaciones(hoy: FechaISO): Licitacion[] {
  return [...semillaObra(hoy).licitaciones];
}

export function semillaCronograma(hoy: FechaISO): ActividadCronograma[] {
  return [...semillaObra(hoy).cronograma];
}
