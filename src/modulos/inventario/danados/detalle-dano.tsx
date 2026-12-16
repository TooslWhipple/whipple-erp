"use client";

import { useState } from "react";
import { Ban, CheckCircle2, ClipboardCheck, Mail, Play, Receipt } from "lucide-react";

import {
  CampoFormulario,
  DialogoConfirmar,
  GaleriaEvidencia,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Proveedor } from "@/modulos/catalogos";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";
import { repoMensajes } from "@/nucleo/mensajeria";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato, SinDato } from "../comun/piezas";
import {
  agregarEvidenciaDano,
  avisarAlProveedor,
  cancelarDano,
  descontarCargo,
  finalizarDano,
  iniciarDano,
  quitarEvidenciaDano,
} from "../datos/servicios-danos";
import {
  ETIQUETA_DISPOSICION_DANO,
  ETIQUETA_ESTADO_CARGO,
  ETIQUETA_ESTATUS_DANO,
  ETIQUETA_TIPO_DANO,
  TONO_ESTADO_CARGO,
  TONO_ESTATUS_DANO,
  bajaAlFinalizar,
  cargoAProveedor,
  danoAbierto,
  formatTiempo,
} from "../dominio/danos";
import type { FilaDano } from "./agregados";
import { DialogoEvaluacionDano } from "./dialogo-dano";

/**
 * Detalle de un daño (captura `p10-3`): los dos ejes con sus chips (físico y
 * financiero), la disposición, el cargo al proveedor, la evidencia, el aviso
 * simulado al proveedor y las acciones según estatus y permiso (decisión 17).
 */
export function DetalleDano({
  fila,
  almacen,
  proveedores,
  onCerrar,
}: {
  fila: FilaDano;
  /** Clave y nombre del almacén del daño. */
  almacen: string;
  proveedores: readonly Proveedor[];
  onCerrar: () => void;
}) {
  const { dano } = fila;
  const puedeEditar = usePermiso("inventario.danados.editar");
  const puedeAvanzar = usePermiso("inventario.danados.avanzar");
  const mensajes = useLista(repoMensajes);
  const [evaluando, setEvaluando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [descontando, setDescontando] = useState(false);

  const abierto = danoAbierto(dano);
  const cargo = cargoAProveedor(dano);
  const ultimoAviso = mensajes.datos
    .filter((m) => m.origen.modulo === "inventario" && m.origen.id === dano.id)
    .reduce<(typeof mensajes.datos)[number] | undefined>(
      (ultimo, m) => (!ultimo || m.enviadoEn > ultimo.enviadoEn ? m : ultimo),
      undefined,
    );

  const iniciar = useMutacion({
    ejecutar: () => iniciarDano(dano.id),
    exito: (d) => `${d.folio} se está realizando.`,
  });
  const finalizar = useMutacion({
    ejecutar: () => finalizarDano(dano.id),
    exito: (d) => `${d.folio} quedó finalizado.`,
  });
  const descontar = useMutacion({
    ejecutar: () => descontarCargo(dano.id),
    exito: (d) => `Se registró el descuento del cargo de ${d.folio}.`,
  });
  const avisar = useMutacion({
    ejecutar: () => avisarAlProveedor(dano.id),
    exito: (m) =>
      m.estado === "ENVIADO"
        ? "Se avisó al proveedor por correo."
        : `El aviso no salió: ${m.motivoFalla ?? "sin motivo"}`,
  });
  const evidencia = {
    onAgregar: async (adjunto: ArchivoAdjunto) => {
      await agregarEvidenciaDano(dano.id, adjunto);
    },
    onQuitar: async (adjunto: ArchivoAdjunto) => {
      await quitarEvidenciaDano(dano.id, adjunto.id);
    },
  };

  const secciones = [
    {
      titulo: "Datos del daño",
      contenido: (
        <dl>
          <Dato etiqueta="Producto">{fila.producto}</Dato>
          <Dato etiqueta="Almacén">{almacen}</Dato>
          <Dato etiqueta="Piezas">{formatNumero(dano.cantidad)}</Dato>
          <Dato etiqueta="Tipo de daño">{ETIQUETA_TIPO_DANO[dano.tipoDano]}</Dato>
          <Dato etiqueta="Descripción">{dano.descripcion}</Dato>
          <Dato etiqueta="Registro">
            {formatMomento(dano.creadoEn)} · {fila.registradoPor}
          </Dato>
          <Dato etiqueta="Tiempo transcurrido">
            {formatTiempo(fila.tiempo)}
            {abierto ? null : " (detenido al cerrar)"}
          </Dato>
          {dano.motivoCancelacion ? (
            <Dato etiqueta="Motivo de cancelación">{dano.motivoCancelacion}</Dato>
          ) : null}
        </dl>
      ),
    },
    {
      titulo: "Disposición y cargo al proveedor",
      contenido: (
        <dl>
          <Dato etiqueta="Disposición">
            {ETIQUETA_DISPOSICION_DANO[dano.disposicion]}
          </Dato>
          <Dato etiqueta="Proveedor">{fila.proveedor ?? <SinDato />}</Dato>
          <Dato etiqueta="Costo unitario">
            <MoneyAmount valor={dano.costoUnitario} />
          </Dato>
          <Dato etiqueta="Cargo">
            <MoneyAmount valor={cargo} />
          </Dato>
          <Dato etiqueta="Estado del cargo">
            <StatusChip
              tono={TONO_ESTADO_CARGO[fila.estadoCargo]}
              etiqueta={ETIQUETA_ESTADO_CARGO[fila.estadoCargo]}
            />
            {dano.cargoDescontadoEn ? ` el ${formatFecha(dano.cargoDescontadoEn)}` : null}
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Evidencia",
      contenido: (
        <GaleriaEvidencia
          adjuntos={dano.adjuntos}
          vacio="Sin fotos del daño."
          {...(abierto && puedeEditar ? evidencia : {})}
        />
      ),
    },
    {
      titulo: "Aviso al proveedor",
      contenido: (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">Conexión de demostración</Badge>
            <span className="text-texto-secundario">Correo simulado: no sale nada.</span>
          </div>
          {ultimoAviso ? (
            <p className="flex flex-wrap items-center gap-2">
              <StatusChip
                tono={ultimoAviso.estado === "ENVIADO" ? "verde" : "rojo"}
                etiqueta={ultimoAviso.estado === "ENVIADO" ? "Enviado" : "Fallido"}
              />
              <span className="text-texto-secundario">
                {formatMomento(ultimoAviso.enviadoEn)}
                {ultimoAviso.motivoFalla ? ` · ${ultimoAviso.motivoFalla}` : ""}
              </span>
            </p>
          ) : (
            <p className="text-texto-secundario">Aún no se avisa al proveedor.</p>
          )}
          {puedeEditar ? (
            <Button
              size="sm"
              variant="outline"
              disabled={avisar.pendiente}
              onClick={() => void avisar.ejecutar(undefined)}
            >
              <Mail /> Avisar al proveedor
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={dano.folio}
        subtitulo={`${fila.producto} · ${fila.sucursal}`}
        estado={
          <span className="flex flex-wrap gap-2">
            <StatusChip
              tono={TONO_ESTATUS_DANO[dano.estatus]}
              etiqueta={ETIQUETA_ESTATUS_DANO[dano.estatus]}
            />
            <StatusChip
              tono={TONO_ESTADO_CARGO[fila.estadoCargo]}
              etiqueta={ETIQUETA_ESTADO_CARGO[fila.estadoCargo]}
            />
          </span>
        }
        secciones={secciones}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            {abierto && puedeEditar ? (
              <Button variant="outline" onClick={() => setEvaluando(true)}>
                <ClipboardCheck /> Evaluar
              </Button>
            ) : null}
            {fila.estadoCargo === "PENDIENTE" && puedeEditar ? (
              <Button variant="outline" onClick={() => setDescontando(true)}>
                <Receipt /> Registrar descuento
              </Button>
            ) : null}
            {abierto && puedeAvanzar && !dano.cargoDescontadoEn ? (
              <Button variant="destructive" onClick={() => setCancelando(true)}>
                <Ban /> Cancelar
              </Button>
            ) : null}
            {dano.estatus === "POR_REALIZAR" && puedeAvanzar ? (
              <Button
                disabled={iniciar.pendiente}
                onClick={() => void iniciar.ejecutar(undefined)}
              >
                <Play /> Iniciar
              </Button>
            ) : null}
            {dano.estatus === "REALIZANDO" && puedeAvanzar ? (
              <Button onClick={() => setFinalizando(true)}>
                <CheckCircle2 /> Finalizar
              </Button>
            ) : null}
          </div>
        }
      />
      <DialogoEvaluacionDano
        abierto={evaluando}
        onAbiertoChange={setEvaluando}
        dano={dano}
        proveedores={proveedores}
      />
      <DialogoConfirmar
        abierto={finalizando}
        onAbiertoChange={setFinalizando}
        titulo={`Finalizar ${dano.folio}`}
        descripcion={
          bajaAlFinalizar(dano)
            ? `La pieza sale del almacén: se registra un ajuste de baja de ${formatNumero(dano.cantidad)} piezas.`
            : "La reparación no mueve el inventario."
        }
        textoConfirmar="Finalizar"
        onConfirmar={async () => {
          const resultado = await finalizar.ejecutar(undefined);
          if (resultado.ok) setFinalizando(false);
        }}
      />
      <DialogoConfirmar
        abierto={descontando}
        onAbiertoChange={setDescontando}
        titulo={`Registrar el descuento de ${dano.folio}`}
        descripcion="El cargo queda como descontado al proveedor; el estatus físico del daño no cambia. Después ya no se cancela ni cambian su disposición ni sus piezas."
        textoConfirmar="Registrar descuento"
        onConfirmar={async () => {
          const resultado = await descontar.ejecutar(undefined);
          if (resultado.ok) setDescontando(false);
        }}
      />
      <DialogoCancelar
        folio={dano.folio}
        id={dano.id}
        abierto={cancelando}
        onAbiertoChange={setCancelando}
      />
    </>
  );
}

function DialogoCancelar({
  id,
  folio,
  abierto,
  onAbiertoChange,
}: {
  id: string;
  folio: string;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const [motivo, setMotivo] = useState("");
  const cancelar = useMutacion({
    ejecutar: (texto: string) => cancelarDano(id, texto),
    exito: (d) => `Se canceló ${d.folio}.`,
  });
  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (abrir) setMotivo("");
        onAbiertoChange(abrir);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar {folio}</DialogTitle>
          <DialogDescription>
            El daño deja de contar como cargo y en los indicadores; no se puede reabrir.
          </DialogDescription>
        </DialogHeader>
        <CampoFormulario etiqueta="Motivo" htmlFor="dano-motivo-cancelacion" requerido>
          <Textarea
            id="dano-motivo-cancelacion"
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
            variant="destructive"
            disabled={!motivo.trim() || cancelar.pendiente}
            onClick={async () => {
              const resultado = await cancelar.ejecutar(motivo);
              if (resultado.ok) onAbiertoChange(false);
            }}
          >
            Cancelar daño
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
