"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Bell,
  ChevronDown,
  FileText,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import {
  AccionesFormulario,
  BarraFiltros,
  BarraProgreso,
  BotonImprimir,
  CampoFormulario,
  CampoMoneda,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  GraficaBarras,
  GaleriaEvidencia,
  GraficaLineas,
  HojaDocumento,
  KpiCard,
  KpiRow,
  Mapa,
  MoneyAmount,
  PageHeader,
  PanelDetalle,
  type PinMapa,
  PillsFiltro,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
  TableroKanban,
  Timeline,
  type TonoChip,
  VistaTelefono,
} from "@/components/shared";
import { fotosDeCatalogo, type ArchivoAdjunto } from "@/nucleo/archivos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFecha, formatMoneda, formatMonedaCompacta } from "@/nucleo/formato";
import {
  tonosParaMarca,
  useConfiguracion,
  type Densidad,
  type Tema,
} from "@/nucleo/modulos/configuracion";
import { variablesDeMarca } from "@/nucleo/tema/color";
import { MARCAS_SUGERIDAS } from "@/nucleo/tema/marcas-sugeridas";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ datos de ejemplo */

interface CuentaEjemplo {
  id: string;
  folio: string;
  cliente: string;
  emision: string;
  total: number;
  estado: "PENDIENTE" | "PAGADA" | "VENCIDA" | "PARCIAL" | "CANCELADA";
}

const ESTADO_CUENTA: Record<
  CuentaEjemplo["estado"],
  { etiqueta: string; tono: TonoChip }
> = {
  PENDIENTE: { etiqueta: "Pendiente", tono: "azul" },
  PARCIAL: { etiqueta: "Pago parcial", tono: "ambar" },
  PAGADA: { etiqueta: "Pagada", tono: "verde" },
  VENCIDA: { etiqueta: "Vencida", tono: "rojo" },
  CANCELADA: { etiqueta: "Cancelada", tono: "neutro" },
};

const CLIENTES = [
  "Desarrollos Cumbres, S.A. de C.V.",
  "Inmobiliaria Valle Oriente",
  "Grupo Industrial del Norte",
  "Hospital San Pedro",
  "Constructora Anáhuac",
  "Plaza Comercial Sendero",
];

const ESTADOS: CuentaEjemplo["estado"][] = [
  "PENDIENTE",
  "PAGADA",
  "VENCIDA",
  "PARCIAL",
  "CANCELADA",
];

const CUENTAS: CuentaEjemplo[] = Array.from({ length: 27 }, (_, i) => ({
  id: `cxc-${String(i + 1).padStart(4, "0")}`,
  folio: `A-2026-${String(i + 101).padStart(4, "0")}`,
  cliente: CLIENTES[i % CLIENTES.length],
  emision: `2026-${String((i % 11) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
  total: 18_500 + ((i * 7_919) % 420_000),
  estado: ESTADOS[i % ESTADOS.length],
}));

const COLUMNAS: ColumnDef<CuentaEjemplo>[] = [
  {
    accessorKey: "folio",
    header: "Folio",
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
  },
  {
    accessorKey: "cliente",
    header: "Cliente",
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate">{row.original.cliente}</span>
        <span className="text-xs text-texto-secundario">Crédito a 30 días</span>
      </div>
    ),
  },
  {
    accessorKey: "emision",
    header: "Emisión",
    cell: ({ row }) => formatFecha(row.original.emision),
  },
  {
    accessorKey: "total",
    header: "Total",
    cell: ({ row }) => formatMoneda(row.original.total),
    meta: { alinear: "derecha", etiquetaCsv: "Total (MXN)" },
  },
  {
    accessorKey: "estado",
    header: "Estado",
    cell: ({ row }) => (
      <StatusChip
        tono={ESTADO_CUENTA[row.original.estado].tono}
        etiqueta={ESTADO_CUENTA[row.original.estado].etiqueta}
      />
    ),
    meta: { valorCsv: (fila) => ESTADO_CUENTA[fila.estado].etiqueta },
  },
];

const VENTAS_MENSUALES = [
  { mes: "jul", venta: 2_150_000, meta: 2_400_000, cobrado: 1_900_000 },
  { mes: "ago", venta: 2_480_000, meta: 2_400_000, cobrado: 2_100_000 },
  { mes: "sep", venta: 2_310_000, meta: 2_500_000, cobrado: 2_250_000 },
  { mes: "oct", venta: 2_760_000, meta: 2_500_000, cobrado: 2_300_000 },
  { mes: "nov", venta: 2_920_000, meta: 2_600_000, cobrado: 2_640_000 },
  { mes: "dic", venta: 1_880_000, meta: 2_600_000, cobrado: 1_420_000 },
];

const GASTO_PARTIDAS = [
  { partida: "Cimentación", materiales: 840_000, manoDeObra: 420_000, otros: 90_000 },
  { partida: "Estructura", materiales: 1_260_000, manoDeObra: 610_000, otros: 120_000 },
  { partida: "Instalaciones", materiales: 520_000, manoDeObra: 380_000, otros: 60_000 },
  { partida: "Acabados", materiales: 690_000, manoDeObra: 450_000, otros: 75_000 },
];

const OPCIONES_CLIENTE = CLIENTES.map((nombre, i) => ({
  valor: `cli-${i + 1}`,
  etiqueta: nombre,
  descripcion: `RFC ${["DCU", "IVO", "GIN", "HSP", "CAN", "PCS"][i]}200115AB3`,
}));

interface TarjetaProspecto {
  id: string;
  nombre: string;
  monto: number;
}

/* ------------------------------------------------------------------ piezas de la guía */

function Seccion({
  id,
  titulo,
  descripcion,
  children,
}: {
  id: string;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          {titulo}
        </h2>
        {descripcion ? (
          <p className="text-sm text-texto-secundario">{descripcion}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Muestra({
  titulo,
  children,
  className,
}: {
  titulo: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-texto-secundario">{titulo}</p>
      <div className={cn("flex flex-wrap items-center gap-3", className)}>{children}</div>
    </div>
  );
}

function MuestraColor({
  nombre,
  clase,
  token,
}: {
  nombre: string;
  clase: string;
  token: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn("size-9 shrink-0 rounded-md border border-borde", clase)} />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm text-texto">{nombre}</span>
        <span className="font-mono text-xs text-texto-terciario">{token}</span>
      </span>
    </div>
  );
}

const COLORES: {
  grupo: string;
  items: { nombre: string; clase: string; token: string }[];
}[] = [
  {
    grupo: "Superficies",
    items: [
      { nombre: "Fondo", clase: "bg-fondo", token: "--fondo" },
      { nombre: "Superficie", clase: "bg-superficie", token: "--superficie" },
      {
        nombre: "Superficie hundida",
        clase: "bg-superficie-hundida",
        token: "--superficie-hundida",
      },
      {
        nombre: "Superficie elevada",
        clase: "bg-superficie-elevada",
        token: "--superficie-elevada",
      },
      { nombre: "Borde", clase: "bg-borde", token: "--borde" },
      { nombre: "Borde fuerte", clase: "bg-borde-fuerte", token: "--borde-fuerte" },
    ],
  },
  {
    grupo: "Texto y marca",
    items: [
      { nombre: "Texto", clase: "bg-texto", token: "--texto" },
      {
        nombre: "Texto secundario",
        clase: "bg-texto-secundario",
        token: "--texto-secundario",
      },
      {
        nombre: "Texto terciario",
        clase: "bg-texto-terciario",
        token: "--texto-terciario",
      },
      { nombre: "Marca", clase: "bg-marca", token: "--marca-primario" },
      { nombre: "Marca hover", clase: "bg-marca-hover", token: "--marca-hover" },
      { nombre: "Marca sutil", clase: "bg-marca-sutil", token: "--marca-sutil" },
    ],
  },
  {
    grupo: "Estados",
    items: [
      { nombre: "Éxito", clase: "bg-exito", token: "--exito" },
      { nombre: "Atención", clase: "bg-atencion", token: "--atencion" },
      { nombre: "Peligro", clase: "bg-peligro", token: "--peligro" },
      { nombre: "Información", clase: "bg-informacion", token: "--informacion" },
      { nombre: "Nuevo", clase: "bg-nuevo", token: "--nuevo" },
      { nombre: "Neutro", clase: "bg-neutro", token: "--neutro" },
      { nombre: "Éxito sutil", clase: "bg-exito-sutil", token: "--exito-sutil" },
      { nombre: "Atención sutil", clase: "bg-atencion-sutil", token: "--atencion-sutil" },
      { nombre: "Peligro sutil", clase: "bg-peligro-sutil", token: "--peligro-sutil" },
      {
        nombre: "Información sutil",
        clase: "bg-informacion-sutil",
        token: "--informacion-sutil",
      },
      { nombre: "Nuevo sutil", clase: "bg-nuevo-sutil", token: "--nuevo-sutil" },
      { nombre: "Neutro sutil", clase: "bg-neutro-sutil", token: "--neutro-sutil" },
    ],
  },
  {
    grupo: "Gráficas",
    items: [
      { nombre: "Serie 1 (marca)", clase: "bg-serie-1", token: "--serie-1" },
      { nombre: "Serie 2", clase: "bg-serie-2", token: "--serie-2" },
      { nombre: "Serie 3", clase: "bg-serie-3", token: "--serie-3" },
      { nombre: "Serie 4", clase: "bg-serie-4", token: "--serie-4" },
      { nombre: "Serie 5", clase: "bg-serie-5", token: "--serie-5" },
      { nombre: "Serie 6", clase: "bg-serie-6", token: "--serie-6" },
    ],
  },
];

const ESCALA_TIPOGRAFICA = [
  {
    tamano: "24 px · 600",
    clase: "text-2xl font-semibold tracking-[-0.01em] tabular-nums",
    ejemplo: "$12,480,350.00",
  },
  {
    tamano: "20 px · 600",
    clase: "text-xl font-semibold tracking-[-0.01em]",
    ejemplo: "Cuentas por cobrar",
  },
  {
    tamano: "16 px · 600",
    clase: "text-base font-semibold tracking-[-0.01em]",
    ejemplo: "Antigüedad de saldos",
  },
  {
    tamano: "14 px · 400",
    clase: "text-sm",
    ejemplo: "Registra el cobro y la cuenta se actualiza sola.",
  },
  {
    tamano: "13 px · tabla compacta",
    clase: "text-[13px]",
    ejemplo: "Desarrollos Cumbres, S.A. de C.V.",
  },
  {
    tamano: "12 px · 500",
    clase: "text-xs font-medium text-texto-secundario",
    ejemplo: "Fecha de vencimiento",
  },
  { tamano: "Mono", clase: "font-mono text-xs", ejemplo: "A-2026-0107 · CDE200115AB3" },
];

const TONOS: TonoChip[] = ["verde", "ambar", "rojo", "azul", "morado", "neutro"];

/** Pines de ejemplo: tres cercanos que se agrupan al alejar y una base en rombo. */
const PINES_EJEMPLO: PinMapa[] = [
  {
    id: "obra-1",
    coordenadas: { lat: 25.686, lng: -100.316 },
    etiqueta: "Torre Cumbres",
    tono: "verde",
    valor: "42%",
    tamano: "lg",
  },
  {
    id: "obra-2",
    coordenadas: { lat: 25.651, lng: -100.289 },
    etiqueta: "Nave Apodaca",
    tono: "ambar",
    valor: "71%",
  },
  {
    id: "obra-3",
    coordenadas: { lat: 25.702, lng: -100.352 },
    etiqueta: "Plaza Valle",
    tono: "morado",
    valor: "108%",
    tamano: "sm",
  },
  {
    id: "base-1",
    coordenadas: { lat: 25.668, lng: -100.37 },
    etiqueta: "Base Monterrey",
    tono: "neutro",
    forma: "rombo",
  },
];

/* ------------------------------------------------------------------ página */

export function GuiaDeDiseno() {
  const { marca, tema, densidad, fijarTema, fijarDensidad } = useConfiguracion();
  // El color de marca de la guía es solo de esta página: no toca la marca guardada.
  const [colorDeGuia, setColorDeGuia] = useState<string | null>(null);
  const colorVigente = colorDeGuia ?? marca.colorPrimario;

  const [filtroEstado, setFiltroEstado] = useState<"todas" | CuentaEjemplo["estado"]>(
    "todas",
  );
  const [kpiActivo, setKpiActivo] = useState<string | null>(null);
  const [filaActiva, setFilaActiva] = useState<CuentaEjemplo | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const [segmento, setSegmento] = useState<"mes" | "trimestre" | "anio">("mes");
  const [importe, setImporte] = useState<number | undefined>(125_000);
  const [cliente, setCliente] = useState<string | undefined>(undefined);
  const [pinElegido, setPinElegido] = useState<string | null>(null);
  const [cargandoKpis, setCargandoKpis] = useState(false);
  const [evidencia, setEvidencia] = useState<ArchivoAdjunto[]>(() =>
    fotosDeCatalogo("mantenimiento-plomeria", "guia-de-diseno", 1),
  );

  const cuentasFiltradas =
    filtroEstado === "todas" ? CUENTAS : CUENTAS.filter((c) => c.estado === filtroEstado);
  const conteo = (estado: CuentaEjemplo["estado"]) =>
    CUENTAS.filter((c) => c.estado === estado).length;

  const kanban: { id: string; titulo: string; items: TarjetaProspecto[] }[] = [
    {
      id: "nuevo",
      titulo: "Nuevo",
      items: [
        { id: "p1", nombre: "Bodega Apodaca", monto: 1_250_000 },
        { id: "p2", nombre: "Oficinas Valle", monto: 860_000 },
      ],
    },
    {
      id: "contactado",
      titulo: "Contactado",
      items: [{ id: "p3", nombre: "Clínica Cumbres", monto: 2_400_000 }],
    },
    { id: "ganado", titulo: "Ganado", items: [] },
  ];

  return (
    <div
      className="min-h-dvh bg-fondo"
      data-marca-local={colorDeGuia ? "" : undefined}
      style={
        colorDeGuia
          ? (variablesDeMarca(tonosParaMarca(colorDeGuia)) as CSSProperties)
          : undefined
      }
    >
      <header className="sticky top-0 z-20 border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3 max-lg:px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-marca text-xs font-semibold text-marca-texto">
              {marca.nombre.slice(0, 1)}
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-texto">Guía de diseño</span>
              <span className="text-xs text-texto-secundario">{marca.nombre}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<Tema>
              etiqueta="Tema"
              valor={tema}
              onChange={fijarTema}
              opciones={[
                { valor: "claro", etiqueta: "Claro" },
                { valor: "oscuro", etiqueta: "Oscuro" },
                { valor: "sistema", etiqueta: "Sistema" },
              ]}
            />
            <SegmentedControl<Densidad>
              etiqueta="Densidad"
              valor={densidad}
              onChange={fijarDensidad}
              opciones={[
                { valor: "comoda", etiqueta: "Cómoda" },
                { valor: "compacta", etiqueta: "Compacta" },
              ]}
            />
            <div
              role="radiogroup"
              aria-label="Color de marca"
              className="flex items-center gap-1.5"
            >
              {MARCAS_SUGERIDAS.map((sugerida) => (
                <button
                  key={sugerida.color}
                  type="button"
                  role="radio"
                  aria-checked={colorVigente === sugerida.color}
                  aria-label={sugerida.nombre}
                  title={sugerida.nombre}
                  onClick={() => setColorDeGuia(sugerida.color)}
                  className={cn(
                    "size-6 cursor-pointer rounded-full border border-borde max-lg:size-9",
                    colorVigente === sugerida.color &&
                      "ring-2 ring-texto ring-offset-2 ring-offset-superficie",
                  )}
                  style={{ backgroundColor: sugerida.color }}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-6 py-8 max-lg:px-4">
        <nav
          aria-label="Secciones de la guía"
          className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
        >
          {[
            ["tokens", "Tokens"],
            ["primitivos", "Primitivos"],
            ["pantalla", "Pantalla de lista"],
            ["componentes", "Componentes"],
            ["graficas", "Gráficas"],
            ["formularios", "Formularios"],
            ["documento", "Documento"],
          ].map(([id, texto]) => (
            <a
              key={id}
              href={`#${id}`}
              className="text-marca underline-offset-4 hover:underline"
            >
              {texto}
            </a>
          ))}
        </nav>

        {/* ------------------------------------------------------------ tokens */}
        <Seccion
          id="tokens"
          titulo="Tokens"
          descripcion="Los únicos colores, tamaños y radios que usan los componentes."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            {COLORES.map((grupo) => (
              <SectionCard key={grupo.grupo} titulo={grupo.grupo}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {grupo.items.map((item) => (
                    <MuestraColor key={item.token} {...item} />
                  ))}
                </div>
              </SectionCard>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard titulo="Tipografía · Geist">
              <ul className="space-y-3">
                {ESCALA_TIPOGRAFICA.map((fila) => (
                  <li
                    key={fila.tamano}
                    className="grid grid-cols-[120px_1fr] items-baseline gap-3"
                  >
                    <span className="text-xs text-texto-terciario">{fila.tamano}</span>
                    <span className={cn("truncate text-texto", fila.clase)}>
                      {fila.ejemplo}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
            <SectionCard titulo="Espacio, forma y profundidad">
              <div className="space-y-5">
                <Muestra titulo="Retícula de 4 px">
                  {[1, 2, 3, 4, 6, 8].map((n) => (
                    <span key={n} className="flex flex-col items-center gap-1">
                      <span
                        className="block bg-marca"
                        style={{ width: n * 4, height: n * 4 }}
                      />
                      <span className="text-xs text-texto-terciario tabular-nums">
                        {n * 4}
                      </span>
                    </span>
                  ))}
                </Muestra>
                <Muestra titulo="Radios: 6 controles · 8 tarjetas · 12 diálogos">
                  <span className="size-12 rounded-md border border-borde-fuerte bg-superficie-hundida" />
                  <span className="size-12 rounded-lg border border-borde-fuerte bg-superficie-hundida" />
                  <span className="size-12 rounded-xl border border-borde-fuerte bg-superficie-hundida" />
                </Muestra>
                <Muestra titulo="Sombra: solo lo que flota">
                  <span className="rounded-lg border border-borde bg-superficie px-4 py-3 text-xs text-texto-secundario">
                    En el plano: borde
                  </span>
                  <span className="rounded-lg border border-borde bg-superficie-elevada px-4 py-3 text-xs text-texto-secundario shadow-flotante">
                    Flota: sombra
                  </span>
                </Muestra>
                <Muestra titulo="Altos de la densidad actual">
                  <span className="flex h-control items-center rounded-md border border-borde-fuerte px-3 text-xs">
                    Control
                  </span>
                  <span className="flex h-fila items-center rounded-md bg-superficie-hundida px-3 text-tabla">
                    Fila de tabla
                  </span>
                </Muestra>
              </div>
            </SectionCard>
          </div>
        </Seccion>

        {/* ------------------------------------------------------------ primitivos */}
        <Seccion
          id="primitivos"
          titulo="Primitivos"
          descripcion="Controles de 32 px (44 px bajo 1024 px), radio de 6 px y foco del color de marca."
        >
          <SectionCard titulo="Botones">
            <div className="space-y-5">
              <Muestra titulo="Variantes">
                <Button>
                  <Plus aria-hidden />
                  Registrar cobro
                </Button>
                <Button variant="outline">Exportar</Button>
                <Button variant="secondary">Secundario</Button>
                <Button variant="ghost">Sin borde</Button>
                <Button variant="destructive">
                  <Trash2 aria-hidden />
                  Cancelar cuenta
                </Button>
                <Button variant="link">Ver detalle</Button>
              </Muestra>
              <Muestra titulo="Tamaños y solo icono">
                <Button size="xs">Mínimo</Button>
                <Button size="sm">Chico</Button>
                <Button>Normal</Button>
                <Button size="lg">Grande</Button>
                <Button size="icon" variant="outline" aria-label="Editar">
                  <Pencil aria-hidden />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Más acciones">
                  <MoreHorizontal aria-hidden />
                </Button>
              </Muestra>
              <Muestra titulo="Deshabilitado y pendiente">
                <Button disabled>Guardar</Button>
                <Button variant="outline" disabled>
                  Exportar
                </Button>
                <Button disabled>Guardando…</Button>
              </Muestra>
            </div>
          </SectionCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard titulo="Campos">
              <div className="grid gap-4">
                <CampoFormulario
                  etiqueta="Razón social"
                  htmlFor="guia-razon"
                  requerido
                  ayuda="Como aparece en la constancia fiscal."
                >
                  <Input
                    id="guia-razon"
                    placeholder="Constructora del Norte, S.A. de C.V."
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="RFC"
                  htmlFor="guia-rfc"
                  requerido
                  error="Escribe un RFC de 12 o 13 caracteres."
                >
                  <Input id="guia-rfc" defaultValue="CDE2001" aria-invalid />
                </CampoFormulario>
                <CampoFormulario etiqueta="Deshabilitado" htmlFor="guia-deshabilitado">
                  <Input id="guia-deshabilitado" disabled defaultValue="No editable" />
                </CampoFormulario>
                <CampoFormulario etiqueta="Buscar" htmlFor="guia-buscar">
                  <InputGroup>
                    <InputGroupAddon>
                      <Search aria-hidden />
                    </InputGroupAddon>
                    <InputGroupInput
                      id="guia-buscar"
                      placeholder="Folio, cliente o RFC"
                    />
                  </InputGroup>
                </CampoFormulario>
                <CampoFormulario etiqueta="Notas" htmlFor="guia-notas">
                  <Textarea
                    id="guia-notas"
                    placeholder="Condiciones de pago, contacto…"
                  />
                </CampoFormulario>
              </div>
            </SectionCard>
            <SectionCard titulo="Selección">
              <div className="grid gap-5">
                <CampoFormulario etiqueta="Método de pago" htmlFor="guia-metodo">
                  <Select defaultValue="TRANSFERENCIA">
                    <SelectTrigger id="guia-metodo" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                      <SelectItem value="CHEQUE">Cheque</SelectItem>
                      <SelectItem value="EFECTIVO">Efectivo</SelectItem>
                    </SelectContent>
                  </Select>
                </CampoFormulario>
                <div className="flex flex-wrap items-center gap-6">
                  <Label className="text-sm font-normal">
                    <Checkbox defaultChecked />
                    Incluir IVA
                  </Label>
                  <Label className="text-sm font-normal">
                    <Checkbox />
                    Solo vencidas
                  </Label>
                  <Label className="text-sm font-normal">
                    <Checkbox disabled />
                    Deshabilitado
                  </Label>
                </div>
                <div className="flex flex-wrap items-center gap-6">
                  <Label className="text-sm font-normal">
                    <Switch defaultChecked />
                    Módulo encendido
                  </Label>
                  <Label className="text-sm font-normal">
                    <Switch />
                    Apagado
                  </Label>
                  <Label className="text-sm font-normal">
                    <Switch disabled defaultChecked />
                    Esencial
                  </Label>
                </div>
                <Tabs defaultValue="general">
                  <TabsList>
                    <TabsTrigger value="general">General</TabsTrigger>
                    <TabsTrigger value="pagos">Pagos</TabsTrigger>
                    <TabsTrigger value="historial">Historial</TabsTrigger>
                  </TabsList>
                  <TabsContent value="general" className="text-texto-secundario">
                    Pestañas con subrayado del color de marca.
                  </TabsContent>
                  <TabsContent value="pagos" className="text-texto-secundario">
                    Dos pagos registrados.
                  </TabsContent>
                  <TabsContent value="historial" className="text-texto-secundario">
                    Sin cambios recientes.
                  </TabsContent>
                </Tabs>
              </div>
            </SectionCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard titulo="Flotantes">
              <div className="flex flex-wrap items-center gap-3">
                <Tooltip>
                  <TooltipTrigger
                    render={<Button variant="outline" size="icon" aria-label="Avisos" />}
                  >
                    <Bell aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent>Avisos</TooltipContent>
                </Tooltip>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" />}>
                    Acciones
                    <ChevronDown aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Cuenta A-2026-0107</DropdownMenuLabel>
                      <DropdownMenuItem>
                        <Pencil aria-hidden />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <FileText aria-hidden />
                        Ver factura
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">
                      <Trash2 aria-hidden />
                      Cancelar cuenta
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Popover>
                  <PopoverTrigger render={<Button variant="outline" />}>
                    Ver condiciones
                  </PopoverTrigger>
                  <PopoverContent>
                    <PopoverHeader>
                      <PopoverTitle>Crédito a 30 días</PopoverTitle>
                      <PopoverDescription>
                        Vence el {formatFecha("2027-01-06")}.
                      </PopoverDescription>
                    </PopoverHeader>
                  </PopoverContent>
                </Popover>
                <Button variant="outline" onClick={() => setDialogoAbierto(true)}>
                  Abrir diálogo
                </Button>
                <Button variant="destructive" onClick={() => setConfirmarAbierto(true)}>
                  Confirmar cancelación
                </Button>
              </div>
            </SectionCard>
            <SectionCard titulo="Etiquetas, esqueletos y tarjeta">
              <div className="space-y-4">
                <Muestra titulo="Badge">
                  <Badge>Nuevo</Badge>
                  <Badge variant="secondary">12</Badge>
                  <Badge variant="outline">Simulado</Badge>
                  <Badge variant="destructive">Vencida</Badge>
                </Muestra>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
                <Separator />
                <Card>
                  <CardHeader>
                    <CardTitle>Conexión de demostración</CardTitle>
                    <CardDescription>
                      Las facturas del buzón SAT son ficticias.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-texto-secundario">
                    Tarjeta en el plano: borde, sin sombra.
                  </CardContent>
                </Card>
              </div>
            </SectionCard>
          </div>

          <SectionCard titulo="Paleta de comandos" sinPadding>
            <Command className="rounded-b-lg">
              <CommandInput placeholder="Busca una pantalla o una acción…" />
              <CommandList>
                <CommandGroup heading="Ir a">
                  <CommandItem>
                    <FileText aria-hidden />
                    Cuentas por cobrar
                    <CommandShortcut>Finanzas</CommandShortcut>
                  </CommandItem>
                  <CommandItem>
                    <FolderOpen aria-hidden />
                    Proyectos
                  </CommandItem>
                </CommandGroup>
              </CommandList>
            </Command>
          </SectionCard>
        </Seccion>

        {/* ------------------------------------------------------------ pantalla de lista */}
        <Seccion
          id="pantalla"
          titulo="Pantalla de lista"
          descripcion="Encabezado, franja de indicadores, filtros, tabla e inspector."
        >
          <div className="space-y-6 rounded-lg border border-dashed border-borde-fuerte p-6 max-lg:p-4">
            <PageHeader
              titulo="Cuentas por cobrar"
              conteo={CUENTAS.length}
              descripcion="Facturas por cobrar a clientes de la sucursal."
              acciones={
                <>
                  <Button variant="outline" onClick={() => setCargandoKpis((v) => !v)}>
                    {cargandoKpis ? "Mostrar cifras" : "Ver cargando"}
                  </Button>
                  <Button>
                    <Plus aria-hidden />
                    Nueva cuenta
                  </Button>
                </>
              }
            />
            <KpiRow>
              <KpiCard
                etiqueta="Saldo por cobrar"
                valor={formatMonedaCompacta(8_420_350)}
                delta={{
                  texto: "4.2% vs. mes anterior",
                  direccion: "sube",
                  tono: "positivo",
                }}
                cargando={cargandoKpis}
              />
              <KpiCard
                etiqueta="Vencido"
                valor={formatMonedaCompacta(1_260_000)}
                tono="peligro"
                subtexto="7 cuentas"
                onClick={() => setKpiActivo(kpiActivo === "vencido" ? null : "vencido")}
                activo={kpiActivo === "vencido"}
                cargando={cargandoKpis}
              />
              <KpiCard
                etiqueta="Por vencer en 7 días"
                valor={formatMonedaCompacta(940_500)}
                tono="alerta"
                delta={{ texto: "2 más que ayer", direccion: "sube", tono: "alerta" }}
                onClick={() =>
                  setKpiActivo(kpiActivo === "porVencer" ? null : "porVencer")
                }
                activo={kpiActivo === "porVencer"}
                cargando={cargandoKpis}
              />
              <KpiCard
                etiqueta="Cobrado este mes"
                valor={formatMonedaCompacta(3_150_000)}
                delta={{ texto: "1.8%", direccion: "baja", tono: "peligro" }}
                href="#graficas"
                cargando={cargandoKpis}
              />
            </KpiRow>
            <BarraFiltros
              onLimpiar={
                filtroEstado !== "todas" ? () => setFiltroEstado("todas") : undefined
              }
            >
              <PillsFiltro
                etiqueta="Estado"
                valor={filtroEstado}
                onChange={setFiltroEstado}
                opciones={[
                  { valor: "todas", etiqueta: "Todas", conteo: CUENTAS.length },
                  {
                    valor: "PENDIENTE",
                    etiqueta: "Pendientes",
                    conteo: conteo("PENDIENTE"),
                  },
                  { valor: "VENCIDA", etiqueta: "Vencidas", conteo: conteo("VENCIDA") },
                  { valor: "PAGADA", etiqueta: "Pagadas", conteo: conteo("PAGADA") },
                ]}
              />
            </BarraFiltros>
            <DataTable
              columnas={COLUMNAS}
              datos={cuentasFiltradas}
              busqueda={{ marcador: "Buscar por folio o cliente" }}
              exportar={{ nombreArchivo: "cuentas-por-cobrar" }}
              idDeFila={(fila) => fila.id}
              filaActivaId={filaActiva?.id}
              onFilaClick={setFilaActiva}
              filtrosActivos={filtroEstado !== "todas"}
              onLimpiarFiltros={() => setFiltroEstado("todas")}
              ocultarEnMovil={["emision"]}
              tamanoPagina={10}
            />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Muestra titulo="Tabla cargando" className="block">
              <DataTable
                columnas={COLUMNAS}
                datos={[]}
                cargando
                busqueda={{ marcador: "Buscar" }}
              />
            </Muestra>
            <Muestra titulo="Tabla vacía" className="block">
              <DataTable
                columnas={COLUMNAS}
                datos={[]}
                vacio={
                  <EmptyState
                    icono={FileText}
                    titulo="Aún no hay cuentas por cobrar"
                    descripcion="Registra la primera o sincroniza el buzón SAT."
                    accion={
                      <Button>
                        <Plus aria-hidden />
                        Nueva cuenta
                      </Button>
                    }
                  />
                }
              />
            </Muestra>
          </div>
        </Seccion>

        {/* ------------------------------------------------------------ componentes */}
        <Seccion id="componentes" titulo="Componentes compartidos">
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard titulo="Estados de negocio">
              <div className="flex flex-wrap gap-2">
                {TONOS.map((tono) => (
                  <StatusChip
                    key={tono}
                    tono={tono}
                    etiqueta={
                      {
                        verde: "Pagada",
                        ambar: "Por vencer",
                        rojo: "Vencida",
                        azul: "En curso",
                        morado: "Borrador",
                        neutro: "Cancelada",
                      }[tono]
                    }
                  />
                ))}
              </div>
            </SectionCard>
            <SectionCard titulo="Importes y avance">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-4 text-sm">
                  <MoneyAmount valor={1_234.5} />
                  <MoneyAmount valor={48_200} conSigno />
                  <MoneyAmount valor={-12_750.4} conSigno />
                  <MoneyAmount valor={3_400} moneda="USD" />
                </div>
                <BarraProgreso valor={0.72} etiqueta="Avance físico" />
                <BarraProgreso valor={0.38} tono="ambar" etiqueta="Avance financiero" />
                <BarraProgreso valor={1} tono="verde" etiqueta="Cobrado" />
              </div>
            </SectionCard>
            <SectionCard titulo="Conmutador segmentado y permisos">
              <div className="space-y-4">
                <SegmentedControl
                  etiqueta="Periodo"
                  valor={segmento}
                  onChange={setSegmento}
                  opciones={[
                    { valor: "mes", etiqueta: "Mes" },
                    { valor: "trimestre", etiqueta: "Trimestre" },
                    { valor: "anio", etiqueta: "Año" },
                  ]}
                />
                <SoloConPermiso
                  permiso="finanzas.cuentas-por-cobrar.cobrar"
                  alterno={
                    <p className="text-sm text-texto-secundario">
                      Sin sesión: el botón &ldquo;Registrar cobro&rdquo; no se pinta.
                    </p>
                  }
                >
                  <Button>Registrar cobro</Button>
                </SoloConPermiso>
              </div>
            </SectionCard>
            <SectionCard titulo="Línea de tiempo">
              <Timeline
                eventos={[
                  {
                    id: "1",
                    titulo: "Factura emitida",
                    detalle: "A-2026-0107 por $145,000.00",
                    fecha: "2026-11-02",
                    tono: "morado",
                  },
                  {
                    id: "2",
                    titulo: "Pago parcial",
                    detalle: "Transferencia por $60,000.00",
                    fecha: "2026-11-20",
                    tono: "ambar",
                  },
                  {
                    id: "3",
                    titulo: "Vencida",
                    detalle: "Saldo de $85,000.00",
                    fecha: "2026-12-02",
                    tono: "rojo",
                  },
                ]}
              />
            </SectionCard>
            <SectionCard titulo="Vacío y error" sinPadding>
              <div className="grid divide-y divide-borde">
                <EmptyState
                  icono={FolderOpen}
                  titulo="Sin proyectos en esta sucursal"
                  descripcion="Crea el primero para empezar a registrar su avance."
                  accion={<Button variant="outline">Nuevo proyecto</Button>}
                />
                <EstadoError
                  error={new Error("El almacenamiento del navegador no respondió.")}
                  onReintentar={() => undefined}
                />
              </div>
            </SectionCard>
            <SectionCard titulo="Evidencia adjunta">
              <GaleriaEvidencia
                adjuntos={evidencia}
                vacio="Sin evidencia todavía."
                onAgregar={async (adjunto) => {
                  setEvidencia((actuales) => [...actuales, adjunto]);
                }}
                onQuitar={async (adjunto) => {
                  setEvidencia((actuales) => actuales.filter((a) => a.id !== adjunto.id));
                }}
              />
            </SectionCard>
            <SectionCard titulo="Vista de teléfono">
              <VistaTelefono titulo="Mis tareas">
                <p className="text-texto-secundario">
                  Marco para las apps de campo: encabezado fijo y contenido con scroll.
                </p>
                <Button className="w-full">Registrar avance</Button>
              </VistaTelefono>
            </SectionCard>
            <SectionCard titulo="Mapa" sinPadding>
              <div className="space-y-2 p-3">
                <Mapa
                  pines={PINES_EJEMPLO}
                  seleccionadoId={pinElegido}
                  onSeleccionar={setPinElegido}
                  altura={320}
                  etiqueta="Mapa de ejemplo"
                />
                <p className="text-xs text-texto-secundario">
                  {pinElegido
                    ? `Elegido: ${PINES_EJEMPLO.find((p) => p.id === pinElegido)?.etiqueta}`
                    : "Aleja el mapa para agrupar los pines; el clic en un grupo acerca."}
                </p>
              </div>
            </SectionCard>
            <SectionCard titulo="Tablero por etapas" sinPadding>
              <div className="p-3">
                <TableroKanban
                  etiqueta="Prospectos por etapa"
                  columnas={kanban}
                  clave={(item) => item.id}
                  vacio="Arrastra aquí los prospectos ganados."
                  renderTarjeta={(item) => (
                    <div className="space-y-1">
                      <p className="font-medium">{item.nombre}</p>
                      <p className="text-xs text-texto-secundario tabular-nums">
                        {formatMoneda(item.monto)}
                      </p>
                    </div>
                  )}
                />
              </div>
            </SectionCard>
          </div>
        </Seccion>

        {/* ------------------------------------------------------------ gráficas */}
        <Seccion
          id="graficas"
          titulo="Gráficas"
          descripcion="Sin marco propio: viven dentro de una SectionCard."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard titulo="Venta contra meta">
              <GraficaLineas
                etiqueta="Venta mensual contra meta"
                datos={VENTAS_MENSUALES}
                claveX="mes"
                formatoValor={formatMonedaCompacta}
                series={[
                  { clave: "venta", etiqueta: "Venta", tono: "serie1" },
                  { clave: "meta", etiqueta: "Meta", tono: "serie6" },
                  { clave: "cobrado", etiqueta: "Cobrado", tono: "serie2" },
                ]}
              />
            </SectionCard>
            <SectionCard titulo="Venta por mes">
              <GraficaBarras
                etiqueta="Venta por mes"
                datos={VENTAS_MENSUALES}
                claveX="mes"
                formatoValor={formatMonedaCompacta}
                series={[{ clave: "venta", etiqueta: "Venta", tono: "serie1" }]}
              />
            </SectionCard>
            <SectionCard titulo="Gasto por partida (apilada)">
              <GraficaBarras
                etiqueta="Gasto por partida y clasificación"
                datos={GASTO_PARTIDAS}
                claveX="partida"
                apilada
                formatoValor={formatMonedaCompacta}
                series={[
                  { clave: "materiales", etiqueta: "Materiales", tono: "serie1" },
                  { clave: "manoDeObra", etiqueta: "Mano de obra", tono: "serie3" },
                  { clave: "otros", etiqueta: "Otros", tono: "serie5" },
                ]}
              />
            </SectionCard>
            <SectionCard titulo="Gasto por partida (horizontal)">
              <GraficaBarras
                etiqueta="Materiales por partida"
                datos={GASTO_PARTIDAS}
                claveX="partida"
                horizontal
                formatoValor={formatMonedaCompacta}
                series={[{ clave: "materiales", etiqueta: "Materiales", tono: "serie2" }]}
              />
            </SectionCard>
          </div>
        </Seccion>

        {/* ------------------------------------------------------------ formularios */}
        <Seccion
          id="formularios"
          titulo="Formularios"
          descripcion="Etiqueta encima, asterisco en requeridos y error en lenguaje llano."
        >
          <SectionCard titulo="Registrar cobro">
            <form
              className="grid max-w-2xl gap-4 sm:grid-cols-2"
              onSubmit={(evento) => evento.preventDefault()}
            >
              <CampoFormulario
                etiqueta="Cliente"
                htmlFor="guia-cliente"
                requerido
                error={cliente ? undefined : "Elige el cliente."}
              >
                <SelectorBuscable
                  id="guia-cliente"
                  opciones={OPCIONES_CLIENTE}
                  valor={cliente}
                  onChange={setCliente}
                  marcador="Elige un cliente"
                  aria-invalid={!cliente}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Importe"
                htmlFor="guia-importe"
                requerido
                ayuda="Sin IVA."
              >
                <CampoMoneda id="guia-importe" valor={importe} onChange={setImporte} />
              </CampoFormulario>
              <CampoFormulario etiqueta="Fecha" htmlFor="guia-fecha" requerido>
                <Input id="guia-fecha" type="date" defaultValue="2026-12-07" />
              </CampoFormulario>
              <CampoFormulario etiqueta="Referencia" htmlFor="guia-referencia">
                <Input id="guia-referencia" placeholder="SPEI 0045812" />
              </CampoFormulario>
              <div className="sm:col-span-2">
                <AccionesFormulario
                  onCancelar={() => setImporte(undefined)}
                  pendiente={false}
                  textoGuardar="Registrar cobro"
                />
              </div>
            </form>
          </SectionCard>
        </Seccion>

        {/* ------------------------------------------------------------ documento */}
        <Seccion id="documento" titulo="Documento imprimible">
          <div className="flex justify-end">
            <BotonImprimir />
          </div>
          <HojaDocumento
            titulo="Cotización COT-2026-0007"
            subtitulo="Desarrollos Cumbres, S.A. de C.V."
            meta={[
              { etiqueta: "Fecha", valor: formatFecha("2026-12-07") },
              { etiqueta: "Vigencia", valor: formatFecha("2026-12-22") },
              { etiqueta: "Total", valor: formatMoneda(145_000) },
            ]}
            pie="Precios en pesos mexicanos. Timbrado simulado."
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-borde text-left text-xs text-texto-secundario">
                  <th className="py-2 font-medium">Concepto</th>
                  <th className="py-2 text-right font-medium">Cantidad</th>
                  <th className="py-2 text-right font-medium">Importe</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-borde">
                  <td className="py-2">Losa de cimentación</td>
                  <td className="py-2 text-right tabular-nums">120 m²</td>
                  <td className="py-2 text-right tabular-nums">{formatMoneda(96_000)}</td>
                </tr>
                <tr>
                  <td className="py-2">Muro de block</td>
                  <td className="py-2 text-right tabular-nums">80 m²</td>
                  <td className="py-2 text-right tabular-nums">{formatMoneda(29_000)}</td>
                </tr>
              </tbody>
            </table>
          </HojaDocumento>
        </Seccion>
      </main>

      <Dialog open={dialogoAbierto} onOpenChange={setDialogoAbierto}>
        <DialogContent ancho="md">
          <DialogHeader>
            <DialogTitle>Nueva cuenta por cobrar</DialogTitle>
            <DialogDescription>
              Los campos con asterisco son obligatorios.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(evento) => evento.preventDefault()}
          >
            <CampoFormulario etiqueta="Folio" htmlFor="dlg-folio" requerido>
              <Input id="dlg-folio" placeholder="A-2026-0108" />
            </CampoFormulario>
            <CampoFormulario etiqueta="Importe" htmlFor="dlg-importe" requerido>
              <CampoMoneda id="dlg-importe" valor={importe} onChange={setImporte} />
            </CampoFormulario>
            <div className="sm:col-span-2">
              <AccionesFormulario
                onCancelar={() => setDialogoAbierto(false)}
                pendiente={false}
              />
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <DialogoConfirmar
        abierto={confirmarAbierto}
        onAbiertoChange={setConfirmarAbierto}
        titulo="¿Cancelar la cuenta A-2026-0107?"
        descripcion="La cuenta deja de contar en la cartera y no se puede reactivar."
        textoConfirmar="Cancelar cuenta"
        destructivo
        onConfirmar={() => setConfirmarAbierto(false)}
      />

      <PanelDetalle
        abierto={filaActiva !== null}
        onCerrar={() => setFilaActiva(null)}
        titulo={filaActiva?.folio ?? ""}
        subtitulo={filaActiva?.cliente}
        estado={
          filaActiva ? (
            <StatusChip
              tono={ESTADO_CUENTA[filaActiva.estado].tono}
              etiqueta={ESTADO_CUENTA[filaActiva.estado].etiqueta}
            />
          ) : null
        }
        secciones={
          filaActiva
            ? [
                {
                  titulo: "Importes",
                  contenido: (
                    <dl className="grid grid-cols-2 gap-y-1.5">
                      <dt className="text-texto-secundario">Total</dt>
                      <dd className="text-right tabular-nums">
                        {formatMoneda(filaActiva.total)}
                      </dd>
                      <dt className="text-texto-secundario">Emisión</dt>
                      <dd className="text-right">{formatFecha(filaActiva.emision)}</dd>
                    </dl>
                  ),
                },
                {
                  titulo: "Historial",
                  contenido: (
                    <Timeline
                      eventos={[
                        {
                          id: "e",
                          titulo: "Factura emitida",
                          fecha: filaActiva.emision,
                          tono: "morado",
                        },
                      ]}
                    />
                  ),
                },
              ]
            : []
        }
        acciones={
          <>
            <Button variant="outline" onClick={() => setFilaActiva(null)}>
              Cerrar
            </Button>
            <Button>Registrar cobro</Button>
          </>
        }
      />
    </div>
  );
}
