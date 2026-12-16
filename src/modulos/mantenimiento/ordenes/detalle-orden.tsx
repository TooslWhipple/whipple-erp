"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Ban, CheckCircle2, Pencil, Play } from "lucide-react";

import {
  CampoFormulario,
  CampoMoneda,
  DialogoConfirmar,
  GaleriaEvidencia,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { repoProveedores } from "@/modulos/catalogos";
import { repoFacturasSat } from "@/modulos/finanzas";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import { useModuloActivo, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { repoOrdenes, repoPresupuestos, repoSedes } from "../datos/repositorios";
import {
  agregarEvidencia,
  cancelarOrden,
  desligarFactura,
  finalizarOrden,
  iniciarOrden,
  ligarFactura,
  quitarEvidencia,
  solicitarSobregiroDeNuevo,
  type MomentoEvidencia,
} from "../datos/servicios";
import {
  ETIQUETA_CATEGORIA,
  ETIQUETA_ESTADO_ORDEN,
  ETIQUETA_TIPO_ORDEN,
  TONO_ESTADO_ORDEN,
  estaAbierta,
  estadoVisible,
  facturasLigables,
} from "../dominio/ordenes";
import {
  excedenteDeOrden,
  situacionSobregiro,
  sobregiroVigente,
  type SituacionSobregiro,
} from "../dominio/presupuesto";
import type { CentroDeMantenimiento, OrdenDeMantenimiento } from "../dominio/tipos";
import { DialogoOrden, Aviso } from "./dialogo-orden";

/** Un renglón de datos del panel: etiqueta y valor. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[136px_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

export const SIN_DATO = <span className="text-texto-terciario">Sin capturar</span>;

const ETIQUETA_SITUACION: Readonly<
  Record<Exclude<SituacionSobregiro, "SIN_SOBREGIRO">, string>
> = {
  POR_SOLICITAR: "Por solicitar al iniciar",
  PENDIENTE: "Pendiente de autorizar",
  AUTORIZADA: "Autorizado",
  RECHAZADA: "Rechazado o cancelado",
};

const TONO_SITUACION = {
  POR_SOLICITAR: "ambar",
  PENDIENTE: "ambar",
  AUTORIZADA: "verde",
  RECHAZADA: "rojo",
} as const;

/** Detalle de una orden: datos, evidencia, costos, sobregiro, factura y acciones según permisos. */
export function DetalleOrden({
  orden,
  centro,
  hoy,
  onCerrar,
}: {
  orden: OrdenDeMantenimiento;
  centro: CentroDeMantenimiento;
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const { usuario } = useSesion();
  const conProyectos = useModuloActivo("proyectos");
  const conBuzon = useSolucionActiva("buzon-sat");
  const veBuzon = usePermiso("finanzas.buzon-sat.ver");
  const puedeAvanzar = usePermiso("mantenimiento.ordenes.avanzar");
  const puedeEditar = usePermiso("mantenimiento.ordenes.editar");
  const veSobregiros = usePermiso("mantenimiento.sobregiros.ver");
  const autorizaciones = useLista(repoAutorizaciones);
  const presupuestos = useLista(repoPresupuestos);
  const ordenes = useLista(repoOrdenes);
  const sedes = useLista(repoSedes);
  const proveedores = useLista(repoProveedores);
  const facturas = useLista(repoFacturasSat);
  const todasLasOrdenes = useConsulta([repoOrdenes.coleccion, "todas"], () =>
    repoOrdenes.listarTodas(),
  );

  const [editando, setEditando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);

  const estado = estadoVisible(orden, hoy);
  const vigente = sobregiroVigente(orden.id, autorizaciones.datos);
  const excedente = excedenteDeOrden(
    orden,
    ordenes.datos,
    presupuestos.datos,
    autorizaciones.datos,
  );
  const situacion = situacionSobregiro(excedente, vigente);
  const abierta = estaAbierta(orden);
  const sede = sedes.datos.find((s) => s.id === orden.sedeId);
  const proveedor = proveedores.datos.find((p) => p.id === orden.proveedorId);
  const factura = facturas.datos.find((f) => f.id === orden.facturaSatId);
  const pendienteAjena =
    orden.estatus === "CANCELADA" &&
    vigente?.estado === "PENDIENTE" &&
    vigente.solicitadaPor !== usuario?.id;

  const iniciar = useMutacion({
    ejecutar: () => iniciarOrden(orden.id),
    exito: (o) => `La orden ${o.folio} está en taller.`,
  });
  const cancelar = useMutacion({
    ejecutar: () => cancelarOrden(orden.id),
    exito: (o) => `Se canceló la orden ${o.folio}.`,
  });
  const evidencia = (momento: MomentoEvidencia) => ({
    onAgregar: async (adjunto: Parameters<typeof agregarEvidencia>[2]) => {
      await agregarEvidencia(orden.id, momento, adjunto);
    },
    onQuitar: async (adjunto: { id: string }) => {
      await quitarEvidencia(orden.id, momento, adjunto.id);
    },
  });
  const capturaAntes = puedeAvanzar && abierta;
  const capturaDespues = puedeAvanzar && orden.estatus === "EN_PROCESO";

  const secciones = [
    {
      titulo: "Datos de la orden",
      contenido: (
        <dl>
          <Dato etiqueta="Centro">
            {conProyectos && centro.proyectoId ? (
              <Link
                href={`/proyectos/${centro.proyectoId}`}
                className="text-marca underline-offset-4 hover:underline"
              >
                {centro.nombre}
              </Link>
            ) : (
              centro.nombre
            )}
          </Dato>
          <Dato etiqueta="Equipo">{orden.equipo}</Dato>
          <Dato etiqueta="Tipo">
            {ETIQUETA_TIPO_ORDEN[orden.tipo]}
            {orden.horasObjetivo ? ` · ${formatNumero(orden.horasObjetivo)} horas` : null}
          </Dato>
          <Dato etiqueta="Categoría">{ETIQUETA_CATEGORIA[orden.categoria]}</Dato>
          <Dato etiqueta="Programada">{formatFecha(orden.fechaProgramada)}</Dato>
          {orden.fechaInicio ? (
            <Dato etiqueta="Inicio">{formatFecha(orden.fechaInicio)}</Dato>
          ) : null}
          {orden.fechaFin ? (
            <Dato etiqueta="Fin">{formatFecha(orden.fechaFin)}</Dato>
          ) : null}
          <Dato etiqueta="Proveedor">{proveedor?.nombre ?? SIN_DATO}</Dato>
          <Dato etiqueta="Taller">{sede?.nombre ?? SIN_DATO}</Dato>
          {orden.descripcion ? (
            <Dato etiqueta="Descripción">{orden.descripcion}</Dato>
          ) : null}
        </dl>
      ),
    },
    {
      titulo: "Costos",
      contenido: (
        <dl>
          <Dato etiqueta="Estimado">
            <MoneyAmount valor={orden.costoEstimado} />
          </Dato>
          <Dato etiqueta="Real">
            {orden.costoReal === undefined ? (
              SIN_DATO
            ) : (
              <MoneyAmount valor={orden.costoReal} />
            )}
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Evidencia de antes",
      contenido: (
        <GaleriaEvidencia
          adjuntos={orden.evidenciaAntes}
          vacio="Sin fotos de antes."
          {...(capturaAntes ? evidencia("ANTES") : {})}
        />
      ),
    },
    {
      titulo: "Evidencia de después",
      contenido: (
        <GaleriaEvidencia
          adjuntos={orden.evidenciaDespues}
          vacio="Sin fotos de después."
          {...(capturaDespues ? evidencia("DESPUES") : {})}
        />
      ),
    },
  ];

  const seccionSobregiro =
    !veSobregiros || (situacion === "SIN_SOBREGIRO" && !pendienteAjena)
      ? null
      : {
          titulo: "Sobregiro",
          contenido: (
            <div className="space-y-3">
              {situacion !== "SIN_SOBREGIRO" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip
                    tono={TONO_SITUACION[situacion]}
                    etiqueta={ETIQUETA_SITUACION[situacion]}
                  />
                  <span className="text-texto-secundario">
                    {vigente?.importe !== undefined
                      ? `Importe ${formatMoneda(vigente.importe)}`
                      : `Excedente ${formatMoneda(excedente)}`}
                  </span>
                  {vigente ? (
                    <Link
                      href={`/bandeja/autorizaciones?id=${vigente.id}`}
                      className={buttonVariants({ variant: "link" })}
                    >
                      Ver {vigente.folio} en la bandeja
                    </Link>
                  ) : null}
                </div>
              ) : null}
              {situacion === "RECHAZADA" && orden.estatus === "PROGRAMADA" ? (
                <SoloConPermiso permiso="mantenimiento.ordenes.avanzar">
                  <div className="flex flex-wrap gap-2">
                    {/* Sin excedente no hay importe que pedir: la salida es cancelar. */}
                    {excedente > 0 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPidiendo(true)}
                      >
                        Solicitar de nuevo
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setCancelando(true)}
                    >
                      Cancelar orden
                    </Button>
                  </div>
                </SoloConPermiso>
              ) : null}
              {pendienteAjena ? (
                <Aviso>
                  La solicitud sigue pendiente en la bandeja; quien la solicitó puede
                  cancelarla.
                </Aviso>
              ) : null}
            </div>
          ),
        };

  const ligables = facturasLigables(
    facturas.datos,
    todasLasOrdenes.datos ?? [],
    orden.id,
  );
  const seccionFactura = conBuzon
    ? {
        titulo: "Factura del Buzón SAT",
        contenido: (
          <SeccionFactura
            orden={orden}
            factura={factura}
            ligables={ligables}
            puedeEditar={puedeEditar}
            veBuzon={veBuzon}
          />
        ),
      }
    : null;

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={orden.folio}
        subtitulo={orden.titulo}
        estado={
          <StatusChip
            tono={TONO_ESTADO_ORDEN[estado]}
            etiqueta={ETIQUETA_ESTADO_ORDEN[estado]}
          />
        }
        secciones={[
          ...secciones,
          ...(seccionSobregiro ? [seccionSobregiro] : []),
          ...(seccionFactura ? [seccionFactura] : []),
        ]}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            {orden.estatus === "PROGRAMADA" && puedeEditar ? (
              <Button variant="outline" onClick={() => setEditando(true)}>
                <Pencil /> Editar
              </Button>
            ) : null}
            {abierta && puedeAvanzar ? (
              <Button variant="destructive" onClick={() => setCancelando(true)}>
                <Ban /> Cancelar
              </Button>
            ) : null}
            {orden.estatus === "PROGRAMADA" && puedeAvanzar ? (
              <Button
                disabled={iniciar.pendiente}
                onClick={() => void iniciar.ejecutar(undefined)}
              >
                <Play /> Iniciar
              </Button>
            ) : null}
            {orden.estatus === "EN_PROCESO" && puedeAvanzar ? (
              <Button onClick={() => setFinalizando(true)}>
                <CheckCircle2 /> Finalizar
              </Button>
            ) : null}
          </div>
        }
      />
      <DialogoOrden abierto={editando} onAbiertoChange={setEditando} orden={orden} />
      <DialogoFinalizar
        orden={orden}
        abierto={finalizando}
        onAbiertoChange={setFinalizando}
      />
      <DialogoPedirDeNuevo
        orden={orden}
        abierto={pidiendo}
        onAbiertoChange={setPidiendo}
      />
      <DialogoConfirmar
        abierto={cancelando}
        onAbiertoChange={setCancelando}
        titulo={`Cancelar la orden ${orden.folio}`}
        descripcion={
          vigente?.estado === "PENDIENTE"
            ? "La orden deja de contar en el presupuesto. Si tú pediste su sobregiro, la solicitud también se cancela; si no, sigue en la bandeja."
            : "La orden deja de contar en el presupuesto y no se puede reabrir."
        }
        textoConfirmar="Cancelar orden"
        destructivo
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(undefined);
          if (resultado.ok) setCancelando(false);
        }}
      />
    </>
  );
}

function SeccionFactura({
  orden,
  factura,
  ligables,
  puedeEditar,
  veBuzon,
}: {
  orden: OrdenDeMantenimiento;
  factura: ReturnType<typeof facturasLigables>[number] | undefined;
  ligables: ReturnType<typeof facturasLigables>;
  puedeEditar: boolean;
  veBuzon: boolean;
}) {
  const [elegida, setElegida] = useState<string | null>(null);
  const ligar = useMutacion({
    ejecutar: (facturaId: string) => ligarFactura(orden.id, facturaId),
    exito: "Se ligó la factura a la orden.",
  });
  const desligar = useMutacion({
    ejecutar: () => desligarFactura(orden.id),
    exito: "Se desligó la factura.",
  });
  const enlaceBuzon = veBuzon ? (
    <Link href="/finanzas/buzon-sat" className={buttonVariants({ variant: "link" })}>
      Abrir el Buzón SAT
    </Link>
  ) : null;

  if (factura) {
    return (
      <div className="space-y-2">
        <dl>
          <Dato etiqueta="Factura">{factura.folio}</Dato>
          <Dato etiqueta="Emisor">{factura.nombreEmisor}</Dato>
          <Dato etiqueta="Total">
            <MoneyAmount valor={factura.total} />
          </Dato>
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          {puedeEditar ? (
            <Button
              size="sm"
              variant="outline"
              disabled={desligar.pendiente}
              onClick={() => void desligar.ejecutar(undefined)}
            >
              Desligar
            </Button>
          ) : null}
          {enlaceBuzon}
        </div>
      </div>
    );
  }
  if (orden.estatus !== "FINALIZADA") {
    return (
      <p className="text-texto-secundario">
        Cuando la orden esté lista se le puede ligar la factura recibida. {enlaceBuzon}
      </p>
    );
  }
  if (!puedeEditar)
    return <p className="text-texto-secundario">Sin factura ligada. {enlaceBuzon}</p>;
  const items = Object.fromEntries(
    ligables.map((f) => [
      f.id,
      `${f.folio} · ${f.nombreEmisor} · ${formatMoneda(f.total)}`,
    ]),
  );
  return (
    <div className="space-y-2">
      <Select items={items} value={elegida} onValueChange={(valor) => setElegida(valor)}>
        <SelectTrigger aria-label="Factura recibida" className="w-full">
          <SelectValue placeholder="Elige una factura recibida" />
        </SelectTrigger>
        <SelectContent>
          {ligables.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {items[f.id]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={!elegida || ligar.pendiente}
          onClick={() => {
            if (elegida) void ligar.ejecutar(elegida);
          }}
        >
          Ligar factura
        </Button>
        {enlaceBuzon}
      </div>
    </div>
  );
}

function DialogoFinalizar({
  orden,
  abierto,
  onAbiertoChange,
}: {
  orden: OrdenDeMantenimiento;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  // Vacío se guarda como NaN, igual que en los formularios: el servicio lo rechaza.
  const [costo, setCosto] = useState(Number.NaN);
  const finalizar = useMutacion({
    ejecutar: (costoReal: number) => finalizarOrden(orden.id, costoReal),
    exito: (o) => `La orden ${o.folio} quedó lista.`,
  });
  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (abrir) setCosto(orden.costoEstimado);
        onAbiertoChange(abrir);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Finalizar {orden.folio}</DialogTitle>
          <DialogDescription>
            Captura el costo real; la orden necesita al menos una foto de después.
          </DialogDescription>
        </DialogHeader>
        <CampoFormulario etiqueta="Costo real" htmlFor="orden-costo-real" requerido>
          <CampoMoneda
            id="orden-costo-real"
            valor={Number.isFinite(costo) ? costo : undefined}
            onChange={(valor) => setCosto(valor ?? Number.NaN)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={!Number.isFinite(costo) || finalizar.pendiente}
            onClick={async () => {
              const resultado = await finalizar.ejecutar(costo);
              if (resultado.ok) onAbiertoChange(false);
            }}
          >
            Finalizar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogoPedirDeNuevo({
  orden,
  abierto,
  onAbiertoChange,
}: {
  orden: OrdenDeMantenimiento;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const [motivo, setMotivo] = useState("");
  const pedir = useMutacion({
    ejecutar: (texto: string) => solicitarSobregiroDeNuevo(orden.id, texto),
    exito: (a) => `Se pidió de nuevo el sobregiro (${a.folio}).`,
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Solicitar de nuevo el sobregiro</DialogTitle>
          <DialogDescription>
            La solicitud anterior fue rechazada o cancelada. Explica por qué se necesita.
          </DialogDescription>
        </DialogHeader>
        <CampoFormulario etiqueta="Motivo" htmlFor="orden-motivo-nuevo" requerido>
          <Textarea
            id="orden-motivo-nuevo"
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={!motivo.trim() || pedir.pendiente}
            onClick={async () => {
              const resultado = await pedir.ejecutar(motivo);
              if (resultado.ok) {
                setMotivo("");
                onAbiertoChange(false);
              }
            }}
          >
            Solicitar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
