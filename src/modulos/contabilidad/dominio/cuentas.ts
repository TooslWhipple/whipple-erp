import type {
  CuentaContable,
  MarcaIndicador,
  Naturaleza,
  Poliza,
  RubroCuenta,
  TipoCuenta,
} from "./tipos";

/**
 * Códigos de las cuentas de sistema (decisión 2): las usan las pólizas
 * automáticas, no se desactivan y no cambian de código, tipo ni naturaleza.
 * Ningún otro archivo escribe estos números: todos los leen de aquí.
 */
export const CUENTAS_DE_SISTEMA = {
  CAJA: "1101",
  BANCOS: "1102",
  CLIENTES: "1201",
  IVA_ACREDITABLE: "1203",
  PROVEEDORES: "2101",
  IVA_TRASLADADO: "2103",
  VENTAS: "4101",
  COSTO_MATERIALES: "5101",
  COSTO_MANO_DE_OBRA: "5102",
  GASTOS_GENERALES: "6101",
} as const;

export type CuentaDeSistema = keyof typeof CUENTAS_DE_SISTEMA;

const CODIGOS_DE_SISTEMA: ReadonlySet<string> = new Set(
  Object.values(CUENTAS_DE_SISTEMA),
);

export const TIPOS_CUENTA: readonly TipoCuenta[] = [
  "ACTIVO",
  "PASIVO",
  "CAPITAL",
  "INGRESO",
  "COSTO",
  "GASTO",
];

export const ETIQUETA_TIPO_CUENTA: Record<TipoCuenta, string> = {
  ACTIVO: "Activo",
  PASIVO: "Pasivo",
  CAPITAL: "Capital",
  INGRESO: "Ingreso",
  COSTO: "Costo",
  GASTO: "Gasto",
};

export const NATURALEZAS: readonly Naturaleza[] = ["DEUDORA", "ACREEDORA"];

export const ETIQUETA_NATURALEZA: Record<Naturaleza, string> = {
  DEUDORA: "Deudora",
  ACREEDORA: "Acreedora",
};

/** Naturaleza habitual de cada tipo: la que propone el formulario. */
export const NATURALEZA_DE_TIPO: Record<TipoCuenta, Naturaleza> = {
  ACTIVO: "DEUDORA",
  PASIVO: "ACREEDORA",
  CAPITAL: "ACREEDORA",
  INGRESO: "ACREEDORA",
  COSTO: "DEUDORA",
  GASTO: "DEUDORA",
};

export const RUBROS: readonly RubroCuenta[] = [
  "ACTIVO_CIRCULANTE",
  "ACTIVO_NO_CIRCULANTE",
  "PASIVO_CORTO_PLAZO",
  "PASIVO_LARGO_PLAZO",
  "CAPITAL",
  "RESULTADOS",
];

export const ETIQUETA_RUBRO: Record<RubroCuenta, string> = {
  ACTIVO_CIRCULANTE: "Activo circulante",
  ACTIVO_NO_CIRCULANTE: "Activo no circulante",
  PASIVO_CORTO_PLAZO: "Pasivo de corto plazo",
  PASIVO_LARGO_PLAZO: "Pasivo de largo plazo",
  CAPITAL: "Capital",
  RESULTADOS: "Resultados",
};

/** Rubros válidos para cada tipo de cuenta. */
export const RUBROS_DE_TIPO: Record<TipoCuenta, readonly RubroCuenta[]> = {
  ACTIVO: ["ACTIVO_CIRCULANTE", "ACTIVO_NO_CIRCULANTE"],
  PASIVO: ["PASIVO_CORTO_PLAZO", "PASIVO_LARGO_PLAZO"],
  CAPITAL: ["CAPITAL"],
  INGRESO: ["RESULTADOS"],
  COSTO: ["RESULTADOS"],
  GASTO: ["RESULTADOS"],
};

export const MARCAS_INDICADOR: readonly MarcaIndicador[] = [
  "BANCOS",
  "CLIENTES",
  "INVENTARIO",
  "ANTICIPOS_PROVEEDORES",
  "PAGOS_ANTICIPADOS",
  "GASTOS_FINANCIEROS",
  "PRODUCTOS_FINANCIEROS",
];

export const ETIQUETA_MARCA: Record<MarcaIndicador, string> = {
  BANCOS: "Bancos",
  CLIENTES: "Clientes",
  INVENTARIO: "Inventario",
  ANTICIPOS_PROVEEDORES: "Anticipos a proveedores",
  PAGOS_ANTICIPADOS: "Pagos anticipados",
  GASTOS_FINANCIEROS: "Gastos financieros",
  PRODUCTOS_FINANCIEROS: "Productos financieros",
};

/** Una cuenta de sistema se reconoce por su código, que no puede cambiar. */
export function esCuentaDeSistema(cuenta: Pick<CuentaContable, "codigo">): boolean {
  return CODIGOS_DE_SISTEMA.has(cuenta.codigo);
}

/** La cuenta de sistema de ese nombre en el catálogo, o `undefined` si falta. */
export function cuentaDeSistema(
  clave: CuentaDeSistema,
  cuentas: readonly CuentaContable[],
): CuentaContable | undefined {
  return cuentas.find((cuenta) => cuenta.codigo === CUENTAS_DE_SISTEMA[clave]);
}

export const AVISO_FALTA_CUENTA_DE_SISTEMA =
  "Falta una cuenta de sistema en el catálogo: restablece el catálogo de cuentas.";

/** Al catálogo le falta alguna de las cuentas de sistema que usan las pólizas automáticas. */
export function faltaCuentaDeSistema(cuentas: readonly CuentaContable[]): boolean {
  const codigos = new Set(cuentas.map((cuenta) => cuenta.codigo));
  return [...CODIGOS_DE_SISTEMA].some((codigo) => !codigos.has(codigo));
}

/** Afectable = de último nivel: tiene una cuenta padre en el catálogo. */
export function esAfectable(
  cuenta: Pick<CuentaContable, "padreId">,
  cuentas: readonly CuentaContable[],
): boolean {
  return (
    cuenta.padreId !== undefined && cuentas.some((padre) => padre.id === cuenta.padreId)
  );
}

/** La marca de indicador de la cuenta o, si no tiene, la de su padre. */
export function marcaDe(
  cuenta: CuentaContable,
  porId: ReadonlyMap<string, CuentaContable>,
): MarcaIndicador | undefined {
  if (cuenta.marca) {
    return cuenta.marca;
  }
  return cuenta.padreId ? porId.get(cuenta.padreId)?.marca : undefined;
}

/** Hay alguna póliza vigente (no cancelada) que afecta la cuenta. */
export function tieneMovimientos(cuentaId: string, polizas: readonly Poliza[]): boolean {
  return polizas.some(
    (poliza) =>
      poliza.estado !== "CANCELADA" &&
      poliza.movimientos.some((movimiento) => movimiento.cuentaId === cuentaId),
  );
}

/** Alguna cuenta del catálogo cuelga de esta: es una agrupadora con subcuentas. */
export function tieneSubcuentas(
  cuentaId: string,
  cuentas: readonly CuentaContable[],
): boolean {
  return cuentas.some((cuenta) => cuenta.padreId === cuentaId);
}

export type ResultadoDesactivar = { puede: true } | { puede: false; motivo: string };

/** Una cuenta de sistema o con movimientos no se desactiva; el motivo se muestra tal cual. */
export function puedeDesactivarse(
  cuenta: Pick<CuentaContable, "id" | "codigo">,
  polizas: readonly Poliza[],
): ResultadoDesactivar {
  if (esCuentaDeSistema(cuenta)) {
    return {
      puede: false,
      motivo: "Es una cuenta de sistema: la usan las pólizas automáticas.",
    };
  }
  if (tieneMovimientos(cuenta.id, polizas)) {
    return {
      puede: false,
      motivo: "Tiene movimientos en pólizas vigentes: cancélalas antes de desactivarla.",
    };
  }
  return { puede: true };
}

/** La cuenta tal como se quiere guardar: sin `id` es un alta. */
export type CuentaPropuesta = Pick<
  CuentaContable,
  "codigo" | "nombre" | "tipo" | "naturaleza" | "rubro" | "marca" | "padreId" | "activa"
> & { id?: string };

const CODIGO_NUMERICO = /^\d{1,10}$/;

/** Campo del formulario al que corresponde cada error del catálogo. */
export type CampoCuenta = "codigo" | "nombre" | "tipo" | "rubro" | "padreId";

export interface ErrorDeCuenta {
  campo: CampoCuenta;
  mensaje: string;
}

/**
 * Por qué `candidata` no puede agrupar a `cuenta`; vacío si puede. Es la
 * regla que valida el guardado y la que filtra el selector de cuenta padre.
 */
export function motivosParaNoSerPadre(
  candidata: CuentaContable,
  cuenta: Pick<CuentaPropuesta, "id" | "tipo">,
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): string[] {
  if (candidata.id === cuenta.id) {
    return ["Una cuenta no puede ser su propia cuenta padre."];
  }
  const motivos: string[] = [];
  if (candidata.padreId !== undefined) {
    motivos.push("La cuenta padre ya es subcuenta: el catálogo tiene solo dos niveles.");
  }
  if (esCuentaDeSistema(candidata)) {
    motivos.push("Una cuenta de sistema no agrupa subcuentas.");
  }
  if (tieneMovimientos(candidata.id, polizas)) {
    motivos.push(
      "La cuenta padre tiene movimientos: solo agrupa una cuenta sin movimientos.",
    );
  }
  if (candidata.tipo !== cuenta.tipo) {
    motivos.push("La cuenta padre debe ser del mismo tipo.");
  }
  if (cuenta.id !== undefined && tieneSubcuentas(cuenta.id, cuentas)) {
    motivos.push("Tiene subcuentas: no puede quedar bajo otra cuenta.");
  }
  return motivos;
}

/** `candidata` puede ser la cuenta padre de `cuenta`. */
export function puedeSerPadre(
  candidata: CuentaContable,
  cuenta: Pick<CuentaPropuesta, "id" | "tipo">,
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): boolean {
  return motivosParaNoSerPadre(candidata, cuenta, cuentas, polizas).length === 0;
}

function erroresDePadre(
  cuenta: CuentaPropuesta,
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): string[] {
  if (cuenta.padreId === undefined) {
    return [];
  }
  const padre = cuentas.find((candidata) => candidata.id === cuenta.padreId);
  if (!padre) {
    return ["No se encontró la cuenta padre."];
  }
  return motivosParaNoSerPadre(padre, cuenta, cuentas, polizas);
}

/**
 * Reglas del catálogo al crear o editar una cuenta, con el campo al que
 * corresponde cada una; vacío si se puede guardar.
 */
export function erroresDeCuentaPorCampo(
  cuenta: CuentaPropuesta,
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): ErrorDeCuenta[] {
  const errores: ErrorDeCuenta[] = [];
  const agregar = (campo: CampoCuenta, mensaje: string) =>
    errores.push({ campo, mensaje });
  const codigo = cuenta.codigo.trim();
  if (!CODIGO_NUMERICO.test(codigo)) {
    agregar("codigo", "Escribe un código de solo números (hasta 10 dígitos).");
  } else if (cuentas.some((otra) => otra.id !== cuenta.id && otra.codigo === codigo)) {
    agregar("codigo", `Ya hay una cuenta con el código ${codigo}.`);
  }
  if (cuenta.nombre.trim() === "") {
    agregar("nombre", "Escribe el nombre de la cuenta.");
  }
  if (!RUBROS_DE_TIPO[cuenta.tipo].includes(cuenta.rubro)) {
    agregar("rubro", "El rubro no corresponde al tipo de la cuenta.");
  }

  const original = cuenta.id
    ? cuentas.find((existente) => existente.id === cuenta.id)
    : undefined;
  if (original) {
    const cambiaTipoONaturaleza =
      original.tipo !== cuenta.tipo || original.naturaleza !== cuenta.naturaleza;
    const deSistema = esCuentaDeSistema(original);
    const conMovimientos = tieneMovimientos(original.id, polizas);
    if (deSistema && (original.codigo !== codigo || cambiaTipoONaturaleza)) {
      agregar(
        original.codigo !== codigo ? "codigo" : "tipo",
        "Es una cuenta de sistema: no cambia su código, tipo ni naturaleza.",
      );
    } else if (conMovimientos && cambiaTipoONaturaleza) {
      agregar("tipo", "Tiene movimientos: no cambia su tipo ni su naturaleza.");
    } else if (original.tipo !== cuenta.tipo && tieneSubcuentas(original.id, cuentas)) {
      // Sus subcuentas quedarían bajo un padre de otro tipo.
      agregar("tipo", "Tiene subcuentas: no cambia de tipo.");
    }
    // Quitarle el padre la volvería agrupadora y dejaría de poder afectarse.
    if (
      original.padreId !== undefined &&
      cuenta.padreId === undefined &&
      (deSistema || conMovimientos)
    ) {
      agregar(
        "padreId",
        deSistema
          ? "Una cuenta de sistema siempre es subcuenta."
          : "Tiene movimientos: debe seguir siendo subcuenta.",
      );
    }
  }

  for (const mensaje of erroresDePadre(cuenta, cuentas, polizas)) {
    agregar("padreId", mensaje);
  }
  return errores;
}

/** Los mensajes de `erroresDeCuentaPorCampo`, en lenguaje llano. */
export function erroresDeCuenta(
  cuenta: CuentaPropuesta,
  cuentas: readonly CuentaContable[],
  polizas: readonly Poliza[],
): string[] {
  return erroresDeCuentaPorCampo(cuenta, cuentas, polizas).map((error) => error.mensaje);
}
