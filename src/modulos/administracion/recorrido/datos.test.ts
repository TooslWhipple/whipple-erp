import { describe, expect, it } from "vitest";

import { SOLUCIONES_OLEADA_3, SOLUCIONES_OLEADA_4 } from "@/modulos/pruebas";
import { MODULOS } from "@/modulos/registro";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { PAQUETES, solucionesDePaquete } from "@/nucleo/modulos/paquetes";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import {
  SOLUCIONES,
  solucionesDisponibles,
  type IdSolucion,
} from "@/nucleo/modulos/soluciones";
import { semillaRoles, semillaUsuarios } from "@/nucleo/sesion/semilla";

import { vistaDeRecorrido } from "./agregados";
import { RECORRIDOS, recorridoDe } from "./datos";
import { FLUJOS_APP_DE_CAMPO } from "./flujos-app-de-campo";
import { FLUJOS_COMERCIO_EXTERIOR } from "./flujos-comercio-exterior";
import { FLUJOS_COPILOTOS } from "./flujos-copilotos";
import { FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE } from "./flujos-espacios-y-portal-del-cliente";
import { FLUJOS_FISCAL_E_INTELIGENCIA } from "./flujos-fiscal-e-inteligencia";
import { FLUJOS_GANADERIA } from "./flujos-ganaderia";
import { FLUJOS_GANADERIA_COMPRA_Y_CIERRE } from "./flujos-ganaderia-compra-y-cierre";
import { FLUJOS_INTEGRACIONES } from "./flujos-integraciones";
import { FLUJOS_INVERSIONISTAS } from "./flujos-inversionistas";
import { FLUJOS_SALUD } from "./flujos-salud";
import { FLUJOS_LOGISTICA } from "./flujos-logistica";
import { FLUJOS_OLEADA_1 } from "./flujos-oleada-1";
import { FLUJOS_OLEADA_2 } from "./flujos-oleada-2";
import { FLUJOS_OPERACION_DE_PLAZAS } from "./flujos-operacion-de-plazas";
import { FLUJOS_PERSONAL } from "./flujos-personal";
import { FLUJOS_PUNTO_DE_VENTA } from "./flujos-punto-de-venta";
import { FLUJOS_RECOLECCION } from "./flujos-recoleccion";
import { FLUJOS_SERVICIOS } from "./flujos-servicios";
import type { FlujoDeRecorrido, PasoDeRecorrido, RecorridoDePaquete } from "./tipos";

const HOY = "2026-12-15";

/** Orígenes propios, que no son un sistema de origen de un cliente. */
function esOrigenPropio(origen: string): boolean {
  return (
    origen === "Whipple ERP" ||
    origen === "whipple.mx" ||
    origen.startsWith("Vista de referencia")
  );
}

const usuarios = semillaUsuarios(HOY);
const roles = semillaRoles(HOY);
const idsDeSolucion = new Set<string>(SOLUCIONES.map((s) => s.id));
const disponibles = new Set<IdSolucion>(solucionesDisponibles(MODULOS));

/** Lo que está mal en un texto del recorrido: vacío o que nombra un sistema de origen. */
function problemasDeTexto(donde: string, texto: string): string[] {
  const problemas: string[] = [];
  if (texto.trim() === "") problemas.push(`${donde}: está vacío`);
  for (const nombre of sistemasEn(texto)) {
    problemas.push(`${donde}: nombra el sistema de origen ${nombre}`);
  }
  return problemas;
}

/** Lo que está mal en un paso: ruta, solución, usuario, permiso o textos. */
function problemasDePaso(flujoId: string, paso: PasoDeRecorrido): string[] {
  const donde = `${flujoId}/${paso.id}`;
  const problemas: string[] = [];
  if (!idsDeSolucion.has(paso.solucion)) {
    problemas.push(`${donde}: la solución ${paso.solucion} no está en SOLUCIONES`);
  }
  const resuelta = resolverRuta(paso.ruta, MODULOS);
  if (resuelta?.item.ruta !== paso.ruta) {
    problemas.push(`${donde}: ${paso.ruta} no es la ruta de una pantalla del menú`);
  } else if (resuelta.item.solucion !== paso.solucion) {
    problemas.push(
      `${donde}: la pantalla ${paso.ruta} es de ${resuelta.item.solucion ?? "ninguna solución"}, no de ${paso.solucion}`,
    );
  }
  const usuario = usuarios.find((u) => u.id === paso.usuarioId);
  if (!usuario) {
    problemas.push(`${donde}: el usuario ${paso.usuarioId} no existe`);
  } else if (resuelta) {
    const rol = roles.find((r) => r.id === usuario.rolId);
    if (!rol?.permisos.includes(resuelta.item.permiso)) {
      problemas.push(
        `${donde}: ${paso.usuarioId} (${usuario.rolId}) no tiene ${resuelta.item.permiso}`,
      );
    }
  }
  problemas.push(...problemasDeRequiere(donde, paso, disponibles));
  problemas.push(...problemasDeTexto(`${donde} qué hacer`, paso.queHacer));
  problemas.push(...problemasDeTexto(`${donde} frase`, paso.frase));
  return problemas;
}

/**
 * Lo que está mal en el `requiereTambien` de un paso: una solución que no está
 * en `disponiblesEn`, la propia del paso o repetida. Recibe el conjunto de
 * disponibles para poder probar el caso «no disponible» sin depender de cuántas
 * soluciones estén construidas.
 */
function problemasDeRequiere(
  donde: string,
  paso: PasoDeRecorrido,
  disponiblesEn: ReadonlySet<IdSolucion>,
): string[] {
  const problemas: string[] = [];
  const requeridas = paso.requiereTambien ?? [];
  for (const [i, id] of requeridas.entries()) {
    if (!disponiblesEn.has(id)) {
      problemas.push(`${donde}: requiere ${id}, que no está disponible`);
    }
    if (id === paso.solucion) {
      problemas.push(`${donde}: requiere su propia solución ${id}`);
    }
    if (requeridas.indexOf(id) !== i) {
      problemas.push(`${donde}: requiere ${id} dos veces`);
    }
  }
  return problemas;
}

/** Lo que está mal en un flujo: sus textos, sus pasos e ids de paso repetidos. */
function problemasDeFlujo(flujo: FlujoDeRecorrido): string[] {
  const problemas = [
    ...problemasDeTexto(`${flujo.id} título`, flujo.titulo),
    ...problemasDeTexto(`${flujo.id} gancho`, flujo.gancho),
  ];
  const ids = flujo.pasos.map((p) => p.id);
  for (const id of ids.filter((id, i) => ids.indexOf(id) !== i)) {
    problemas.push(`${flujo.id}: el paso ${id} se repite`);
  }
  if (flujo.pasos.length === 0) problemas.push(`${flujo.id}: no tiene pasos`);
  for (const paso of flujo.pasos) problemas.push(...problemasDePaso(flujo.id, paso));
  return problemas;
}

/**
 * Las soluciones con pantalla en el menú que el recorrido no cita en ningún
 * paso. `administracion-y-roles` no cuenta: es la de esta misma pantalla.
 */
function solucionesSinPaso(recorrido: RecorridoDePaquete): IdSolucion[] {
  const citadas = new Set<IdSolucion>(
    recorrido.flujos.flatMap((flujo) => flujo.pasos.map((paso) => paso.solucion)),
  );
  const conPantalla = new Set<IdSolucion>(
    MODULOS.flatMap((modulo) =>
      modulo.navegacion.flatMap((item) => (item.solucion ? [item.solucion] : [])),
    ),
  );
  conPantalla.delete("administracion-y-roles");
  return [...conPantalla].filter((id) => !citadas.has(id));
}

/** Los flujos de todos los recorridos, sin repetir el mismo objeto que comparten varios paquetes. */
const TODOS_LOS_FLUJOS: readonly FlujoDeRecorrido[] = [
  ...new Set(RECORRIDOS.flatMap((recorrido) => recorrido.flujos)),
];

/** Un paso válido de la oleada 1, para fabricar los casos que deben fallar. */
const PASO_VALIDO: PasoDeRecorrido = FLUJOS_OLEADA_1.mantenimiento.pasos[1];

function flujoCon(paso: PasoDeRecorrido): FlujoDeRecorrido {
  return { id: "prueba", titulo: "Prueba", gancho: "Un gancho.", pasos: [paso] };
}

describe("datos del Recorrido de demo", () => {
  it("la lista de sistemas de origen cubre todo origen ajeno de SOLUCIONES", () => {
    for (const solucion of SOLUCIONES) {
      if (esOrigenPropio(solucion.origen)) continue;
      expect(sistemasEn(solucion.origen), solucion.origen).not.toEqual([]);
    }
  });

  it("los flujos de la oleada 1 apuntan a pantallas, soluciones y usuarios válidos", () => {
    for (const [clave, flujo] of Object.entries(FLUJOS_OLEADA_1)) {
      expect(flujo.id, clave).toBe(clave);
      expect(problemasDeFlujo(flujo), flujo.id).toEqual([]);
    }
  });

  it("un paso válido no tiene problemas", () => {
    expect(problemasDeFlujo(flujoCon(PASO_VALIDO))).toEqual([]);
  });

  it("delata una ruta que no es de ninguna pantalla del menú", () => {
    for (const ruta of [
      "/mantenimiento/ordenes/ord-001",
      "/no-existe",
      "/mantenimiento",
    ]) {
      expect(problemasDeFlujo(flujoCon({ ...PASO_VALIDO, ruta })), ruta).toEqual([
        `prueba/ordenes: ${ruta} no es la ruta de una pantalla del menú`,
      ]);
    }
  });

  it("delata una solución distinta a la de su pantalla", () => {
    expect(problemasDeFlujo(flujoCon({ ...PASO_VALIDO, solucion: "talleres" }))).toEqual([
      "prueba/ordenes: la pantalla /mantenimiento/ordenes es de mantenimiento-de-equipo, no de talleres",
    ]);
  });

  it("delata un usuario inexistente o sin el permiso de la pantalla", () => {
    expect(problemasDeFlujo(flujoCon({ ...PASO_VALIDO, usuarioId: "usr-999" }))).toEqual([
      "prueba/ordenes: el usuario usr-999 no existe",
    ]);
    expect(problemasDeFlujo(flujoCon({ ...PASO_VALIDO, usuarioId: "usr-016" }))).toEqual([
      "prueba/ordenes: usr-016 (rol-proveedor) no tiene mantenimiento.ordenes.ver",
    ]);
  });

  it("delata un texto vacío, un sistema de origen y un paso repetido", () => {
    expect(
      problemasDeFlujo(flujoCon({ ...PASO_VALIDO, frase: "Igual que en folysoft." })),
    ).toEqual(["prueba/ordenes frase: nombra el sistema de origen FolySoft"]);
    expect(problemasDeFlujo(flujoCon({ ...PASO_VALIDO, queHacer: "  " }))).toEqual([
      "prueba/ordenes qué hacer: está vacío",
    ]);
    expect(
      problemasDeFlujo({ ...flujoCon(PASO_VALIDO), pasos: [PASO_VALIDO, PASO_VALIDO] }),
    ).toEqual(["prueba: el paso ordenes se repite"]);
    expect(problemasDeTexto("x", "Fincopia de la plaza")).toEqual([]);
  });

  it("delata un requiereTambien no disponible, igual a su solución o repetido", () => {
    expect(
      problemasDeFlujo(
        flujoCon({
          ...PASO_VALIDO,
          requiereTambien: ["talleres", "mantenimiento-de-equipo", "talleres"],
        }),
      ),
    ).toEqual([
      "prueba/ordenes: requiere su propia solución mantenimiento-de-equipo",
      "prueba/ordenes: requiere talleres dos veces",
    ]);
    const sinTalleres = new Set<IdSolucion>(
      [...disponibles].filter((id) => id !== "talleres"),
    );
    expect(
      problemasDeRequiere(
        "prueba/ordenes",
        { ...PASO_VALIDO, requiereTambien: ["talleres"] },
        sinTalleres,
      ),
    ).toEqual(["prueba/ordenes: requiere talleres, que no está disponible"]);
  });
});

describe("recorridos por paquete", () => {
  it("hay un recorrido por paquete, en el orden de PAQUETES", () => {
    expect(RECORRIDOS.map((r) => r.paquete)).toEqual(PAQUETES.map((p) => p.id));
  });

  it("todos los flujos apuntan a pantallas, soluciones y usuarios válidos", () => {
    for (const [clave, flujo] of Object.entries(FLUJOS_OLEADA_2)) {
      expect(flujo.id, clave).toBe(clave);
    }
    for (const recorrido of RECORRIDOS) {
      for (const flujo of recorrido.flujos) {
        expect(problemasDeFlujo(flujo), `${recorrido.paquete}: ${flujo.id}`).toEqual([]);
      }
    }
  });

  it("todo flujo de las oleadas 1 y 2 está en los recorridos y se valida", () => {
    for (const flujo of [
      ...Object.values(FLUJOS_OLEADA_1),
      ...Object.values(FLUJOS_OLEADA_2),
    ]) {
      expect(TODOS_LOS_FLUJOS, flujo.id).toContain(flujo);
      expect(problemasDeFlujo(flujo), flujo.id).toEqual([]);
    }
  });

  it("los ids de flujo no se repiten entre las dos oleadas ni dentro de un recorrido", () => {
    const ids = TODOS_LOS_FLUJOS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const recorrido of RECORRIDOS) {
      const propios = recorrido.flujos.map((f) => f.id);
      expect(new Set(propios).size, recorrido.paquete).toBe(propios.length);
    }
  });

  it("la frase y el diferenciador de cada paquete no están vacíos ni nombran un origen", () => {
    for (const recorrido of RECORRIDOS) {
      expect(
        [
          ...problemasDeTexto(`${recorrido.paquete} frase`, recorrido.frase),
          ...problemasDeTexto(
            `${recorrido.paquete} diferenciador`,
            recorrido.diferenciador,
          ),
        ],
        recorrido.paquete,
      ).toEqual([]);
    }
  });

  it("todo paquete con Finanzas y SAT trae la factura a la póliza y la cobranza", () => {
    for (const paquete of PAQUETES) {
      const flujos = recorridoDe(paquete.id).flujos.map((f) => f.id);
      const conFinanzas = paquete.areas.includes("Finanzas y SAT");
      expect(flujos.includes("factura-poliza"), paquete.id).toBe(conFinanzas);
      expect(flujos.includes("cobranza"), paquete.id).toBe(conFinanzas);
    }
  });

  it("Constructora y Completo traen la obra de punta a punta", () => {
    for (const paquete of ["constructora", "completo"] as const) {
      expect(
        recorridoDe(paquete).flujos.map((f) => f.id),
        paquete,
      ).toContain("obra");
    }
  });

  it("el flujo de logística (sub-plan 11) es válido y va en los paquetes con Campo y logística", () => {
    const flujo = FLUJOS_LOGISTICA.logistica;
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => p.ruta)).toEqual([
      "/logistica/planeador",
      "/logistica/ruta-del-dia",
      "/logistica/monitor",
    ]);
    for (const paquete of PAQUETES) {
      expect(recorridoDe(paquete.id).flujos, paquete.id).toEqual(
        paquete.areas.includes("Campo y logística")
          ? expect.arrayContaining([flujo])
          : expect.not.arrayContaining([flujo]),
      );
    }
    const citadas = recorridoDe("completo").flujos.flatMap((f) =>
      f.pasos.map((p) => p.solucion),
    );
    expect(citadas).toEqual(
      expect.arrayContaining([
        "planeador-de-rutas",
        "ruta-del-dia",
        "logistica-con-mapa",
      ]),
    );
  });

  it("el flujo de la app de campo (sub-plan 11b) es válido y va en los paquetes con Campo y logística", () => {
    const flujo = FLUJOS_APP_DE_CAMPO["app-de-campo"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.usuarioId])).toEqual([
      ["/logistica/reparto", "usr-017"],
      ["/logistica/seguimiento", "usr-009"],
      ["/logistica/asesores", "usr-010"],
    ]);
    for (const paquete of PAQUETES) {
      expect(recorridoDe(paquete.id).flujos, paquete.id).toEqual(
        paquete.areas.includes("Campo y logística")
          ? expect.arrayContaining([flujo])
          : expect.not.arrayContaining([flujo]),
      );
    }
    const citadas = recorridoDe("completo").flujos.flatMap((f) =>
      f.pasos.map((p) => p.solucion),
    );
    expect(citadas).toEqual(
      expect.arrayContaining(["app-de-reparto", "reparto-con-aviso", "app-de-asesores"]),
    );
  });

  it("el flujo de recolección (sub-plan 11c) es válido y va en Constructora, Distribuidora, Servicios industriales y Completo", () => {
    const flujo = FLUJOS_RECOLECCION.recoleccion;
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/logistica/recoleccion", "rutas-de-recoleccion", "usr-009"],
    ]);
    const conRecoleccion = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(conRecoleccion).toEqual([
      "constructora",
      "distribuidora",
      "servicios-industriales",
      "completo",
    ]);
    expect(
      recorridoDe("completo").flujos.flatMap((f) => f.pasos.map((p) => p.solucion)),
    ).toContain("rutas-de-recoleccion");
  });

  it("los flujos de la operación de plazas (sub-plan 12) son válidos; la cobranza de rentas va en Constructora, Plazas y Completo y el servicio a clientes en Plazas y Completo", () => {
    const rentas = FLUJOS_OPERACION_DE_PLAZAS["cobranza-de-rentas"];
    const servicio = FLUJOS_OPERACION_DE_PLAZAS["servicio-a-clientes"];
    for (const [clave, flujo] of Object.entries(FLUJOS_OPERACION_DE_PLAZAS)) {
      expect(flujo.id, clave).toBe(clave);
      expect(problemasDeFlujo(flujo), flujo.id).toEqual([]);
    }
    expect(
      [...rentas.pasos, ...servicio.pasos].map((p) => [p.id, p.ruta, p.usuarioId]),
    ).toEqual([
      ["emitir", "/inmuebles/cobranza-de-rentas", "usr-003"],
      ["cobrar", "/inmuebles/cobranza-de-rentas", "usr-003"],
      ["avisar", "/inmuebles/cobranza-de-rentas", "usr-003"],
      ["abrir-caso", "/inmuebles/servicio-a-clientes", "usr-015"],
      ["escalar", "/inmuebles/servicio-a-clientes", "usr-015"],
      ["tablero-de-plaza", "/inmuebles/tablero-de-plaza", "usr-009"],
      ["asistente-de-plazas", "/copiloto/plazas", "usr-009"],
      ["comisiones", "/inmuebles/comisiones", "usr-009"],
      ["campanas", "/inmuebles/campanas", "usr-009"],
    ]);
    const conRequisito = [...rentas.pasos, ...servicio.pasos].filter(
      (p) => p.requiereTambien !== undefined,
    );
    expect(conRequisito.map((p) => [p.id, p.requiereTambien])).toEqual([
      ["avisar", ["cobranza-automatica"]],
      ["escalar", ["mantenimiento-de-equipo"]],
    ]);
    const paquetesCon = (flujo: FlujoDeRecorrido) =>
      PAQUETES.filter((p) => recorridoDe(p.id).flujos.includes(flujo)).map((p) => p.id);
    // Constructora prende la cobranza de rentas (C8.9), no el resto de la operación de plazas.
    expect(paquetesCon(rentas)).toEqual(["constructora", "plazas", "completo"]);
    expect(paquetesCon(servicio)).toEqual(["plazas", "completo"]);
    expect(
      recorridoDe("completo").flujos.flatMap((f) => f.pasos.map((p) => p.solucion)),
    ).toContain("cobranza-de-rentas");
  });

  it("sin la cobranza automática solo se oculta el paso «avisar» de las rentas", () => {
    const plazas = recorridoDe("plazas");
    const pasosVisibles = (activas: readonly IdSolucion[]) =>
      vistaDeRecorrido({ recorrido: plazas, activas, vistos: [], modulos: MODULOS })
        .flujos.filter((f) => f.id === "cobranza-de-rentas")
        .flatMap((f) => f.pasos.map((p) => p.paso.id));
    const todas = [...disponibles];
    expect(pasosVisibles(todas)).toEqual(["emitir", "cobrar", "avisar"]);
    expect(pasosVisibles(todas.filter((id) => id !== "cobranza-automatica"))).toEqual([
      "emitir",
      "cobrar",
    ]);
  });

  it("el recorrido Completo cita toda solución con pantalla en el menú", () => {
    expect(solucionesSinPaso(recorridoDe("completo"))).toEqual([]);
  });

  it.each([
    ["3", SOLUCIONES_OLEADA_3],
    ["4", SOLUCIONES_OLEADA_4],
  ])(
    "cada paquete tiene un paso de cada solución de la oleada %s que prende",
    (_, ids) => {
      const oleada = new Set(ids);
      for (const paquete of PAQUETES) {
        const prendidas = new Set(solucionesDePaquete(paquete.id, MODULOS));
        expect(
          solucionesSinPaso(recorridoDe(paquete.id)).filter(
            (id) => oleada.has(id) && prendidas.has(id),
          ),
          paquete.id,
        ).toEqual([]);
      }
    },
  );

  it("un recorrido Completo sin un flujo deja soluciones sin paso", () => {
    const completo = recorridoDe("completo");
    const sinProveedor = {
      ...completo,
      flujos: completo.flujos.filter((f) => f.id !== "proveedor"),
    };
    expect(solucionesSinPaso(sinProveedor)).toEqual(["portal-de-proveedores"]);
  });

  it("los flujos de espacios y del portal del cliente (sub-plan 12b) son válidos, con un paso por pantalla nueva", () => {
    const oficinas = FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["oficinas-y-salas"];
    const cliente = FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE["app-del-cliente"];
    for (const [clave, flujo] of Object.entries(FLUJOS_ESPACIOS_Y_PORTAL_DEL_CLIENTE)) {
      expect(flujo.id, clave).toBe(clave);
      expect(problemasDeFlujo(flujo), flujo.id).toEqual([]);
    }
    expect(oficinas.pasos.map((p) => [p.ruta, p.usuarioId])).toEqual([
      ["/espacios/plano", "usr-009"],
      ["/espacios/oficinas", "usr-009"],
      ["/espacios/recepcion", "usr-009"],
    ]);
    expect(cliente.pasos.map((p) => [p.ruta, p.usuarioId, p.requiereTambien])).toEqual([
      ["/portales/cliente", "usr-018", ["erp-de-plazas"]],
      [
        "/portales/cliente/rentas",
        "usr-018",
        ["cobranza-de-rentas", "pagos-y-conciliacion"],
      ],
      ["/portales/cliente/estado-de-cuenta", "usr-018", ["credito-y-estado-de-cuenta"]],
      ["/portales/cliente/casos", "usr-018", ["erp-de-plazas"]],
      ["/portales/cliente/salas", "usr-018", ["plano-de-espacios"]],
    ]);
    const paquetesCon = (flujo: FlujoDeRecorrido) =>
      PAQUETES.filter((p) => recorridoDe(p.id).flujos.includes(flujo)).map((p) => p.id);
    expect(paquetesCon(oficinas)).toEqual(["constructora", "plazas", "completo"]);
    expect(paquetesCon(cliente)).toEqual(["plazas", "completo"]);
    expect(
      recorridoDe("completo").flujos.flatMap((f) => f.pasos.map((p) => p.solucion)),
    ).toEqual(
      expect.arrayContaining([
        "plano-de-espacios",
        "alta-de-espacio",
        "recepcion-y-check-in",
        "app-del-cliente",
      ]),
    );
  });

  it("el flujo del punto de venta (sub-plan 14) es válido, con un paso por pantalla nueva, y lo traen Distribuidora y Completo", () => {
    const flujo = FLUJOS_PUNTO_DE_VENTA["punto-de-venta"];
    expect(flujo.id).toBe("punto-de-venta");
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.usuarioId])).toEqual([
      ["/punto-de-venta/caja", "usr-019"],
      ["/punto-de-venta/mostrador", "usr-019"],
      ["/punto-de-venta/venta-rapida", "usr-019"],
      ["/punto-de-venta/caja", "usr-019"],
      ["/punto-de-venta/balanceo", "usr-009"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["distribuidora", "completo"]);
  });

  it("el flujo de comercio exterior (sub-plan 15) es válido, con un paso por pantalla nueva, y lo traen los paquetes con Campo y logística, no Plazas", () => {
    const flujo = FLUJOS_COMERCIO_EXTERIOR["comercio-exterior"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/comercio-exterior/embarques", "embarques", "usr-006"],
      ["/comercio-exterior/expedientes", "expedientes-aduanales", "usr-006"],
      ["/comercio-exterior/costos", "costos-logisticos", "usr-003"],
    ]);
    const pasos: readonly PasoDeRecorrido[] = flujo.pasos;
    expect(pasos.every((p) => p.requiereTambien === undefined)).toBe(true);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual([
      "constructora",
      "distribuidora",
      "servicios-industriales",
      "completo",
    ]);
    expect(recorridoDe("plazas").flujos.some((f) => f.id === flujo.id)).toBe(false);
    const delCompleto = recorridoDe("completo").flujos.flatMap((f) =>
      f.pasos.map((p) => p.solucion),
    );
    expect(delCompleto).toEqual(
      expect.arrayContaining(["embarques", "expedientes-aduanales", "costos-logisticos"]),
    );
  });

  it("los flujos de servicios (sub-plan 16) son válidos, con un paso por pantalla nueva, en los paquetes que traen cada solución", () => {
    for (const [clave, flujo] of Object.entries(FLUJOS_SERVICIOS)) {
      expect(flujo.id).toBe(clave);
      expect(problemasDeFlujo(flujo), clave).toEqual([]);
    }
    expect(
      FLUJOS_SERVICIOS.servicios.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId]),
    ).toEqual([
      ["/proyectos/servicios", "servicios-activos", "usr-001"],
      ["/proyectos/expedientes", "expediente-por-servicio", "usr-001"],
      ["/proyectos/riesgo", "riesgo-economico", "usr-001"],
    ]);
    expect(
      FLUJOS_SERVICIOS.eficiencia.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId]),
    ).toEqual([["/tablero/eficiencia", "eficiencia-semanal", "usr-001"]]);
    const paquetesCon = (flujo: FlujoDeRecorrido) =>
      PAQUETES.filter((p) => recorridoDe(p.id).flujos.includes(flujo)).map((p) => p.id);
    expect(paquetesCon(FLUJOS_SERVICIOS.servicios)).toEqual([
      "constructora",
      "servicios-industriales",
      "completo",
    ]);
    expect(paquetesCon(FLUJOS_SERVICIOS.eficiencia)).toEqual([
      "constructora",
      "distribuidora",
      "plazas",
      "completo",
    ]);
    const delCompleto = recorridoDe("completo").flujos.flatMap((f) =>
      f.pasos.map((p) => p.solucion),
    );
    expect(delCompleto).toEqual(
      expect.arrayContaining([
        "servicios-activos",
        "expediente-por-servicio",
        "riesgo-economico",
        "eficiencia-semanal",
      ]),
    );
  });

  it("el flujo de personal (sub-plan 16b) es válido, con un paso por pantalla nueva, y lo traen Servicios industriales y Completo", () => {
    const flujo = FLUJOS_PERSONAL.personal;
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/personal/plantilla", "personal-y-capacitacion", "usr-001"],
      ["/personal/capacitacion", "personal-y-capacitacion", "usr-001"],
      ["/personal/capacitacion", "personal-y-capacitacion", "usr-015"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["servicios-industriales", "completo"]);
    expect(recorridoDe("constructora").flujos.some((f) => f.id === flujo.id)).toBe(false);
  });

  it("el flujo de los copilotos (sub-plan 18) es válido, con un paso por pantalla nueva, y lo traen Constructora, Distribuidora, Servicios industriales y Completo, no Plazas", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_COPILOTOS.copilotos;
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(
      flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId, p.requiereTambien]),
    ).toEqual([
      ["/copiloto/operacion", "copiloto-operacion", "usr-001", undefined],
      ["/copiloto/abasto", "copiloto-abasto", "usr-006", ["inventario-visual"]],
      ["/copiloto/comercial", "copiloto-comercial", "usr-010", ["agenda-priorizada"]],
      ["/copiloto/comercial", "copiloto-comercial", "usr-009", ["ventas-y-crm"]],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual([
      "constructora",
      "distribuidora",
      "servicios-industriales",
      "completo",
    ]);
  });

  it("cada paquete enseña solo los pasos de los copilotos cuya fuente prende (sub-plan 18)", () => {
    const pasosVisibles = (paquete: (typeof PAQUETES)[number]["id"]) =>
      vistaDeRecorrido({
        recorrido: recorridoDe(paquete),
        activas: solucionesDePaquete(paquete, MODULOS),
        vistos: [],
        modulos: MODULOS,
      })
        .flujos.filter((f) => f.id === "copilotos")
        .flatMap((f) => f.pasos.map((p) => p.paso.id));
    expect(pasosVisibles("constructora")).toEqual(["focos-rojos", "que-comprar"]);
    expect(pasosVisibles("servicios-industriales")).toEqual(["focos-rojos"]);
    const todos = ["focos-rojos", "que-comprar", "que-hago-hoy", "mi-equipo"];
    expect(pasosVisibles("distribuidora")).toEqual(todos);
    expect(pasosVisibles("completo")).toEqual(todos);
  });

  it("los flujos fiscal y de inteligencia (sub-plan 18b) son válidos y cada uno está solo en los paquetes que prenden su solución", () => {
    const CASOS: readonly {
      flujo: FlujoDeRecorrido;
      solucion: IdSolucion;
      ruta: string;
      usuarioId: string;
      paquetes: readonly string[];
    }[] = [
      {
        flujo: FLUJOS_FISCAL_E_INTELIGENCIA["gestion-fiscal"],
        solucion: "gestion-fiscal",
        ruta: "/copiloto/fiscal",
        usuarioId: "usr-005",
        paquetes: ["constructora", "distribuidora", "plazas", "completo"],
      },
      {
        flujo: FLUJOS_FISCAL_E_INTELIGENCIA.inteligencia,
        solucion: "centro-de-inteligencia",
        ruta: "/copiloto/inteligencia",
        usuarioId: "usr-009",
        paquetes: ["constructora", "distribuidora", "servicios-industriales", "completo"],
      },
    ];
    for (const { flujo, solucion, ruta, usuarioId, paquetes } of CASOS) {
      expect(problemasDeFlujo(flujo)).toEqual([]);
      expect(flujo.pasos.length, flujo.id).toBe(2);
      for (const paso of flujo.pasos) {
        expect(paso, `${flujo.id}/${paso.id}`).toMatchObject({
          ruta,
          solucion,
          usuarioId,
        });
      }
      const conElFlujo = PAQUETES.map((p) => p.id).filter((id) =>
        recorridoDe(id).flujos.includes(flujo),
      );
      const conLaSolucion = PAQUETES.map((p) => p.id).filter((id) =>
        solucionesDePaquete(id, MODULOS).includes(solucion),
      );
      expect(conElFlujo, flujo.id).toEqual(paquetes);
      expect(conLaSolucion, flujo.id).toEqual(paquetes);
    }
  });

  it("el flujo de ganadería (sub-plan 19) es válido, con un paso por pantalla, y solo lo trae Completo", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_GANADERIA["ganaderia-engorda"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/ganaderia/corrales", "proyeccion-y-reimplante", "usr-001"],
      ["/ganaderia/alimentacion", "alimentacion", "usr-001"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["completo"]);
  });

  it("el flujo de compra y cierre de ganadería (sub-plan 19b) es válido, con un paso por pantalla, y solo lo trae Completo", () => {
    const flujo: FlujoDeRecorrido =
      FLUJOS_GANADERIA_COMPRA_Y_CIERRE["ganaderia-compra-y-cierre"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/ganaderia/simulador", "simulador-de-compra", "usr-001"],
      ["/ganaderia/cierre", "cierre-de-ciclo", "usr-001"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["completo"]);
  });

  it("el flujo del portal de inversionistas (sub-plan 20) es válido, con un paso por pantalla como usr-020, y lo traen Plazas e inmobiliarias y Completo", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_INVERSIONISTAS["portal-de-inversionistas"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/portales/inversionista", "portal-de-inversionistas", "usr-020"],
      ["/portales/inversionista/movimientos", "portal-de-inversionistas", "usr-020"],
      ["/portales/inversionista/reportes", "portal-de-inversionistas", "usr-020"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["plazas", "completo"]);
  });

  it("el flujo de la app de salud (sub-plan 20b) es válido, con un paso por pantalla como usr-021, y lo traen Plazas e inmobiliarias y Completo", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_SALUD["app-de-salud"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.titulo).toBe("El paciente en su teléfono");
    expect(flujo.gancho.length).toBeGreaterThan(0);
    expect(flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId])).toEqual([
      ["/portales/salud", "app-de-salud", "usr-021"],
      ["/portales/salud/citas", "app-de-salud", "usr-021"],
      ["/portales/salud/tratamiento", "app-de-salud", "usr-021"],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(["plazas", "completo"]);
  });

  it("el flujo de la sincronización con ERP externo (sub-plan 20c) es válido, está en los cinco paquetes y solo el paso de pólizas exige Contabilidad", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_INTEGRACIONES["sincronizacion-erp-externo"];
    expect(problemasDeFlujo(flujo)).toEqual([]);
    expect(flujo.titulo).toBe("Sin recapturar en su ERP de siempre");
    expect(flujo.gancho.length).toBeGreaterThan(0);
    expect(
      flujo.pasos.map((p) => [p.ruta, p.solucion, p.usuarioId, p.requiereTambien]),
    ).toEqual([
      [
        "/administracion/integraciones",
        "sincronizacion-erp-externo",
        "usr-002",
        undefined,
      ],
      [
        "/administracion/integraciones",
        "sincronizacion-erp-externo",
        "usr-002",
        ["contabilidad"],
      ],
    ]);
    const paquetesCon = PAQUETES.filter((p) =>
      recorridoDe(p.id).flujos.includes(flujo),
    ).map((p) => p.id);
    expect(paquetesCon).toEqual(PAQUETES.map((p) => p.id));
  });

  it("el flujo de plazas (sub-plan 21d) gana el análisis de terrenos, con su ruta y su solución", () => {
    const flujo: FlujoDeRecorrido = FLUJOS_OLEADA_1.plazas;
    expect(problemasDeFlujo(flujo)).toEqual([]);
    const paso = flujo.pasos.find((p) => p.id === "analisis-de-terrenos");
    expect(paso).toMatchObject({
      ruta: "/inmuebles/analisis-de-terrenos",
      solucion: "terrenos-y-lotes",
    });
    const pantalla = resolverRuta("/inmuebles/analisis-de-terrenos", MODULOS);
    expect(pantalla?.modulo.id).toBe("inmuebles");
    expect(pantalla?.item.solucion).toBe(paso?.solucion);
    expect(flujo.pasos.map((p) => p.id).slice(-2)).toEqual([
      "terrenos",
      "analisis-de-terrenos",
    ]);
  });
});
