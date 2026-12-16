import { describe, expect, it } from "vitest";

import { MODULOS } from "@/modulos/registro";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { PAQUETES } from "@/nucleo/modulos/paquetes";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import {
  SOLUCIONES,
  solucionesDisponibles,
  type IdSolucion,
} from "@/nucleo/modulos/soluciones";
import { semillaRoles, semillaUsuarios } from "@/nucleo/sesion/semilla";

import { RECORRIDOS, recorridoDe } from "./datos";
import { FLUJOS_OLEADA_1 } from "./flujos-oleada-1";
import { FLUJOS_OLEADA_2 } from "./flujos-oleada-2";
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
  const requeridas = paso.requiereTambien ?? [];
  for (const [i, id] of requeridas.entries()) {
    if (!disponibles.has(id)) {
      problemas.push(`${donde}: requiere ${id}, que no está disponible`);
    }
    if (id === paso.solucion) {
      problemas.push(`${donde}: requiere su propia solución ${id}`);
    }
    if (requeridas.indexOf(id) !== i) {
      problemas.push(`${donde}: requiere ${id} dos veces`);
    }
  }
  problemas.push(...problemasDeTexto(`${donde} qué hacer`, paso.queHacer));
  problemas.push(...problemasDeTexto(`${donde} frase`, paso.frase));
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

const TODOS_LOS_FLUJOS: readonly FlujoDeRecorrido[] = [
  ...Object.values(FLUJOS_OLEADA_1),
  ...Object.values(FLUJOS_OLEADA_2),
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
    const enConstruccion = SOLUCIONES.map((s) => s.id).find((id) => !disponibles.has(id));
    expect(enConstruccion).toBeDefined();
    if (enConstruccion) {
      expect(
        problemasDeFlujo(flujoCon({ ...PASO_VALIDO, requiereTambien: [enConstruccion] })),
      ).toEqual([`prueba/ordenes: requiere ${enConstruccion}, que no está disponible`]);
    }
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

  it("el recorrido Completo cita toda solución con pantalla en el menú", () => {
    expect(solucionesSinPaso(recorridoDe("completo"))).toEqual([]);
  });

  it("un recorrido Completo sin un flujo deja soluciones sin paso", () => {
    const completo = recorridoDe("completo");
    const sinProveedor = {
      ...completo,
      flujos: completo.flujos.filter((f) => f.id !== "proveedor"),
    };
    expect(solucionesSinPaso(sinProveedor)).toEqual(["portal-de-proveedores"]);
  });
});
