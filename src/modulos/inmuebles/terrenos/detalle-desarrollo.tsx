"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, ArrowRight, Grid3x3, LandPlot, Pencil, Plus, X } from "lucide-react";

import {
  BarraProgreso,
  CampoFormulario,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { repoClientes } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  CargandoDetalle,
  Dato,
  DetalleVacio,
  ErrorDeDatos,
  SinDato,
  VolverA,
} from "../comercializacion/piezas";
import { cuadriculaDe } from "./agregados";
import { ChipDeTerreno, RazonesDeTerreno } from "./analisis-de-terrenos";
import { repoDesarrollos, repoGeocercas, repoLotes } from "./datos/repositorios";
import {
  actualizarAvance,
  agregarHito,
  alternarHito,
  moverEtapa,
  quitarHito,
} from "./datos/servicios";
import { DialogoDesarrollo } from "./dialogo-desarrollo";
import { DialogoLotificar } from "./dialogo-lotificar";
import {
  ETIQUETA_ETAPA,
  ETIQUETA_SEMAFORO,
  TONO_SEMAFORO,
  avanceEsperado,
  etapaVecina,
  semaforoDesarrollo,
} from "./dominio/desarrollos";
import { evaluarTerreno } from "./dominio/criterios";
import { valorDeLotes } from "./dominio/lotes";
import type { Desarrollo } from "./dominio/tipos";
import { esquemaHito, type HitoFormulario } from "./esquemas";
import { FichaLote } from "./ficha-lote";
import { LeyendaLotes, Lotificacion } from "./lotificacion";

/** Control del avance: un entero de 0 a 100. */
function ControlAvance({ desarrollo }: { desarrollo: Desarrollo }) {
  const [valor, setValor] = useState(String(desarrollo.avancePct));
  const guardar = useMutacion({
    ejecutar: (avance: number) => actualizarAvance(desarrollo.id, avance),
    exito: (d) => `Avance de ${d.nombre}: ${d.avancePct}%.`,
  });
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(evento) => {
        evento.preventDefault();
        void guardar.ejecutar(Number(valor));
      }}
    >
      <CampoFormulario etiqueta="Avance (%)" htmlFor="desarrollo-avance">
        <Input
          id="desarrollo-avance"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          className="w-28"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
      </CampoFormulario>
      <Button type="submit" variant="outline" disabled={guardar.pendiente}>
        Guardar avance
      </Button>
    </form>
  );
}

function NuevoHito({ desarrollo }: { desarrollo: Desarrollo }) {
  const form = useForm<HitoFormulario>({
    resolver: zodResolver(esquemaHito),
    defaultValues: { titulo: "", fecha: "" },
  });
  const { errors } = form.formState;
  const agregar = useMutacion({
    ejecutar: (hito: HitoFormulario) => agregarHito(desarrollo.id, hito),
    exito: "Hito agregado.",
  });
  return (
    <form
      noValidate
      className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
      onSubmit={form.handleSubmit(async (hito) => {
        const resultado = await agregar.ejecutar(hito);
        if (resultado.ok) form.reset({ titulo: "", fecha: "" });
      })}
    >
      <CampoFormulario
        etiqueta="Hito nuevo"
        htmlFor="hito-titulo"
        error={errors.titulo?.message}
      >
        <Input id="hito-titulo" autoComplete="off" {...form.register("titulo")} />
      </CampoFormulario>
      <CampoFormulario
        etiqueta="Fecha"
        htmlFor="hito-fecha"
        error={errors.fecha?.message}
      >
        <Input id="hito-fecha" type="date" {...form.register("fecha")} />
      </CampoFormulario>
      <Button type="submit" variant="outline" disabled={agregar.pendiente}>
        <Plus aria-hidden />
        Agregar
      </Button>
    </form>
  );
}

/**
 * Detalle de un desarrollo (decisiones 14 a 16): datos, hitos, avance contra
 * lo esperado, la liga al proyecto de obra y, si ya tiene lotes, la
 * lotificación con la ficha de cada lote.
 */
export function DetalleDesarrollo({ desarrolloId }: { desarrolloId: string }) {
  const puedeEditar = usePermiso("inmuebles.terrenos.editar");
  const veLotes = usePermiso("inmuebles.lotes.ver");
  const veProyectos = usePermiso("proyectos.proyectos.ver");
  const conProyectos = useSolucionActiva("proyectos-y-presupuesto");
  const desarrollos = useLista(repoDesarrollos);
  const lotes = useLista(repoLotes);
  const usuarios = useLista(repoUsuarios);
  const clientes = useLista(repoClientes);
  const proyectos = useLista(repoProyectos);
  const geocercas = useLista(repoGeocercas);
  const [loteId, setLoteId] = useState<string | undefined>();
  const [dialogo, setDialogo] = useState<"editar" | "lotificar" | null>(null);

  const mover = useMutacion({
    ejecutar: (direccion: 1 | -1) => moverEtapa(desarrolloId, direccion),
    exito: (d) => `${d.nombre} pasa a ${ETIQUETA_ETAPA[d.etapa].toLowerCase()}.`,
  });
  const alternar = useMutacion({
    ejecutar: (hitoId: string) => alternarHito(desarrolloId, hitoId),
  });
  const quitar = useMutacion({
    ejecutar: (hitoId: string) => quitarHito(desarrolloId, hitoId),
    exito: "Hito quitado.",
  });

  const listas = [desarrollos, lotes, usuarios, clientes, proyectos, geocercas];
  const error = listas.find((l) => l.error)?.error ?? null;
  if (error) return <ErrorDeDatos error={error} />;
  if (listas.some((l) => l.cargando)) return <CargandoDetalle />;

  const desarrollo = desarrollos.datos.find((d) => d.id === desarrolloId);
  if (!desarrollo) {
    return (
      <DetalleVacio
        icono={LandPlot}
        titulo="No encontramos este desarrollo"
        descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
        volver={{ href: "/inmuebles/terrenos", texto: "Volver a terrenos" }}
      />
    );
  }

  const hoy = hoyReal();
  const suyos = lotes.datos.filter((l) => l.desarrolloId === desarrollo.id);
  const cuadricula = cuadriculaDe(suyos);
  const valor = valorDeLotes(suyos);
  const semaforo = semaforoDesarrollo(desarrollo, hoy);
  const terreno = evaluarTerreno(desarrollo, geocercas.datos);
  const esperado = avanceEsperado(desarrollo, hoy);
  const responsable = usuarios.datos.find((u) => u.id === desarrollo.responsableId);
  const proyecto = proyectos.datos.find((p) => p.id === desarrollo.proyectoId);
  const lote = suyos.find((l) => l.id === loteId);
  const anterior = etapaVecina(desarrollo.etapa, -1);
  const siguiente = etapaVecina(desarrollo.etapa, 1);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        titulo={desarrollo.nombre}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{desarrollo.ciudad}</span>
            <StatusChip tono="azul" etiqueta={ETIQUETA_ETAPA[desarrollo.etapa]} />
            <StatusChip
              tono={TONO_SEMAFORO[semaforo]}
              etiqueta={ETIQUETA_SEMAFORO[semaforo]}
            />
            <ChipDeTerreno analisis={terreno} />
          </span>
        }
        acciones={
          <>
            <VolverA href="/inmuebles/terrenos" texto="Terrenos" />
            {puedeEditar ? (
              <>
                {anterior ? (
                  <Button
                    variant="outline"
                    disabled={mover.pendiente}
                    onClick={() => void mover.ejecutar(-1)}
                  >
                    <ArrowLeft aria-hidden />
                    {ETIQUETA_ETAPA[anterior]}
                  </Button>
                ) : null}
                {siguiente ? (
                  <Button
                    variant="outline"
                    disabled={mover.pendiente}
                    onClick={() => void mover.ejecutar(1)}
                  >
                    {ETIQUETA_ETAPA[siguiente]}
                    <ArrowRight aria-hidden />
                  </Button>
                ) : null}
                <Button variant="outline" onClick={() => setDialogo("editar")}>
                  <Pencil aria-hidden />
                  Editar
                </Button>
                <Button onClick={() => setDialogo("lotificar")}>
                  <Grid3x3 aria-hidden />
                  Lotificar
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard titulo="Datos del desarrollo">
          <dl>
            <Dato etiqueta="Inicio">{formatFecha(desarrollo.inicio)}</Dato>
            <Dato etiqueta="Fecha objetivo">{formatFecha(desarrollo.fechaObjetivo)}</Dato>
            <Dato etiqueta="Responsable">
              {responsable?.nombre ?? desarrollo.responsableId}
            </Dato>
            <Dato etiqueta="Área">{formatNumero(desarrollo.areaM2)} m²</Dato>
            <Dato etiqueta="Costo de adquisición">
              <MoneyAmount valor={desarrollo.costoAdquisicion} />
            </Dato>
            {conProyectos ? (
              <Dato etiqueta="Proyecto de obra">
                {proyecto ? (
                  veProyectos ? (
                    <Link
                      href={`/proyectos/${proyecto.id}`}
                      className={buttonVariants({ variant: "link" })}
                    >
                      {proyecto.nombre}
                    </Link>
                  ) : (
                    proyecto.nombre
                  )
                ) : (
                  <SinDato texto="Sin proyecto ligado" />
                )}
              </Dato>
            ) : null}
            {suyos.length > 0 ? (
              <>
                <Dato etiqueta="Vendido">
                  <MoneyAmount valor={valor.vendido} />
                </Dato>
                <Dato etiqueta="Por vender">
                  <MoneyAmount valor={valor.porVender} />
                </Dato>
              </>
            ) : null}
          </dl>
        </SectionCard>
        <SectionCard titulo="Avance">
          <div className="flex flex-col gap-4">
            <dl>
              <Dato etiqueta="Real">
                <BarraProgreso
                  valor={desarrollo.avancePct / 100}
                  tono={TONO_SEMAFORO[semaforo]}
                  etiqueta="Avance real"
                />
              </Dato>
              <Dato etiqueta="Esperado a hoy">
                <BarraProgreso
                  valor={esperado / 100}
                  tono="neutro"
                  etiqueta="Avance esperado"
                />
              </Dato>
              <Dato etiqueta="Diferencia">
                <span className="tabular-nums">
                  {formatPorcentaje((desarrollo.avancePct - esperado) / 100)}
                </span>
              </Dato>
            </dl>
            {puedeEditar ? (
              <ControlAvance key={desarrollo.avancePct} desarrollo={desarrollo} />
            ) : null}
          </div>
        </SectionCard>
      </div>

      <SectionCard
        titulo="Análisis de terreno"
        extra={
          <Link
            href="/inmuebles/analisis-de-terrenos"
            className={buttonVariants({ variant: "link", size: "sm" })}
          >
            Ver en el mapa
          </Link>
        }
      >
        <div className="flex flex-col items-start gap-2">
          <ChipDeTerreno analisis={terreno} />
          <RazonesDeTerreno analisis={terreno} />
        </div>
      </SectionCard>

      <SectionCard titulo="Hitos">
        <div className="flex flex-col gap-4">
          {desarrollo.hitos.length === 0 ? (
            <p className="text-texto-secundario">Sin hitos todavía.</p>
          ) : (
            <ul className="divide-y divide-borde">
              {desarrollo.hitos.map((hito) => (
                <li
                  key={hito.id}
                  className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <Checkbox
                    aria-label={`${hito.titulo} cumplido`}
                    checked={hito.cumplido}
                    disabled={!puedeEditar || alternar.pendiente}
                    onCheckedChange={() => void alternar.ejecutar(hito.id)}
                  />
                  <span
                    className={
                      hito.cumplido ? "text-texto-secundario line-through" : "text-texto"
                    }
                  >
                    {hito.titulo}
                  </span>
                  <span className="ml-auto text-texto-secundario tabular-nums">
                    {formatFecha(hito.fecha)}
                  </span>
                  {puedeEditar ? (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Quitar ${hito.titulo}`}
                      onClick={() => void quitar.ejecutar(hito.id)}
                    >
                      <X aria-hidden />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <SoloConPermiso permiso="inmuebles.terrenos.editar">
            <NuevoHito desarrollo={desarrollo} />
          </SoloConPermiso>
        </div>
      </SectionCard>

      {suyos.length > 0 && veLotes ? (
        <SectionCard
          titulo="Lotificación"
          extra={
            <span className="text-texto-secundario">
              {formatNumero(cuadricula.manzanas.length)} manzanas ·{" "}
              {formatNumero(cuadricula.celdas)} lotes
            </span>
          }
        >
          <div className="flex flex-col gap-4">
            <LeyendaLotes conteo={cuadricula.conteo} />
            <Lotificacion
              cuadricula={cuadricula}
              seleccionadoId={loteId}
              onSeleccionar={setLoteId}
            />
          </div>
        </SectionCard>
      ) : null}

      {lote && veLotes ? (
        <FichaLote
          lote={lote}
          desarrollo={desarrollo}
          clientes={clientes.datos}
          usuarios={usuarios.datos}
          hoy={hoy}
          onCerrar={() => setLoteId(undefined)}
        />
      ) : null}
      {puedeEditar ? (
        <>
          <DialogoDesarrollo
            desarrollo={desarrollo}
            responsables={usuarios.datos.filter((u) => u.activo)}
            proyectos={conProyectos ? proyectos.datos : []}
            abierto={dialogo === "editar"}
            onAbiertoChange={(abierto) => setDialogo(abierto ? "editar" : null)}
          />
          <DialogoLotificar
            desarrollo={desarrollo}
            lotesDelDesarrollo={suyos}
            abierto={dialogo === "lotificar"}
            onAbiertoChange={(abierto) => setDialogo(abierto ? "lotificar" : null)}
          />
        </>
      ) : null}
    </div>
  );
}
