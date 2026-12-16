"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { DoorOpen, FileSignature, Pencil } from "lucide-react";

import {
  GaleriaEvidencia,
  GraficaLineas,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Cliente } from "@/modulos/catalogos";
import { fotosDeCatalogo } from "@/nucleo/archivos";
import { diasEntre } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_CATEGORIA,
  ETIQUETA_GIRO,
  TONO_CATEGORIA,
  contratoVigenteDe,
  type CategoriaLocal,
} from "../dominio/ocupacion";
import { ETIQUETA_ORIGEN_REGLA, describirRegla } from "../dominio/precios";
import { ETIQUETA_RANGO_RENTA, TONO_RANGO_RENTA } from "../dominio/rentas";
import type { CambioDePrecio, ContratoRenta, Local, Plaza } from "../dominio/tipos";
import {
  FOTOS_POR_LOCAL,
  categoriaFotoDe,
  historialDePrecios,
  margenesDeLocal,
} from "./agregados-local";
import { DialogoEditarLocal } from "./dialogo-editar-local";
import { DialogoLiberar } from "./dialogo-liberar";

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[136px_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

const SIN_DATO = <span className="text-texto-terciario">Sin capturar</span>;

/**
 * Ficha de un local en el panel lateral: fotos de catálogo, datos, arrendatario
 * y contrato vigente, precios contra el mínimo, regla, historial de precios y
 * las acciones según permisos.
 */
export function FichaLocal({
  local,
  categoria,
  plaza,
  contratos,
  cambios,
  clientes,
  hoy,
  onCerrar,
}: {
  local: Local;
  categoria: CategoriaLocal;
  plaza: Plaza;
  /** Los contratos del local. */
  contratos: readonly ContratoRenta[];
  /** Los cambios de precio del local. */
  cambios: readonly CambioDePrecio[];
  clientes: readonly Cliente[];
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [liberando, setLiberando] = useState(false);
  const plazasEnCatalogo = useSolucionActiva("erp-de-plazas");
  const puedeCotizar = usePermiso("inmuebles.cotizaciones.crear");

  const fotos = useMemo(
    () => fotosDeCatalogo(categoriaFotoDe(local), local.id, FOTOS_POR_LOCAL),
    [local],
  );
  const eventos = useMemo(() => historialDePrecios(local.historial), [local.historial]);
  const vigente = contratoVigenteDe(local.id, contratos, hoy);
  const arrendatario = clientes.find((c) => c.id === local.clienteId);
  const margenes = margenesDeLocal(local, vigente);
  const planta = plaza.plantas.find((p) => p.id === local.plantaId);
  const cotizable = local.estatus === "DISPONIBLE" && plazasEnCatalogo && puedeCotizar;
  // Solo se libera un local rentado con su contrato vigente (vencido incluido).
  const liberable = local.estatus === "OCUPADO" ? vigente : undefined;

  const secciones = [
    {
      titulo: "Fotos",
      contenido: <GaleriaEvidencia adjuntos={fotos} vacio="Sin fotos del local." />,
    },
    {
      titulo: "Datos del local",
      contenido: (
        <dl>
          <Dato etiqueta="Plaza">
            {plaza.nombre}
            {planta ? ` · ${planta.nombre}` : null}
          </Dato>
          <Dato etiqueta="Área">{formatNumero(local.areaM2)} m²</Dato>
          <Dato etiqueta="Giro">{local.giro ? ETIQUETA_GIRO[local.giro] : SIN_DATO}</Dato>
          <Dato etiqueta="Ancla">{local.ancla ? "Sí" : "No"}</Dato>
          {local.libreDesde ? (
            <Dato etiqueta="Libre desde">{formatFecha(local.libreDesde)}</Dato>
          ) : null}
        </dl>
      ),
    },
    ...(vigente
      ? [
          {
            titulo: "Arrendatario y contrato",
            contenido: (
              <dl>
                <Dato etiqueta="Nombre comercial">
                  {local.nombreComercial ?? SIN_DATO}
                </Dato>
                <Dato etiqueta="Razón social">
                  {arrendatario?.nombre ?? "Cliente no encontrado"}
                </Dato>
                <Dato etiqueta="Contrato">
                  <span className="font-mono">{vigente.folio}</span>
                </Dato>
                <Dato etiqueta="Vigencia">
                  {formatFecha(vigente.inicio)} a {formatFecha(vigente.fin)}
                  {categoria === "POR_VENCER" ? (
                    <span className="ml-2">
                      <StatusChip
                        tono={TONO_CATEGORIA.POR_VENCER}
                        etiqueta={
                          diasEntre(hoy, vigente.fin) < 0
                            ? "Vencido"
                            : `Vence en ${diasEntre(hoy, vigente.fin)} días`
                        }
                      />
                    </span>
                  ) : null}
                </Dato>
                <Dato etiqueta="Renta mensual">
                  <MoneyAmount valor={vigente.rentaMensual} />
                </Dato>
              </dl>
            ),
          },
        ]
      : []),
    {
      titulo: "Precios",
      contenido: (
        <dl>
          <Dato etiqueta="Precio de lista">
            <MoneyAmount valor={local.precioVigente} />
          </Dato>
          <Dato etiqueta="Mínimo autorizado">
            <MoneyAmount valor={local.precioMinimo} />
          </Dato>
          <Dato etiqueta="Margen sobre mínimo">
            <span className="tabular-nums">{formatPorcentaje(margenes.margenLista)}</span>
          </Dato>
          {margenes.renta ? (
            <Dato etiqueta="Renta contra mínimo">
              <span className="inline-flex flex-wrap items-center gap-2">
                <MoneyAmount valor={margenes.renta.diferencia} conSigno />
                <span className="text-texto-secundario tabular-nums">
                  {formatPorcentaje(margenes.renta.diferenciaPct / 100)}
                </span>
                <StatusChip
                  tono={TONO_RANGO_RENTA[margenes.renta.rango]}
                  etiqueta={ETIQUETA_RANGO_RENTA[margenes.renta.rango]}
                />
              </span>
            </Dato>
          ) : null}
        </dl>
      ),
    },
    {
      titulo: "Regla de actualización",
      contenido: (
        <div className="flex flex-wrap items-center gap-2">
          <span>{describirRegla(local.regla)}</span>
          <StatusChip
            tono={local.origenRegla === "HEREDADA" ? "neutro" : "azul"}
            etiqueta={ETIQUETA_ORIGEN_REGLA[local.origenRegla]}
          />
        </div>
      ),
    },
    {
      titulo: "Historial de precios",
      contenido: (
        <div className="space-y-4">
          <GraficaLineas
            datos={eventos.map((e) => ({
              etiqueta: String(e.anio),
              lista: e.lista,
              minimo: e.minimo,
            }))}
            claveX="etiqueta"
            series={[
              { clave: "lista", etiqueta: "Lista", tono: "serie1" },
              { clave: "minimo", etiqueta: "Mínimo", tono: "serie3" },
            ]}
            formatoValor={formatMonedaCompacta}
            etiqueta={`Historial de precios del local ${local.codigo}`}
            alto={180}
          />
          <Timeline
            eventos={eventos.map((evento) => ({
              id: evento.id,
              titulo: evento.motivo,
              fecha: evento.fecha,
              detalle: `Lista ${formatMonedaCompacta(evento.lista)}${
                evento.incrementoPct === null
                  ? ""
                  : ` (${formatPorcentaje(evento.incrementoPct / 100, 2)})`
              } · mínimo ${formatMonedaCompacta(evento.minimo)}`,
              tono: evento.incrementoPct === null ? "neutro" : "azul",
            }))}
          />
        </div>
      ),
    },
  ];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={`Local ${local.codigo}`}
        subtitulo={local.nombreComercial ?? plaza.nombre}
        estado={
          <StatusChip
            tono={TONO_CATEGORIA[categoria]}
            etiqueta={ETIQUETA_CATEGORIA[categoria]}
          />
        }
        secciones={secciones}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            {cotizable ? (
              <Link
                href={`/inmuebles/cotizaciones/nueva?local=${local.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <FileSignature aria-hidden />
                Cotizar
              </Link>
            ) : null}
            <SoloConPermiso permiso="inmuebles.plazas.editar">
              {liberable ? (
                <Button variant="outline" onClick={() => setLiberando(true)}>
                  <DoorOpen aria-hidden />
                  Liberar
                </Button>
              ) : null}
              <Button onClick={() => setEditando(true)}>
                <Pencil aria-hidden />
                Editar
              </Button>
            </SoloConPermiso>
          </div>
        }
      />
      <DialogoEditarLocal
        local={local}
        abierto={editando}
        onAbiertoChange={setEditando}
      />
      {liberable ? (
        <DialogoLiberar
          local={local}
          contrato={liberable}
          arrendatario={
            local.nombreComercial ?? arrendatario?.nombre ?? "su arrendatario"
          }
          cambios={cambios}
          hoy={hoy}
          abierto={liberando}
          onAbiertoChange={setLiberando}
        />
      ) : null}
    </>
  );
}
