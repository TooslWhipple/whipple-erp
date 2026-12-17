"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, CheckCircle2, MapPin, PackageX, Truck } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  GaleriaEvidencia,
  InsigniaDemostracion,
  PageHeader,
  SectionCard,
  SelectorBuscable,
  StatusChip,
  VistaTelefono,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { repoClientes } from "@/modulos/catalogos";
import { repoPedidos } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFechaLarga,
  formatMomento,
  formatNumero,
} from "@/nucleo/formato";
import { repoMensajes } from "@/nucleo/mensajeria";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoRutas, repoUnidadesDeReparto } from "../../datos/repositorios";
import { cerrarRuta, llegarAParada } from "../../datos/servicios";
import {
  ETIQUETA_ESTADO_RUTA,
  TONO_ESTADO_RUTA,
  type RutaDeReparto,
} from "../../dominio/tipos";
import { repoEntregas } from "../datos/repositorios";
import { avisarAlCliente } from "../datos/servicios-avisos";
import {
  agregarEvidencia,
  firmarEntrega,
  marcarEntregada,
  marcarNoEntregada,
  quitarEvidencia,
  registrarEncuesta,
  salirARuta,
} from "../datos/servicios-entrega";
import {
  ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE,
  TONO_ESTADO_DE_AVISO_AL_CLIENTE,
} from "../dominio/avisos";
import {
  ETIQUETA_SIGUIENTE_PASO,
  modeloDeReparto,
  type ModeloReparto,
  type TarjetaDeEntrega,
} from "./agregados";
import { DialogoNoEntrega, FormularioEncuesta, FormularioFirma } from "./formularios";

/** El mensaje de una entrega marcada: la factura, o por qué no la hubo, y el aviso. */
function mensajeDeEntrega(
  resultado: Awaited<ReturnType<typeof marcarEntregada>>,
): string {
  const partes = ["Entrega marcada."];
  if (resultado.factura) partes.push(`Factura ${resultado.factura} emitida.`);
  if (resultado.motivoSinFactura) partes.push(resultado.motivoSinFactura);
  if (resultado.avisoFallido)
    partes.push(`El aviso al cliente falló: ${resultado.avisoFallido}`);
  return partes.join(" ");
}

/**
 * App de reparto del operador (decisión 9 del sub-plan 11b; diseño propio, por
 * validar con Allan). Quien es operador de una ruta de hoy ve la suya; los
 * demás eligen una ruta de reparto de hoy y la operan con
 * `logistica.reparto.operar` o la ven en lectura sin él.
 */
export function PantallaAppDeReparto() {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const puedeOperar = usePermiso("logistica.reparto.operar");
  const conAviso = useSolucionActiva("reparto-con-aviso");
  const rutas = useLista(repoRutas);
  const clientes = useLista(repoClientes);
  const pedidos = useLista(repoPedidos);
  const entregas = useLista(repoEntregas);
  const mensajes = useLista(repoMensajes);
  const unidades = useLista(repoUnidadesDeReparto);
  const [elegidaId, setElegidaId] = useState<string | undefined>(undefined);
  const [noEntregar, setNoEntregar] = useState(false);

  const fechaHoy = hoy();
  const deHoy = useMemo(
    () =>
      rutas.datos.filter(
        (r) => r.tipo === "REPARTO" && r.fecha === fechaHoy && r.estado !== "CANCELADA",
      ),
    [rutas.datos, fechaHoy],
  );
  const propia = deHoy.find((r) => r.operadorId === usuario?.id);
  const ruta = propia ?? deHoy.find((r) => r.id === elegidaId);
  const nombres = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const nombreDeCliente = (id: string) => nombres.get(id) ?? id;
  const modelo = modeloDeReparto({
    ruta,
    nombreDeCliente,
    pedidos: pedidos.datos,
    entregas: entregas.datos,
    mensajes: mensajes.datos,
  });
  const claveDeUnidad = (r: RutaDeReparto) =>
    unidades.datos.find((u) => u.id === r.unidadId)?.clave ?? "";

  const todas = sucursalActivaId === null;
  const opera = (propia !== undefined || puedeOperar) && !todas;

  const listas = [rutas, clientes, pedidos, entregas, mensajes, unidades];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const selector =
    !propia && deHoy.length > 0 ? (
      <div className="w-full sm:w-72">
        <Label htmlFor="reparto-ruta" className="sr-only">
          Ruta de reparto
        </Label>
        <SelectorBuscable
          id="reparto-ruta"
          opciones={deHoy.map((r) => ({
            valor: r.id,
            etiqueta: `${r.folio} · ${r.nombre}`,
            descripcion: ETIQUETA_ESTADO_RUTA[r.estado],
          }))}
          valor={ruta?.id}
          onChange={setElegidaId}
          marcador="Elige la ruta de reparto"
        />
      </div>
    ) : null;

  return (
    <>
      <PageHeader
        titulo="App de reparto"
        descripcion={`${formatFechaLarga(fechaHoy)}${ruta ? ` · ${ruta.folio}` : ""}`}
        acciones={selector}
      />
      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : cargando ? null : deHoy.length === 0 ? (
        <EmptyState
          icono={Truck}
          titulo="No tienes ruta hoy"
          descripcion="No hay rutas de reparto programadas para hoy en esta sucursal."
        />
      ) : !ruta || !modelo ? (
        <EmptyState
          icono={Truck}
          titulo="Elige una ruta"
          descripcion="No eres el operador de ninguna ruta de hoy: elige una para verla."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          <VistaTelefono titulo={`${ruta.nombre} · ${claveDeUnidad(ruta)}`}>
            <CabeceraDeRuta ruta={ruta} modelo={modelo} opera={opera} todas={todas} />
            <CuerpoDelTelefono
              ruta={ruta}
              modelo={modelo}
              opera={opera}
              conAviso={conAviso}
              onNoEntregar={() => setNoEntregar(true)}
            />
          </VistaTelefono>
          <SectionCard
            titulo="Paradas"
            extra={<span className="text-xs text-texto-secundario">{modelo.avance}</span>}
          >
            <ol className="grid gap-2">
              {modelo.paradas.map((p) => (
                <li
                  key={p.id}
                  className={`flex min-w-0 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm ${p.actual ? "bg-superficie-hundida" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-texto">
                      {formatNumero(p.orden)}. {p.cliente}
                    </span>
                    {p.pedido ? (
                      <span className="text-xs text-texto-secundario">{p.pedido}</span>
                    ) : null}
                  </span>
                  <StatusChip tono={p.tono} etiqueta={p.etiqueta} />
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>
      )}
      {ruta && modelo?.tarjeta ? (
        <DialogoDeNoEntrega
          abierto={noEntregar}
          ruta={ruta}
          tarjeta={modelo.tarjeta}
          onCerrar={() => setNoEntregar(false)}
        />
      ) : null}
    </>
  );
}

function CabeceraDeRuta({
  ruta,
  modelo,
  opera,
  todas,
}: {
  ruta: RutaDeReparto;
  modelo: ModeloReparto;
  opera: boolean;
  todas: boolean;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusChip
          tono={TONO_ESTADO_RUTA[ruta.estado]}
          etiqueta={ETIQUETA_ESTADO_RUTA[ruta.estado]}
        />
        <span className="text-xs text-texto-secundario tabular-nums">
          {modelo.avance}
        </span>
      </div>
      {todas ? (
        <p role="status" className="text-xs text-texto-secundario">
          Estás viendo todas las sucursales: elige una para operar la ruta.
        </p>
      ) : !opera ? (
        <p role="status" className="text-xs text-texto-secundario">
          Vista de solo lectura: la entrega la marca el operador de la ruta.
        </p>
      ) : null}
    </div>
  );
}

function CuerpoDelTelefono({
  ruta,
  modelo,
  opera,
  conAviso,
  onNoEntregar,
}: {
  ruta: RutaDeReparto;
  modelo: ModeloReparto;
  opera: boolean;
  conAviso: boolean;
  onNoEntregar: () => void;
}) {
  const salir = useMutacion({
    ejecutar: salirARuta,
    exito: "Ruta iniciada.",
  });
  const terminar = useMutacion({
    ejecutar: cerrarRuta,
    exito: (r) => `Ruta terminada: ${ETIQUETA_ESTADO_RUTA[r.estado].toLowerCase()}.`,
  });

  if (modelo.siguiente === "INICIAR") {
    return (
      <div className="grid gap-3">
        <p className="text-sm">
          Sale a las <strong className="tabular-nums">{ruta.salida}</strong> con{" "}
          {formatCantidad(ruta.paradas.length, "entrega", "entregas")}.
        </p>
        {opera ? (
          <Button disabled={salir.pendiente} onClick={() => void salir.ejecutar(ruta.id)}>
            {ETIQUETA_SIGUIENTE_PASO.INICIAR}
          </Button>
        ) : null}
      </div>
    );
  }
  if (modelo.siguiente === "TERMINAR") {
    return (
      <div className="grid gap-3">
        <p className="flex items-center gap-2 text-sm">
          <CheckCircle2 aria-hidden className="size-4 text-exito" />
          Todas las paradas tienen resultado.
        </p>
        {opera ? (
          <Button
            disabled={terminar.pendiente}
            onClick={() => void terminar.ejecutar(ruta.id)}
          >
            {ETIQUETA_SIGUIENTE_PASO.TERMINAR}
          </Button>
        ) : null}
      </div>
    );
  }
  if (modelo.siguiente === "TERMINADA" || !modelo.tarjeta) {
    return (
      <p className="flex items-center gap-2 text-sm">
        <CheckCircle2 aria-hidden className="size-4 text-exito" />
        {ETIQUETA_SIGUIENTE_PASO.TERMINADA}:{" "}
        {ETIQUETA_ESTADO_RUTA[ruta.estado].toLowerCase()}.
      </p>
    );
  }
  return (
    <TarjetaDeParada
      ruta={ruta}
      tarjeta={modelo.tarjeta}
      siguiente={modelo.siguiente}
      opera={opera}
      conAviso={conAviso}
      onNoEntregar={onNoEntregar}
    />
  );
}

function TarjetaDeParada({
  ruta,
  tarjeta,
  siguiente,
  opera,
  conAviso,
  onNoEntregar,
}: {
  ruta: RutaDeReparto;
  tarjeta: TarjetaDeEntrega;
  siguiente: "LLEGAR" | "ENTREGAR";
  opera: boolean;
  conAviso: boolean;
  onNoEntregar: () => void;
}) {
  const paradaId = tarjeta.parada.id;
  const llegar = useMutacion({
    ejecutar: () => llegarAParada(ruta.id, paradaId),
    exito: "Llegada registrada.",
  });
  const avisar = useMutacion({
    ejecutar: () => avisarAlCliente(ruta.id, paradaId, "SALIO"),
    exito: (m) =>
      m.estado === "ENVIADO"
        ? "Cliente avisado."
        : `El aviso no salió: ${m.motivoFalla ?? "sin motivo"}`,
  });
  const entregar = useMutacion({
    ejecutar: () => marcarEntregada(ruta.id, paradaId),
    exito: mensajeDeEntrega,
  });
  const firmar = useMutacion({
    ejecutar: (nombre: string) => firmarEntrega(ruta.id, paradaId, nombre),
    exito: "Firma registrada.",
  });
  const encuesta = useMutacion({
    ejecutar: (valores: { calificacion: number; comentario: string }) =>
      registrarEncuesta(ruta.id, paradaId, valores),
    exito: "Encuesta guardada.",
  });
  const entrega = tarjeta.entrega;

  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <p className="text-xs font-medium text-texto-secundario">{tarjeta.titulo}</p>
        <p className="text-base font-semibold text-texto">{tarjeta.cliente}</p>
        {tarjeta.pedido ? (
          <p className="text-xs text-texto-secundario">Pedido {tarjeta.pedido}</p>
        ) : null}
        {tarjeta.minutos !== null ? (
          <p className="flex items-center gap-1 text-xs text-texto-secundario">
            <MapPin aria-hidden className="size-3.5" />
            {formatNumero(tarjeta.minutos)} min de traslado
          </p>
        ) : null}
      </div>

      {tarjeta.materiales.length > 0 ? (
        <ul className="grid gap-1 rounded-md border border-borde p-2 text-xs">
          {tarjeta.materiales.map((m, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">{m.descripcion}</span>
              <span className="shrink-0 tabular-nums">{m.cantidad}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {conAviso && tarjeta.parada.pedidoId ? (
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip
            tono={TONO_ESTADO_DE_AVISO_AL_CLIENTE[tarjeta.avisoDeSalida]}
            etiqueta={
              tarjeta.avisoDeSalida === "ENVIADO"
                ? "Cliente avisado"
                : `Aviso de salida: ${ETIQUETA_ESTADO_DE_AVISO_AL_CLIENTE[tarjeta.avisoDeSalida].toLowerCase()}`
            }
          />
          {tarjeta.avisoDeSalida !== "ENVIADO" && opera && ruta.estado === "EN_CURSO" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={avisar.pendiente}
              onClick={() => void avisar.ejecutar(undefined)}
            >
              <BellRing aria-hidden />
              Avisar ahora
            </Button>
          ) : null}
        </div>
      ) : null}

      {siguiente === "LLEGAR" ? (
        opera ? (
          <Button
            disabled={llegar.pendiente}
            onClick={() => void llegar.ejecutar(undefined)}
          >
            {ETIQUETA_SIGUIENTE_PASO.LLEGAR}
          </Button>
        ) : null
      ) : (
        <div className="grid gap-3">
          <section aria-labelledby="reparto-evidencia" className="grid gap-2">
            <h4 id="reparto-evidencia" className="text-xs font-medium text-texto">
              Foto de evidencia
            </h4>
            <GaleriaEvidencia
              adjuntos={entrega?.evidencia ?? []}
              vacio="Sin fotos todavía."
              {...(opera
                ? {
                    onAgregar: async (adjunto) => {
                      await agregarEvidencia(ruta.id, paradaId, adjunto);
                    },
                    onQuitar: async (adjunto) => {
                      await quitarEvidencia(ruta.id, paradaId, adjunto.id);
                    },
                  }
                : {})}
            />
          </section>

          <section aria-labelledby="reparto-firma-titulo" className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 id="reparto-firma-titulo" className="text-xs font-medium text-texto">
                Firma de recibido
              </h4>
              <InsigniaDemostracion />
            </div>
            {entrega?.firma ? (
              <p className="text-sm">
                Firmó <strong>{entrega.firma.nombre}</strong>{" "}
                <span className="text-xs text-texto-secundario">
                  {formatMomento(entrega.firma.firmadaEn)}
                </span>
              </p>
            ) : opera ? (
              <FormularioFirma
                pendiente={firmar.pendiente}
                onFirmar={async (nombre) => (await firmar.ejecutar(nombre)).ok}
              />
            ) : (
              <p className="text-xs text-texto-secundario">Sin firma todavía.</p>
            )}
          </section>

          <section aria-labelledby="reparto-encuesta" className="grid gap-2">
            <h4 id="reparto-encuesta" className="text-xs font-medium text-texto">
              Encuesta (opcional)
            </h4>
            {entrega?.encuesta ? (
              <p className="text-sm">
                {formatNumero(entrega.encuesta.calificacion)} de 5
                {entrega.encuesta.comentario ? ` · ${entrega.encuesta.comentario}` : ""}
              </p>
            ) : opera ? (
              <FormularioEncuesta
                pendiente={encuesta.pendiente}
                onGuardar={async (valores) => (await encuesta.ejecutar(valores)).ok}
              />
            ) : (
              <p className="text-xs text-texto-secundario">Sin encuesta.</p>
            )}
          </section>

          {opera ? (
            <div className="grid gap-2">
              <Button
                disabled={!tarjeta.entregar.puede || entregar.pendiente}
                aria-describedby={!tarjeta.entregar.puede ? "reparto-por-que" : undefined}
                onClick={() => void entregar.ejecutar(undefined)}
              >
                <CheckCircle2 aria-hidden />
                {ETIQUETA_SIGUIENTE_PASO.ENTREGAR}
              </Button>
              {!tarjeta.entregar.puede ? (
                <p id="reparto-por-que" className="text-xs text-texto-secundario">
                  {tarjeta.entregar.motivo}
                </p>
              ) : null}
              <Button variant="outline" onClick={onNoEntregar}>
                <PackageX aria-hidden />
                No entregado
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function DialogoDeNoEntrega({
  abierto,
  ruta,
  tarjeta,
  onCerrar,
}: {
  abierto: boolean;
  ruta: RutaDeReparto;
  tarjeta: TarjetaDeEntrega;
  onCerrar: () => void;
}) {
  const noEntregar = useMutacion({
    ejecutar: (motivo: string) => marcarNoEntregada(ruta.id, tarjeta.parada.id, motivo),
    exito: "Parada marcada como no entregada.",
  });
  return (
    <DialogoNoEntrega
      abierto={abierto}
      cliente={tarjeta.cliente}
      pendiente={noEntregar.pendiente}
      onCerrar={onCerrar}
      onConfirmar={async (motivo) => {
        const resultado = await noEntregar.ejecutar(motivo);
        if (resultado.ok) onCerrar();
      }}
    />
  );
}
