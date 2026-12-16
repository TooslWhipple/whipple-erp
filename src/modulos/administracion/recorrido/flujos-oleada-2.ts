import type { FlujoDeRecorrido } from "./tipos";

/*
 * Flujos del Recorrido de demo que citan pantallas de la oleada 2. Algunos
 * también pasan por pantallas originales o de la oleada 1, en el orden en que
 * se enseñan. La clave de cada flujo es su id; `datos.ts` los arma por
 * paquete.
 */
export const FLUJOS_OLEADA_2 = {
  obra: {
    id: "obra",
    titulo: "Obra de punta a punta",
    gancho:
      "Del primer peso presupuestado al dinero por cobrar, todo en un solo sistema.",
    pasos: [
      {
        id: "proyecto",
        ruta: "/proyectos",
        solucion: "proyectos-y-presupuesto",
        usuarioId: "usr-007",
        queHacer: "Abre un proyecto y muestra su presupuesto contra lo gastado.",
        frase:
          "Aquí nace la obra: el presupuesto queda ligado a todo lo que se compre y se cobre.",
      },
      {
        id: "corte",
        ruta: "/obra",
        solucion: "control-de-obra",
        usuarioId: "usr-008",
        queHacer:
          "Abre una obra, captura el avance del corte de la semana y registra su estimación.",
        frase:
          "El residente captura el avance desde la obra y nadie lo vuelve a teclear.",
      },
      {
        id: "requisicion",
        ruta: "/compras/requisiciones",
        solucion: "compras",
        usuarioId: "usr-008",
        queHacer: "Crea una requisición de material para esa obra y envíala a aprobar.",
        frase:
          "Lo que la obra necesita se pide aquí, con el nombre de la obra y de quien lo pide.",
      },
      {
        id: "aprobacion",
        ruta: "/compras/requisiciones",
        solucion: "compras",
        usuarioId: "usr-006",
        queHacer: "Entra como compras, aprueba la requisición y pulsa «Generar orden».",
        frase:
          "Compras revisa lo pedido y, con un clic, lo convierte en orden de compra.",
      },
      {
        id: "orden",
        ruta: "/compras/ordenes",
        solucion: "compras",
        usuarioId: "usr-006",
        queHacer: "Abre la orden generada y revisa su proveedor y su total.",
        frase: "La orden queda amarrada a la obra y al proveedor que compras eligió.",
      },
      {
        id: "pedido",
        ruta: "/compras/pedidos",
        solucion: "pedidos-y-backorder",
        usuarioId: "usr-006",
        queHacer: "Revisa la fecha prometida y lo que falta por entregar.",
        frase: "Sabe qué pedido va tarde antes de que la obra se detenga.",
      },
      {
        id: "recepcion",
        ruta: "/compras/recepciones",
        solucion: "recepcion-de-mercancia",
        usuarioId: "usr-006",
        queHacer: "Recibe una entrega parcial y captura lo que llegó.",
        frase:
          "Lo que llega se compara contra lo pedido, y lo que falta queda pendiente.",
      },
      {
        id: "existencias",
        ruta: "/inventario/existencias",
        solucion: "inventario-y-almacenes",
        usuarioId: "usr-006",
        queHacer: "Busca el material recibido y ve su existencia.",
        frase: "El almacén se actualiza al recibir; nadie lo captura dos veces.",
      },
      {
        id: "por-pagar",
        ruta: "/finanzas/cuentas-por-pagar",
        solucion: "cuentas-por-cobrar-y-pagar",
        usuarioId: "usr-003",
        queHacer:
          "Busca una cuenta por pagar que nació de una orden ya recibida y facturada, y su vencimiento.",
        frase:
          "Finanzas ve lo que debe y cuándo vence, ligado a la orden de compra que lo originó.",
      },
      {
        id: "estimacion",
        ruta: "/obra",
        solucion: "control-de-obra",
        usuarioId: "usr-007",
        queHacer:
          "Entra como coordinador y autoriza la estimación que registró el residente.",
        frase:
          "El coordinador autoriza con lo que el residente capturó, sin papeles de por medio.",
      },
      {
        id: "por-cobrar",
        ruta: "/finanzas/cuentas-por-cobrar",
        solucion: "cuentas-por-cobrar-y-pagar",
        usuarioId: "usr-003",
        queHacer: "Muestra la cartera por cobrar de la empresa.",
        frase: "Y aquí está lo que el cliente debe, en el mismo sistema que la obra.",
      },
      {
        id: "tablero",
        ruta: "/tablero",
        solucion: "tablero-ejecutivo",
        usuarioId: "usr-001",
        queHacer: "Cierra con el tablero del director.",
        frase: "El director ve obra, compras y finanzas en una sola pantalla.",
      },
    ],
  },
  "factura-poliza": {
    id: "factura-poliza",
    titulo: "De la factura a la póliza",
    gancho:
      "Es el gancho con el contador: la factura llega del SAT y su póliza queda lista para confirmar con un clic.",
    pasos: [
      {
        id: "buzon",
        ruta: "/finanzas/buzon-sat",
        solucion: "buzon-sat",
        usuarioId: "usr-003",
        queHacer:
          "Registra una factura recibida de un proveedor que ya está en el catálogo (si no, el sistema pide darlo de alta); la conexión es de demostración.",
        frase: "La factura entra desde el SAT; nadie la captura a mano.",
      },
      {
        id: "bandeja",
        ruta: "/bandeja",
        solucion: "alertas-y-mi-bandeja",
        usuarioId: "usr-005",
        queHacer: "Entra como contador: en Mi bandeja aparece la póliza por confirmar.",
        frase: "El contador no busca nada: el sistema le avisa lo que tiene pendiente.",
      },
      {
        id: "por-confirmar",
        ruta: "/contabilidad/polizas-por-confirmar",
        solucion: "contabilidad-automatica",
        usuarioId: "usr-005",
        queHacer: "Abre la póliza propuesta y pulsa Confirmar.",
        frase:
          "El sistema propone la póliza completa; el contador solo la revisa y la confirma con un clic.",
        porValidar: true,
      },
      {
        id: "estatus",
        ruta: "/contabilidad/operaciones",
        solucion: "contabilidad-automatica",
        usuarioId: "usr-005",
        queHacer: "Abre la operación y ve su estado «Póliza generada».",
        frase: "Cada operación dice en qué punto va y cuál ya tiene su póliza generada.",
      },
      {
        id: "poliza",
        ruta: "/contabilidad/polizas",
        solucion: "contabilidad",
        usuarioId: "usr-005",
        queHacer: "Busca la póliza ya confirmada y abre sus movimientos.",
        frase: "Queda en la contabilidad del mes, cuadrada y lista para el cierre.",
      },
    ],
  },
  cobranza: {
    id: "cobranza",
    titulo: "Del cobro al banco y a los indicadores",
    gancho:
      "El dinero se cobra, se concilia y se mide solo: la cartera sana se ve en los indicadores.",
    pasos: [
      {
        id: "multiforma",
        ruta: "/finanzas/cobranza",
        solucion: "cobranza-multiforma",
        usuarioId: "usr-003",
        queHacer: "Registra un cobro en efectivo y emite su ticket.",
        frase:
          "El asesor cobra en efectivo, cheque o transferencia y el cliente se lleva su ticket.",
        porValidar: true,
      },
      {
        id: "cierre",
        ruta: "/finanzas/cierre-diario",
        solucion: "cierre-diario-del-asesor",
        usuarioId: "usr-003",
        queHacer: "Cierra el día de un asesor.",
        frase: "Al terminar el día se sabe cuánto cobró cada asesor y cuánto entregó.",
        porValidar: true,
      },
      {
        id: "conciliacion",
        ruta: "/finanzas/conciliacion",
        solucion: "pagos-y-conciliacion",
        usuarioId: "usr-003",
        queHacer:
          "Ejecuta la conciliación y señala los depósitos aplicados y los sin identificar.",
        frase:
          "Los depósitos del banco se aplican a la factura correcta sin que nadie los busque.",
      },
      {
        id: "ligas",
        ruta: "/finanzas/ligas-de-pago",
        solucion: "pagos-y-conciliacion",
        usuarioId: "usr-003",
        queHacer: "Crea una liga de pago y envíala (conexión de demostración).",
        frase: "El cliente paga con una liga o con su CLABE y el pago se aplica solo.",
      },
      {
        id: "automatica",
        ruta: "/finanzas/cobranza-automatica",
        solucion: "cobranza-automatica",
        usuarioId: "usr-003",
        queHacer: "Muestra las reglas y ejecuta la cobranza.",
        frase:
          "El sistema recuerda el pago por WhatsApp o correo, antes y después del vencimiento.",
        porValidar: true,
      },
      {
        id: "solicitudes",
        ruta: "/finanzas/solicitudes-de-credito",
        solucion: "solicitudes-de-credito",
        usuarioId: "usr-003",
        queHacer: "Abre una solicitud pendiente y resuélvela.",
        frase: "El crédito se pide, se revisa y se aprueba con su historial a la vista.",
        porValidar: true,
      },
      {
        id: "credito",
        ruta: "/finanzas/credito",
        solucion: "credito-y-estado-de-cuenta",
        usuarioId: "usr-003",
        queHacer: "Abre el estado de cuenta de un cliente y su línea disponible.",
        frase: "Antes de vender a crédito se ve cuánto puede deber el cliente.",
        porValidar: true,
      },
      {
        id: "recuperacion",
        ruta: "/finanzas/hojas-de-recuperacion",
        solucion: "hojas-de-recuperacion",
        usuarioId: "usr-003",
        queHacer: "Abre la hoja de una cuenta vencida.",
        frase: "La cuenta difícil tiene responsable, seguimiento y saldo recuperado.",
        porValidar: true,
      },
      {
        id: "indicadores",
        ruta: "/contabilidad/indicadores",
        solucion: "contabilidad",
        usuarioId: "usr-005",
        queHacer: "Muestra los días de cobro y la cartera vencida.",
        frase:
          "Los números de contabilidad y de cobranza son los mismos: el cobro tarda entre 40 y 65 días.",
      },
    ],
  },
  abasto: {
    id: "abasto",
    titulo: "Abasto sin sorpresas",
    gancho: "Saber qué comprar, qué llegó, qué se dañó y qué proveedor cumple.",
    pasos: [
      {
        id: "mrp",
        ruta: "/compras/planeacion",
        solucion: "planeacion-mrp",
        usuarioId: "usr-006",
        queHacer: "Revisa los productos en riesgo de agotarse y pide la orden sugerida.",
        frase: "El sistema dice qué comprar y cuánto, antes de quedarse sin producto.",
        porValidar: true,
      },
      {
        id: "pedidos",
        ruta: "/compras/pedidos",
        solucion: "pedidos-y-backorder",
        usuarioId: "usr-006",
        queHacer: "Cambia la etapa de un pedido y su fecha prometida.",
        frase: "Cada pedido tiene su etapa y su fecha; lo atrasado se marca solo.",
      },
      {
        id: "recepcion",
        ruta: "/compras/recepciones",
        solucion: "recepcion-de-mercancia",
        usuarioId: "usr-006",
        queHacer: "Recibe mercancía con su costeo y sus etiquetas.",
        frase: "Al recibir se calcula el costo real y se imprimen las etiquetas.",
      },
      {
        id: "llegadas",
        ruta: "/compras/llegadas",
        solucion: "recepcion-con-documentos",
        usuarioId: "usr-006",
        queHacer: "Registra la llegada de un camión con su guía y su foto.",
        frase: "La guía y la foto de la llegada quedan con la orden.",
      },
      {
        id: "discrepancias",
        ruta: "/finanzas/discrepancias",
        solucion: "discrepancias-de-facturas",
        usuarioId: "usr-003",
        queHacer: "Abre una orden con diferencia entre lo recibido y lo facturado.",
        frase: "Lo que el proveedor factura se compara con lo que realmente llegó.",
      },
      {
        id: "danada",
        ruta: "/inventario/danados",
        solucion: "mercancia-danada",
        usuarioId: "usr-006",
        queHacer: "Registra un daño y ve el cargo al proveedor.",
        frase: "El daño se le cobra al proveedor; no se pierde.",
      },
      {
        id: "visual",
        ruta: "/inventario/cobertura",
        solucion: "inventario-visual",
        usuarioId: "usr-006",
        queHacer: "Revisa la cobertura por producto y pide reposición.",
        frase: "Se ve de un vistazo qué producto alcanza para cuántos días.",
      },
      {
        id: "cascos",
        ruta: "/inventario/cascos",
        solucion: "control-de-cascos",
        usuarioId: "usr-006",
        queHacer: "Registra la devolución de cascos de un cliente.",
        frase: "Los envases prestados se controlan: quién los tiene y desde cuándo.",
        porValidar: true,
      },
      {
        id: "scorecard",
        ruta: "/compras/scorecard",
        solucion: "scorecard-de-proveedores",
        usuarioId: "usr-006",
        queHacer: "Compara a los proveedores por cumplimiento.",
        frase: "Se sabe qué proveedor cumple y cuál no, con datos.",
        porValidar: true,
      },
    ],
  },
  clientes: {
    id: "clientes",
    titulo: "Conocer y atender al cliente",
    gancho:
      "Un cliente, una sola ficha: lo que compra, lo que debe y a quién avisarle hoy.",
    pasos: [
      {
        id: "cliente360",
        ruta: "/catalogos/cliente-360",
        solucion: "cliente-360",
        usuarioId: "usr-009",
        queHacer: "Abre la ficha de un cliente con sus compras, su crédito y su riesgo.",
        frase: "Todo lo del cliente está en una sola ficha.",
        porValidar: true,
      },
      {
        id: "identidad",
        ruta: "/catalogos/identidad",
        solucion: "identidad-unica-de-cliente",
        usuarioId: "usr-001",
        queHacer: "Resuelve un registro que parece un cliente repetido.",
        frase: "El mismo cliente no se da de alta dos veces.",
        porValidar: true,
      },
      {
        id: "agenda",
        ruta: "/ventas/agenda",
        solucion: "agenda-priorizada",
        usuarioId: "usr-010",
        queHacer: "Muestra la agenda del día y por qué sale cada actividad.",
        frase: "El vendedor sabe a quién atender primero y por qué.",
        porValidar: true,
      },
      {
        id: "cotizaciones",
        ruta: "/ventas/cotizaciones",
        solucion: "ventas-y-crm",
        usuarioId: "usr-010",
        queHacer: "Abre una cotización de un cliente.",
        frase: "Cotiza en minutos, con los precios del catálogo.",
      },
      {
        id: "avisos",
        ruta: "/ventas/avisos",
        solucion: "avisos-por-whatsapp",
        usuarioId: "usr-010",
        queHacer: "Revisa el borrador de aviso y envíalo (conexión de demostración).",
        frase:
          "El cliente recibe su aviso por WhatsApp; el vendedor solo lo revisa y lo envía.",
        porValidar: true,
      },
    ],
  },
  proveedor: {
    id: "proveedor",
    titulo: "El proveedor se atiende solo",
    gancho:
      "El proveedor consulta sus pedidos, facturas y pagos sin llamar por teléfono.",
    pasos: [
      {
        id: "inicio",
        ruta: "/portales/proveedor",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Entra como proveedor y muestra su resumen.",
        frase: "El proveedor ve en una pantalla lo que le deben y lo que le piden.",
      },
      {
        id: "pedidos",
        ruta: "/portales/proveedor/pedidos",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Abre un pedido y avisa una nueva fecha de entrega.",
        frase: "Avisa él mismo cuándo entrega; la empresa ya no lo persigue.",
        requiereTambien: ["pedidos-y-backorder"],
      },
      {
        id: "catalogo",
        ruta: "/portales/proveedor/catalogo",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Muestra los artículos que surte.",
        frase: "Ve su propio catálogo, con las claves de la empresa.",
      },
      {
        id: "facturas",
        ruta: "/portales/proveedor/facturas",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Muestra sus facturas y su estado de pago.",
        frase: "Sabe qué factura está pagada y cuál sigue pendiente.",
      },
      {
        id: "estado-de-cuenta",
        ruta: "/portales/proveedor/estado-de-cuenta",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Muestra los cobros recibidos.",
        frase: "Su estado de cuenta está al día, sin pedirlo por correo.",
      },
      {
        id: "danos",
        ruta: "/portales/proveedor/danos",
        solucion: "portal-de-proveedores",
        usuarioId: "usr-016",
        queHacer: "Muestra los daños y el cargo que le tocan.",
        frase: "Ve qué mercancía regresó dañada y cuánto se le descuenta, con su motivo.",
        requiereTambien: ["mercancia-danada"],
      },
    ],
  },
} satisfies Record<string, FlujoDeRecorrido>;
