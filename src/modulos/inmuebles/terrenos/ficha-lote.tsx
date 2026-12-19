"use client";

import { useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { BadgeCheck, DoorOpen, FileSignature, HandCoins } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
  GaleriaEvidencia,
  MoneyAmount,
  PanelDetalle,
  SelectorBuscable,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { sumarDias } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato, SinDato } from "../comercializacion/piezas";
import {
  entregarDocumentoLote,
  operarLote,
  quitarDocumentoLote,
} from "./datos/servicios";
import {
  DOCUMENTOS_LOTE,
  ETIQUETA_DOCUMENTO_LOTE,
  ETIQUETA_ESTADO_LOTE,
  ETIQUETA_USO,
  TONO_ESTADO_LOTE,
  apartadoLoteVencido,
  errorDeAccion,
  siguientePaso,
  type AccionLote,
} from "./dominio/lotes";
import type { Desarrollo, Lote, TipoDocumentoLote } from "./dominio/tipos";
import { esquemaApartado, type ApartadoFormulario } from "./esquemas";

/** Días que dura un apartado por omisión. */
const DIAS_DE_APARTADO = 15;

function DialogoApartar({
  lote,
  clientes,
  vendedores,
  hoy,
  abierto,
  onAbiertoChange,
}: {
  lote: Lote;
  clientes: readonly Cliente[];
  vendedores: readonly Usuario[];
  hoy: FechaISO;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<ApartadoFormulario>({
    resolver: zodResolver(esquemaApartado),
    values: {
      clienteId: "",
      vendedorId: vendedores[0]?.id ?? "",
      apartadoHasta: sumarDias(hoy, DIAS_DE_APARTADO),
    },
  });
  const { errors } = form.formState;
  const apartar = useMutacion({
    ejecutar: (apartado: ApartadoFormulario) =>
      operarLote(lote.id, { tipo: "APARTAR", apartado }),
    exito: (l) => `Lote ${l.clave} apartado.`,
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apartar el lote {lote.clave}</DialogTitle>
          <DialogDescription>
            El siguiente paso es la firma de promesa; si el apartado vence, se señala y se
            puede liberar.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (valores) => {
            const resultado = await apartar.ejecutar(valores);
            if (resultado.ok) onAbiertoChange(false);
          })}
        >
          <CampoFormulario
            etiqueta="Cliente"
            htmlFor="apartar-cliente"
            requerido
            error={errors.clienteId?.message}
          >
            <Controller
              control={form.control}
              name="clienteId"
              render={({ field }) => (
                <SelectorBuscable
                  id="apartar-cliente"
                  opciones={clientes
                    .filter((c) => c.activo)
                    .map((c) => ({
                      valor: c.id,
                      etiqueta: c.nombre,
                      descripcion: c.rfc,
                    }))}
                  valor={field.value || undefined}
                  onChange={field.onChange}
                  marcador="Buscar cliente"
                  aria-invalid={errors.clienteId ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Vendedor"
            htmlFor="apartar-vendedor"
            requerido
            error={errors.vendedorId?.message}
          >
            <Controller
              control={form.control}
              name="vendedorId"
              render={({ field }) => (
                <Select
                  items={Object.fromEntries(vendedores.map((u) => [u.id, u.nombre]))}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="apartar-vendedor" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {vendedores.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Apartado hasta"
            htmlFor="apartar-hasta"
            requerido
            error={errors.apartadoHasta?.message}
          >
            <Input
              id="apartar-hasta"
              type="date"
              min={hoy}
              {...form.register("apartadoHasta")}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={apartar.pendiente}
            textoGuardar="Apartar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DocumentoDelLote({
  lote,
  tipo,
  editable,
}: {
  lote: Lote;
  tipo: TipoDocumentoLote;
  editable: boolean;
}) {
  const documento = lote.expediente.find((d) => d.tipo === tipo);
  const marcar = useMutacion({
    ejecutar: () => entregarDocumentoLote(lote.id, tipo),
    exito: `${ETIQUETA_DOCUMENTO_LOTE[tipo]} entregado.`,
  });
  const quitar = useMutacion({
    ejecutar: () => quitarDocumentoLote(lote.id, tipo),
    exito: `${ETIQUETA_DOCUMENTO_LOTE[tipo]} quitado del expediente.`,
  });
  return (
    <li className="space-y-2 py-2 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{ETIQUETA_DOCUMENTO_LOTE[tipo]}</span>
        <StatusChip
          tono={documento ? "verde" : "ambar"}
          etiqueta={
            documento ? `Entregado el ${formatFecha(documento.entregadoEl)}` : "Falta"
          }
        />
        {editable ? (
          <span className="ml-auto">
            {documento ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void quitar.ejecutar(undefined)}
              >
                Quitar
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={marcar.pendiente}
                onClick={() => void marcar.ejecutar(undefined)}
              >
                Marcar entregado
              </Button>
            )}
          </span>
        ) : null}
      </div>
      {documento?.adjunto || editable ? (
        <GaleriaEvidencia
          adjuntos={documento?.adjunto ? [documento.adjunto] : []}
          vacio="Sin archivo adjunto."
          {...(editable
            ? {
                onAgregar: async (adjunto) => {
                  await entregarDocumentoLote(lote.id, tipo, adjunto);
                },
                ...(documento?.adjunto
                  ? {
                      onQuitar: async () => {
                        await entregarDocumentoLote(lote.id, tipo);
                      },
                    }
                  : {}),
              }
            : {})}
        />
      ) : null}
    </li>
  );
}

const TEXTO_ACCION: Record<
  Exclude<AccionLote, "APARTAR">,
  { titulo: string; boton: string }
> = {
  VENDER: { titulo: "Vender", boton: "Registrar venta" },
  ESCRITURAR: { titulo: "Escriturar", boton: "Escriturar" },
  LIBERAR: { titulo: "Liberar el apartado de", boton: "Liberar" },
};

/**
 * Ficha del lote (decisión 15): superficie, uso, precio, estado, cliente,
 * responsable, expediente con archivos, siguiente paso e historial, con los
 * botones del ciclo según su estado y el permiso `inmuebles.lotes.operar`.
 */
export function FichaLote({
  lote,
  desarrollo,
  clientes,
  usuarios,
  hoy,
  onCerrar,
}: {
  lote: Lote;
  desarrollo: Desarrollo;
  clientes: readonly Cliente[];
  usuarios: readonly Usuario[];
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const puedeOperar = usePermiso("inmuebles.lotes.operar");
  const [apartando, setApartando] = useState(false);
  const [confirmando, setConfirmando] = useState<Exclude<AccionLote, "APARTAR"> | null>(
    null,
  );
  const operar = useMutacion({
    ejecutar: (tipo: Exclude<AccionLote, "APARTAR">) => operarLote(lote.id, { tipo }),
    exito: (l) => `Lote ${l.clave}: ${ETIQUETA_ESTADO_LOTE[l.estado].toLowerCase()}.`,
  });
  const cliente = clientes.find((c) => c.id === lote.clienteId);
  const vendedor = usuarios.find((u) => u.id === lote.vendedorId);
  const vencido = apartadoLoteVencido(lote, hoy);
  const nombreDe = (id: string) => usuarios.find((u) => u.id === id)?.nombre ?? id;

  const boton = (accion: AccionLote, contenido: ReactNode, variante?: "outline") => {
    const motivo = errorDeAccion(lote, accion, desarrollo, hoy);
    return (
      <Button
        key={accion}
        variant={variante}
        disabled={motivo !== null}
        title={motivo ?? undefined}
        onClick={() =>
          accion === "APARTAR" ? setApartando(true) : setConfirmando(accion)
        }
      >
        {contenido}
      </Button>
    );
  };

  const acciones = !puedeOperar
    ? null
    : lote.estado === "DISPONIBLE"
      ? [
          boton(
            "APARTAR",
            <>
              <HandCoins aria-hidden />
              Apartar
            </>,
          ),
        ]
      : lote.estado === "APARTADO"
        ? [
            boton(
              "LIBERAR",
              <>
                <DoorOpen aria-hidden />
                Liberar
              </>,
              "outline",
            ),
            boton(
              "VENDER",
              <>
                <FileSignature aria-hidden />
                Vender
              </>,
            ),
          ]
        : lote.estado === "VENDIDO"
          ? [
              boton(
                "ESCRITURAR",
                <>
                  <BadgeCheck aria-hidden />
                  Escriturar
                </>,
              ),
            ]
          : null;

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={`Lote ${lote.clave}`}
        subtitulo={desarrollo.nombre}
        estado={
          <span className="inline-flex flex-wrap gap-1.5">
            <StatusChip
              tono={TONO_ESTADO_LOTE[lote.estado]}
              etiqueta={ETIQUETA_ESTADO_LOTE[lote.estado]}
            />
            {vencido ? <StatusChip tono="rojo" etiqueta="Apartado vencido" /> : null}
          </span>
        }
        secciones={[
          {
            titulo: "Datos del lote",
            contenido: (
              <dl>
                <Dato etiqueta="Superficie">{formatNumero(lote.superficieM2)} m²</Dato>
                <Dato etiqueta="Uso">{ETIQUETA_USO[lote.uso]}</Dato>
                <Dato etiqueta="Precio">
                  <MoneyAmount valor={lote.precio} />
                </Dato>
                <Dato etiqueta="Responsable">{lote.responsable}</Dato>
                <Dato etiqueta="Cliente">
                  {cliente?.nombre ?? <SinDato texto="Sin cliente" />}
                </Dato>
                <Dato etiqueta="Vendedor">
                  {vendedor?.nombre ?? <SinDato texto="Sin vendedor" />}
                </Dato>
                {lote.apartadoHasta ? (
                  <Dato etiqueta="Apartado hasta">{formatFecha(lote.apartadoHasta)}</Dato>
                ) : null}
                <Dato etiqueta="Siguiente paso">
                  <span className="font-medium">{siguientePaso(lote)}</span>
                </Dato>
              </dl>
            ),
          },
          {
            titulo: "Expediente",
            contenido: (
              <ul className="divide-y divide-borde">
                {DOCUMENTOS_LOTE.map((tipo) => (
                  <DocumentoDelLote
                    key={tipo}
                    lote={lote}
                    tipo={tipo}
                    editable={puedeOperar}
                  />
                ))}
              </ul>
            ),
          },
          {
            titulo: "Historial",
            contenido: (
              <Timeline
                eventos={lote.historial.map((movimiento, i) => ({
                  id: `${movimiento.momento}-${i}`,
                  titulo: movimiento.nota,
                  detalle: `${ETIQUETA_ESTADO_LOTE[movimiento.estado]} · ${nombreDe(movimiento.usuarioId)}`,
                  fecha: movimiento.momento.slice(0, 10),
                  tono: TONO_ESTADO_LOTE[movimiento.estado],
                }))}
              />
            ),
          },
        ]}
        acciones={
          acciones ? (
            <div className="flex flex-wrap justify-end gap-2">{acciones}</div>
          ) : undefined
        }
      />
      {lote.estado === "DISPONIBLE" ? (
        <DialogoApartar
          lote={lote}
          clientes={clientes}
          vendedores={usuarios.filter(
            (u) => u.esVendedor && u.activo && u.sucursalId === lote.sucursalId,
          )}
          hoy={hoy}
          abierto={apartando}
          onAbiertoChange={setApartando}
        />
      ) : null}
      {confirmando ? (
        <DialogoConfirmar
          abierto
          onAbiertoChange={(abierto) => setConfirmando(abierto ? confirmando : null)}
          titulo={`${TEXTO_ACCION[confirmando].titulo} el lote ${lote.clave}`}
          descripcion={
            confirmando === "LIBERAR"
              ? "Vuelve a disponible, sin cliente ni vendedor."
              : `Queda ${ETIQUETA_ESTADO_LOTE[confirmando === "VENDER" ? "VENDIDO" : "ESCRITURADO"].toLowerCase()}; el movimiento se guarda en su historial.`
          }
          textoConfirmar={TEXTO_ACCION[confirmando].boton}
          destructivo={confirmando === "LIBERAR"}
          onConfirmar={async () => {
            const resultado = await operar.ejecutar(confirmando);
            if (resultado.ok) {
              setConfirmando(null);
            }
          }}
        />
      ) : null}
    </>
  );
}
