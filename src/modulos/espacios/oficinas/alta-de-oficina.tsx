"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Plus, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";

import {
  BotonImprimir,
  CampoFormulario,
  DialogoConfirmar,
  GaleriaEvidencia,
  ListaDesplegable,
  MotivoDeshabilitado,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  type OpcionSelector,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ArchivoAdjunto } from "@/nucleo/archivos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import type { Empresa } from "@/nucleo/sesion/tipos";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { Dato } from "../comun/piezas";
import {
  actualizarFotosDeEspacio,
  guardarEspacio,
  publicarEspacio,
  terminarContratoDeOficina,
} from "../datos/servicios";
import {
  ETIQUETA_ESTADO_DE_OFICINA,
  ETIQUETA_TIPO_DE_ESPACIO,
  SERVICIOS_COMUNES,
  TIPOS_DE_ESPACIO,
  TONO_ESTADO_DE_OFICINA,
  contratoVigenteDeOficina,
  esSala,
  estadoDeOficina,
  lugaresLibres,
  motivoSinTarifa,
  problemasDePublicacion,
  siguienteLugarLibre,
  tarifaDe,
  textoDeTarifa,
} from "../dominio/oficinas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  SedeDeEspacios,
  TarifaDeEspacio,
} from "../dominio/tipos";
import { ContratoDeOficinaImprimible } from "./contrato-imprimible";
import { DialogoContrato } from "./dialogo-contrato";
import {
  ESPACIO_VACIO,
  entradaDeEspacio,
  esquemaEspacio,
  valoresDeEspacio,
  type EspacioFormulario,
} from "./esquemas";

const ETIQUETA_PUBLICACION = {
  enDisponibilidad: "Visible en el plano de disponibilidad",
  enLinkProspectos: "En el link para prospectos",
  reservableEnApp: "Reservable en la app del cliente",
} as const;

const CASILLAS = ["enDisponibilidad", "enLinkProspectos", "reservableEnApp"] as const;

/** Los valores iniciales de un espacio nuevo: la primera sede, su primer piso y su primer lugar libre. */
function valoresIniciales(
  sedes: readonly SedeDeEspacios[],
  espacios: readonly Espacio[],
): EspacioFormulario {
  const sede = sedes[0];
  const piso = sede?.pisos[0];
  const lugar = piso ? siguienteLugarLibre(piso, espacios) : undefined;
  return {
    ...ESPACIO_VACIO,
    sedeId: sede?.id ?? "",
    pisoId: piso?.id ?? "",
    lugarId: lugar?.id ?? "",
  };
}

/** «Lugar 7»: la posición del lugar en su piso. */
function etiquetaDeLugar(lugares: readonly { id: string }[], lugarId: string): string {
  return `Lugar ${lugares.findIndex((lugar) => lugar.id === lugarId) + 1}`;
}

/**
 * Alta y edición de un espacio (captura p29-2, decisiones 6 y 7): datos del
 * espacio con sus servicios y fotos, la tarifa del tarifario, las tres casillas
 * de publicación y, en una oficina guardada, su contrato con hoja imprimible.
 * Con `motivoSinSucursal` (decisión 25) se consulta pero no se escribe: guardar,
 * publicar, contratar y terminar quedan deshabilitados con el motivo visible, y
 * la galería de fotos queda de solo lectura.
 */
export function AltaDeOficina({
  espacio,
  sedes,
  espacios,
  tarifas,
  contratos,
  apartados,
  clientes,
  datosDeCliente,
  empresa,
  hoy,
  ahora,
  motivoSinSucursal,
  onVolver,
  onGuardado,
}: {
  espacio?: Espacio;
  sedes: readonly SedeDeEspacios[];
  espacios: readonly Espacio[];
  tarifas: readonly TarifaDeEspacio[];
  contratos: readonly ContratoDeOficina[];
  apartados: readonly ApartadoDeOficina[];
  clientes: readonly OpcionSelector[];
  datosDeCliente: ReadonlyMap<string, { nombre: string; rfc: string }>;
  empresa?: Empresa;
  hoy: FechaISO;
  ahora: MomentoISO;
  motivoSinSucursal?: string;
  onVolver: () => void;
  onGuardado: (espacioId: string) => void;
}) {
  const form = useForm<EspacioFormulario>({
    resolver: zodResolver(esquemaEspacio),
    defaultValues: espacio
      ? valoresDeEspacio(espacio)
      : valoresIniciales(sedes, espacios),
  });
  const { errors } = form.formState;
  const valores = useWatch({ control: form.control });
  // Las fotos de un espacio guardado se guardan al subirlas o quitarlas; las de
  // uno nuevo viven aquí hasta su primer guardado.
  const [fotosNuevas, setFotosNuevas] = useState<ArchivoAdjunto[]>([]);
  const fotos = espacio ? espacio.fotos : fotosNuevas;
  const [nuevoServicio, setNuevoServicio] = useState("");
  const [generando, setGenerando] = useState(false);
  const [terminando, setTerminando] = useState(false);

  const guardar = useMutacion({
    ejecutar: (valoresAGuardar: EspacioFormulario) =>
      guardarEspacio(entradaDeEspacio(valoresAGuardar, fotos), espacio?.id),
    exito: (guardado) =>
      guardado.estado === "PUBLICADO" ? "Cambios guardados." : "Borrador guardado.",
  });
  const publicar = useMutacion({
    ejecutar: (espacioId: string) => publicarEspacio(espacioId),
    exito: (publicado) => `${publicado.nombre} publicado.`,
  });
  const terminar = useMutacion({
    ejecutar: (contratoId: string) => terminarContratoDeOficina(contratoId),
    exito: (contrato) => `Contrato ${contrato.folio} terminado: la oficina queda libre.`,
  });

  const sede = sedes.find((s) => s.id === valores.sedeId);
  const piso = sede?.pisos.find((p) => p.id === valores.pisoId);
  const libres = piso ? lugaresLibres(piso, espacios, espacio?.id) : [];
  const tipo = valores.tipo ?? ESPACIO_VACIO.tipo;
  const tarifa = valores.sedeId ? tarifaDe(tarifas, valores.sedeId, tipo) : undefined;
  const servicios = valores.servicios ?? [];
  const contrato = espacio
    ? contratoVigenteDeOficina(espacio.id, contratos, hoy)
    : undefined;
  const estadoOficina =
    espacio && !esSala(espacio.tipo)
      ? estadoDeOficina(espacio.id, contratos, apartados, hoy, ahora)
      : undefined;
  const publicado = espacio?.estado === "PUBLICADO";
  const problemas = problemasDePublicacion(
    {
      ...entradaDeEspacio({ ...ESPACIO_VACIO, ...valores, tipo, servicios }, fotos),
      estado: espacio?.estado ?? "BORRADOR",
    },
    tarifa,
  );
  const motivoBloqueo = contrato
    ? `Tiene el contrato ${contrato.folio} vigente: no cambian su sede, piso, lugar ni tipo.`
    : undefined;

  /**
   * Guarda las fotos del espacio guardado, o las deja en el formulario si es
   * nuevo. La galería avisa del resultado y, si falla, no borra el archivo.
   */
  async function guardarFotos(nuevas: ArchivoAdjunto[]): Promise<void> {
    if (espacio) await actualizarFotosDeEspacio(espacio.id, nuevas);
    else setFotosNuevas(nuevas);
  }

  function elegirSede(sedeId: string) {
    const nueva = sedes.find((s) => s.id === sedeId);
    const primerPiso = nueva?.pisos[0];
    form.setValue("sedeId", sedeId, { shouldValidate: true });
    form.setValue("pisoId", primerPiso?.id ?? "", { shouldValidate: true });
    form.setValue(
      "lugarId",
      primerPiso ? (lugaresLibres(primerPiso, espacios, espacio?.id)[0]?.id ?? "") : "",
      { shouldValidate: true },
    );
  }

  function elegirPiso(pisoId: string) {
    const nuevo = sede?.pisos.find((p) => p.id === pisoId);
    form.setValue("pisoId", pisoId, { shouldValidate: true });
    form.setValue(
      "lugarId",
      nuevo ? (lugaresLibres(nuevo, espacios, espacio?.id)[0]?.id ?? "") : "",
      { shouldValidate: true },
    );
  }

  function alternarServicio(servicio: string) {
    form.setValue(
      "servicios",
      servicios.includes(servicio)
        ? servicios.filter((s) => s !== servicio)
        : [...servicios, servicio],
    );
  }

  function agregarServicio() {
    const servicio = nuevoServicio.trim();
    if (!servicio) return;
    if (!servicios.includes(servicio))
      form.setValue("servicios", [...servicios, servicio]);
    setNuevoServicio("");
  }

  const guardarBorrador = form.handleSubmit(async (datos) => {
    const resultado = await guardar.ejecutar(datos);
    if (resultado.ok) onGuardado(resultado.salida.id);
  });

  const guardarYPublicar = form.handleSubmit(async (datos) => {
    const resultado = await guardar.ejecutar(datos);
    if (!resultado.ok) return;
    onGuardado(resultado.salida.id);
    await publicar.ejecutar(resultado.salida.id);
  });

  const pendiente = guardar.pendiente || publicar.pendiente;
  const idMotivoSinSucursal = "motivo-espacio-sin-sucursal";
  const idMotivoTerminar = "motivo-terminar-contrato";
  const extras = servicios.filter((s) => !SERVICIOS_COMUNES.includes(s));
  const idMotivoContrato = "motivo-generar-contrato";
  const motivoContrato =
    motivoSinSucursal ??
    (!publicado
      ? "Publica la oficina antes de rentarla."
      : tarifa
        ? undefined
        : motivoSinTarifa(tipo));
  const ubicacion = sede && piso ? `${sede.nombre} · ${piso.nombre}` : "";

  return (
    <div className="space-y-4">
      <div data-no-imprimir className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={onVolver}>
          <ArrowLeft aria-hidden />
          Volver a la lista
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip
            tono={publicado ? "verde" : "neutro"}
            etiqueta={publicado ? "Publicado" : "Borrador"}
          />
          {estadoOficina ? (
            <StatusChip
              tono={TONO_ESTADO_DE_OFICINA[estadoOficina]}
              etiqueta={ETIQUETA_ESTADO_DE_OFICINA[estadoOficina]}
            />
          ) : null}
        </div>
      </div>

      <form
        data-no-imprimir
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          if (motivoSinSucursal === undefined) void guardarBorrador();
        }}
        className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start"
      >
        <SectionCard
          titulo={espacio ? `Datos de ${espacio.nombre}` : "Datos del espacio"}
        >
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ListaDesplegable
                id="espacio-sede"
                etiqueta="Sede"
                opciones={sedes.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
                valor={valores.sedeId ?? ""}
                onChange={elegirSede}
                disabled={contrato !== undefined}
              />
              <ListaDesplegable
                id="espacio-piso"
                etiqueta="Piso"
                opciones={(sede?.pisos ?? []).map((p) => ({
                  valor: p.id,
                  etiqueta: p.nombre,
                }))}
                valor={valores.pisoId ?? ""}
                onChange={elegirPiso}
                disabled={contrato !== undefined}
              />
              <div className="grid gap-1.5">
                <ListaDesplegable
                  id="espacio-lugar"
                  etiqueta="Lugar libre del plano"
                  opciones={libres.map((lugar) => ({
                    valor: lugar.id,
                    etiqueta: etiquetaDeLugar(piso?.lugares ?? [], lugar.id),
                  }))}
                  valor={valores.lugarId ?? ""}
                  onChange={(lugarId) =>
                    form.setValue("lugarId", lugarId, { shouldValidate: true })
                  }
                  disabled={contrato !== undefined || libres.length === 0}
                />
                {errors.lugarId?.message ? (
                  <p role="alert" className="text-xs text-peligro">
                    {errors.lugarId.message}
                  </p>
                ) : piso && libres.length === 0 ? (
                  <p className="text-xs text-texto-terciario">
                    El piso no tiene lugares libres.
                  </p>
                ) : null}
              </div>
              <ListaDesplegable
                id="espacio-tipo"
                etiqueta="Tipo"
                opciones={TIPOS_DE_ESPACIO.map((t) => ({
                  valor: t,
                  etiqueta: ETIQUETA_TIPO_DE_ESPACIO[t],
                }))}
                valor={tipo}
                onChange={(nuevo) => form.setValue("tipo", nuevo)}
                disabled={contrato !== undefined}
              />
            </div>
            {motivoBloqueo ? (
              <MotivoDeshabilitado id="motivo-bloqueo-ubicacion" motivo={motivoBloqueo} />
            ) : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <CampoFormulario
                etiqueta="Nombre o número"
                htmlFor="espacio-nombre"
                requerido
                error={errors.nombre?.message}
              >
                <Input
                  id="espacio-nombre"
                  maxLength={60}
                  aria-invalid={errors.nombre ? true : undefined}
                  {...form.register("nombre")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Capacidad (personas)"
                htmlFor="espacio-capacidad"
                error={errors.capacidad?.message}
              >
                <Input
                  id="espacio-capacidad"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  className="tabular-nums"
                  aria-invalid={errors.capacidad ? true : undefined}
                  {...form.register("capacidad", { valueAsNumber: true })}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Superficie (m²)"
                htmlFor="espacio-superficie"
                error={errors.superficieM2?.message}
              >
                <Input
                  id="espacio-superficie"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  className="tabular-nums"
                  aria-invalid={errors.superficieM2 ? true : undefined}
                  {...form.register("superficieM2", { valueAsNumber: true })}
                />
              </CampoFormulario>
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-xs font-medium text-texto">
                Servicios incluidos
              </legend>
              <div className="flex flex-wrap gap-2">
                {SERVICIOS_COMUNES.map((servicio) => {
                  const activo = servicios.includes(servicio);
                  return (
                    <button
                      key={servicio}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => alternarServicio(servicio)}
                      className={cn(
                        "h-control rounded-full border px-3 text-sm transition-colors duration-150 ease-salida",
                        activo
                          ? "border-marca bg-marca-sutil text-texto"
                          : "border-borde-fuerte bg-superficie text-texto-secundario hover:border-texto-terciario",
                      )}
                    >
                      {servicio}
                    </button>
                  );
                })}
                {extras.map((servicio) => (
                  <span
                    key={servicio}
                    className="inline-flex h-control items-center gap-1 rounded-full border border-marca bg-marca-sutil pr-1 pl-3 text-sm"
                  >
                    {servicio}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Quitar ${servicio}`}
                      onClick={() => alternarServicio(servicio)}
                    >
                      <X aria-hidden />
                    </Button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Label htmlFor="espacio-servicio-nuevo" className="sr-only">
                  Otro servicio
                </Label>
                <Input
                  id="espacio-servicio-nuevo"
                  value={nuevoServicio}
                  maxLength={40}
                  placeholder="Otro servicio"
                  onChange={(evento) => setNuevoServicio(evento.target.value)}
                  onKeyDown={(evento) => {
                    if (evento.key === "Enter") {
                      evento.preventDefault();
                      agregarServicio();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!nuevoServicio.trim()}
                  onClick={agregarServicio}
                >
                  <Plus aria-hidden />
                  Agregar
                </Button>
              </div>
            </fieldset>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-xs font-medium text-texto">Fotos</legend>
              <GaleriaEvidencia
                adjuntos={fotos}
                vacio="Sin fotos: publicar exige al menos una."
                {...(motivoSinSucursal
                  ? {}
                  : {
                      onAgregar: (adjunto: ArchivoAdjunto) =>
                        guardarFotos([...fotos, adjunto]),
                      onQuitar: (adjunto: ArchivoAdjunto) =>
                        guardarFotos(fotos.filter((foto) => foto.id !== adjunto.id)),
                    })}
              />
            </fieldset>
          </div>
        </SectionCard>

        <div className="grid gap-4">
          <SectionCard titulo="Tarifa asignada">
            {tarifa ? (
              <dl>
                <Dato etiqueta="Tarifa">
                  <span className="font-medium tabular-nums">
                    {textoDeTarifa(tarifa)}
                  </span>
                </Dato>
                <Dato etiqueta="Origen">{`Tarifario de ${sede?.nombre ?? "la sede"}`}</Dato>
              </dl>
            ) : (
              <p className="text-sm text-atencion">{motivoSinTarifa(tipo)}</p>
            )}
          </SectionCard>

          <SectionCard titulo="Publicación">
            <div className="grid gap-3">
              {CASILLAS.map((casilla) => (
                <label
                  key={casilla}
                  htmlFor={`espacio-${casilla}`}
                  className="flex items-center gap-2 text-sm text-texto"
                >
                  <Checkbox
                    id={`espacio-${casilla}`}
                    checked={valores[casilla] ?? false}
                    onCheckedChange={(marcado) =>
                      form.setValue(casilla, marcado === true)
                    }
                  />
                  {ETIQUETA_PUBLICACION[casilla]}
                </label>
              ))}
              {problemas.length > 0 ? (
                <div className="rounded-md border border-atencion bg-atencion-sutil p-3 text-sm">
                  <p className="font-medium">
                    {publicado
                      ? "Para guardar el publicado falta:"
                      : "Para publicar falta:"}
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {problemas.map((problema) => (
                      <li key={problema}>{problema}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <SoloConPermiso
                permiso={espacio ? "espacios.oficinas.editar" : "espacios.oficinas.crear"}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={motivoSinSucursal !== undefined || pendiente}
                    aria-describedby={motivoSinSucursal ? idMotivoSinSucursal : undefined}
                  >
                    {guardar.pendiente
                      ? "Guardando…"
                      : publicado
                        ? "Guardar cambios"
                        : "Guardar borrador"}
                  </Button>
                  {publicado ? null : (
                    <SoloConPermiso permiso="espacios.oficinas.publicar">
                      <Button
                        type="button"
                        disabled={motivoSinSucursal !== undefined || pendiente}
                        aria-describedby={
                          motivoSinSucursal ? idMotivoSinSucursal : undefined
                        }
                        onClick={() => void guardarYPublicar()}
                      >
                        {publicar.pendiente ? "Publicando…" : "Publicar espacio"}
                      </Button>
                    </SoloConPermiso>
                  )}
                </div>
                {motivoSinSucursal ? (
                  <MotivoDeshabilitado
                    id={idMotivoSinSucursal}
                    motivo={motivoSinSucursal}
                  />
                ) : null}
              </SoloConPermiso>
            </div>
          </SectionCard>

          {espacio && !esSala(espacio.tipo) ? (
            <SectionCard titulo="Contrato">
              {contrato ? (
                <div className="grid gap-3">
                  <dl>
                    <Dato etiqueta="Folio">
                      <span className="font-mono">{contrato.folio}</span>
                    </Dato>
                    <Dato etiqueta="Cliente">
                      {datosDeCliente.get(contrato.clienteId)?.nombre ??
                        contrato.clienteId}
                    </Dato>
                    <Dato etiqueta="Vigencia">
                      {`${formatFecha(contrato.inicio)} al ${formatFecha(contrato.fin)}`}
                    </Dato>
                    <Dato etiqueta="Renta">{`${formatMoneda(contrato.rentaMensual)} al mes`}</Dato>
                  </dl>
                  <SoloConPermiso permiso="espacios.oficinas.contratar">
                    <div className="flex flex-col items-start gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={motivoSinSucursal !== undefined || terminar.pendiente}
                        aria-describedby={
                          motivoSinSucursal ? idMotivoTerminar : undefined
                        }
                        onClick={() => setTerminando(true)}
                      >
                        Terminar contrato
                      </Button>
                      {motivoSinSucursal ? (
                        <MotivoDeshabilitado
                          id={idMotivoTerminar}
                          motivo={motivoSinSucursal}
                        />
                      ) : null}
                    </div>
                  </SoloConPermiso>
                </div>
              ) : (
                <div className="grid gap-2">
                  <p className="text-sm text-texto-secundario">
                    La oficina no tiene contrato vigente.
                  </p>
                  <SoloConPermiso permiso="espacios.oficinas.contratar">
                    <div className="flex flex-col items-start gap-1">
                      <Button
                        type="button"
                        disabled={motivoContrato !== undefined}
                        aria-describedby={motivoContrato ? idMotivoContrato : undefined}
                        onClick={() => setGenerando(true)}
                      >
                        Generar contrato
                      </Button>
                      {motivoContrato ? (
                        <MotivoDeshabilitado
                          id={idMotivoContrato}
                          motivo={motivoContrato}
                        />
                      ) : null}
                    </div>
                  </SoloConPermiso>
                </div>
              )}
            </SectionCard>
          ) : null}
        </div>
      </form>

      {espacio && contrato ? (
        <div className="space-y-3">
          <div data-no-imprimir className="flex justify-end">
            <BotonImprimir etiqueta="Imprimir contrato" />
          </div>
          <ContratoDeOficinaImprimible
            contrato={contrato}
            espacio={espacio}
            ubicacion={ubicacion}
            arrendatario={datosDeCliente.get(contrato.clienteId)}
            arrendador={
              empresa ? { razonSocial: empresa.razonSocial, rfc: empresa.rfc } : undefined
            }
          />
        </div>
      ) : null}

      {espacio ? (
        <DialogoContrato
          abierto={generando}
          onAbiertoChange={setGenerando}
          espacio={espacio}
          tarifa={tarifa}
          clientes={clientes}
          hoy={hoy}
        />
      ) : null}
      {contrato ? (
        <DialogoConfirmar
          abierto={terminando}
          onAbiertoChange={setTerminando}
          titulo={`Terminar el contrato ${contrato.folio}`}
          descripcion="La oficina queda libre y ya no se emiten sus mensualidades. Las ya emitidas siguen en cuentas por cobrar."
          textoConfirmar="Terminar contrato"
          destructivo
          onConfirmar={async () => {
            const resultado = await terminar.ejecutar(contrato.id);
            if (resultado.ok) setTerminando(false);
          }}
        />
      ) : null}
    </div>
  );
}
