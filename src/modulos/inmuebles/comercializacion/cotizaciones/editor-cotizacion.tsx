"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { PantallaNoDisponible } from "@/components/layout/pantalla-no-disponible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ETIQUETA_TIPO_PERSONA, repoClientes } from "@/modulos/catalogos";
import { repoLocales, repoPlazas, type Local } from "@/modulos/inmuebles";
import type { Cliente } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatPorcentaje } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { ETIQUETA_GIRO, GIROS } from "../../dominio/ocupacion";
import { describirRegla } from "../../dominio/precios";
import { ETIQUETA_RANGO_RENTA, TONO_RANGO_RENTA } from "../../dominio/rentas";
import {
  ETIQUETA_ORIGEN_DE_PROSPECTO,
  ORIGENES_DE_PROSPECTO,
  campanaDeCotizacion,
} from "../../operacion/dominio/campanas";
import type { Campana } from "../../operacion/dominio/tipos";
import { repoCampanas } from "../../operacion/datos/repositorios";
import { EditorRegla } from "../../precios/editor-regla";
import { crearCotizacion, editarCotizacion } from "../datos/servicios";
import { MESES_CON_AVAL } from "../dominio/candados";
import { localCotizable, resumenEconomico } from "../dominio/cotizacion";
import type { CotizacionRenta } from "../dominio/tipos";
import type { Plaza } from "../../dominio/tipos";
import { CargandoDetalle, ErrorDeDatos, useAlcanceCotizaciones } from "../piezas";
import {
  cotizacionVacia,
  entradaDeFormulario,
  esquemaCotizacion,
  formularioDeCotizacion,
  opcionesDeCampana,
  type CotizacionFormulario,
  type TipoDestinatario,
} from "./esquemas";

const OPCIONES_DESTINATARIO: readonly { valor: TipoDestinatario; etiqueta: string }[] = [
  { valor: "CLIENTE", etiqueta: "Cliente del catálogo" },
  { valor: "PROSPECTO", etiqueta: "Prospecto" },
];

const ITEMS_GIRO: Record<string, string> = { ...ETIQUETA_GIRO };

const SIN_ORIGEN = "sin-origen";
const SIN_CAMPANA = "sin-campana";

const OPCIONES_ORIGEN = [
  { valor: SIN_ORIGEN, etiqueta: "Sin origen" },
  ...ORIGENES_DE_PROSPECTO.map((origen) => ({
    valor: origen,
    etiqueta: ETIQUETA_ORIGEN_DE_PROSPECTO[origen],
  })),
];
const ITEMS_TIPO_PERSONA: Record<string, string> = { ...ETIQUETA_TIPO_PERSONA };

/** Lista, mínimo y la diferencia de la renta capturada, siempre a la vista (decisión 5). */
function ContraMinimo({
  local,
  valores,
}: {
  local: Local;
  valores: Pick<
    CotizacionFormulario,
    "rentaMensual" | "plazoMeses" | "depositoMeses" | "mesesGracia"
  >;
}) {
  const capturada = Number.isFinite(valores.rentaMensual) ? valores.rentaMensual : 0;
  const resumen = resumenEconomico(
    {
      rentaMensual: capturada,
      plazoMeses: Number.isFinite(valores.plazoMeses) ? valores.plazoMeses : 0,
      depositoMeses: Number.isFinite(valores.depositoMeses) ? valores.depositoMeses : 0,
      mesesGracia: Number.isFinite(valores.mesesGracia) ? valores.mesesGracia : 0,
    },
    local.precioMinimo,
  );
  const bajo = resumen.diferenciaMinimo < 0;
  return (
    <div className="grid gap-3 rounded-md bg-superficie-hundida p-3 sm:grid-cols-4">
      <div>
        <p className="text-xs text-texto-secundario">Precio de lista</p>
        <MoneyAmount valor={local.precioVigente} />
      </div>
      <div>
        <p className="text-xs text-texto-secundario">Mínimo autorizado</p>
        <MoneyAmount valor={local.precioMinimo} />
      </div>
      <div>
        <p className="text-xs text-texto-secundario">Contra el mínimo</p>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <MoneyAmount valor={resumen.diferenciaMinimo} conSigno />
          <span className="text-texto-secundario tabular-nums">
            {formatPorcentaje(resumen.diferenciaPct / 100)}
          </span>
        </span>
      </div>
      <div className="flex items-end">
        <StatusChip
          tono={bajo ? TONO_RANGO_RENTA.BAJO_MINIMO : TONO_RANGO_RENTA.MAS_10}
          etiqueta={
            bajo
              ? `${ETIQUETA_RANGO_RENTA.BAJO_MINIMO}: el contrato pedirá excepción`
              : "Cumple el mínimo"
          }
        />
      </div>
    </div>
  );
}

interface PropsFormulario {
  cotizacion?: CotizacionRenta;
  localInicialId?: string;
  onGuardada: (cotizacion: CotizacionRenta) => void;
  onCancelar: () => void;
}

/**
 * Formulario de una cotización de renta (decisiones 4 y 5): alta con su local
 * o edición de una abierta. La renta nace en el precio de lista y se puede
 * guardar debajo del mínimo; eso bloquea el contrato, no la captura. Espera a
 * tener los datos para fijar los valores iniciales una sola vez.
 */
export function FormularioCotizacion(props: PropsFormulario) {
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const campanas = useLista(repoCampanas);
  const error =
    locales.error ?? plazas.error ?? clientes.error ?? usuarios.error ?? campanas.error;
  if (error) return <ErrorDeDatos error={error} />;
  if (
    locales.cargando ||
    plazas.cargando ||
    clientes.cargando ||
    usuarios.cargando ||
    campanas.cargando
  ) {
    return <CargandoDetalle />;
  }
  return (
    <FormularioConDatos
      {...props}
      locales={locales.datos}
      plazas={plazas.datos}
      clientes={clientes.datos}
      usuarios={usuarios.datos}
      campanas={campanas.datos}
    />
  );
}

function FormularioConDatos({
  cotizacion,
  localInicialId,
  onGuardada,
  onCancelar,
  locales,
  plazas,
  clientes,
  usuarios,
  campanas,
}: PropsFormulario & {
  locales: readonly Local[];
  plazas: readonly Plaza[];
  clientes: readonly Cliente[];
  usuarios: readonly Usuario[];
  campanas: readonly Campana[];
}) {
  const { usuario } = useSesion();
  const { veTodas } = useAlcanceCotizaciones();
  const [pactando, setPactando] = useState(false);

  const vendedores = usuarios.filter((u) => u.esVendedor && u.activo);
  const vendedorPorOmision =
    usuario?.esVendedor || !veTodas ? (usuario?.id ?? "") : (vendedores[0]?.id ?? "");
  const localInicial = locales.find((l) => l.id === localInicialId && localCotizable(l));
  const form = useForm<CotizacionFormulario>({
    resolver: zodResolver(esquemaCotizacion),
    defaultValues: cotizacion
      ? formularioDeCotizacion(cotizacion)
      : cotizacionVacia(
          localInicial,
          vendedorPorOmision,
          hoyReal(),
          localInicial?.giro ?? GIROS[0],
        ),
  });
  const { errors } = form.formState;
  const valores = useWatch({ control: form.control });
  const localId = useWatch({ control: form.control, name: "localId" });
  const tipoDestinatario = useWatch({ control: form.control, name: "tipoDestinatario" });
  const reglaPropia = useWatch({ control: form.control, name: "reglaPropia" });
  const plazoMeses = useWatch({ control: form.control, name: "plazoMeses" });
  const local = locales.find((l) => l.id === localId);

  const guardar = useMutacion({
    ejecutar: async (datos: CotizacionFormulario) => {
      const elegido = locales.find((l) => l.id === datos.localId);
      // Si cambiaron la sucursal con el formulario abierto, el local elegido ya no está.
      if (!elegido) {
        throw new ErrorDeNegocio(
          "El local elegido no está en la sucursal activa: elígelo de nuevo.",
        );
      }
      const entrada = entradaDeFormulario(datos, elegido);
      return cotizacion
        ? editarCotizacion(cotizacion.id, entrada)
        : crearCotizacion(elegido.id, entrada);
    },
    exito: (guardada) =>
      cotizacion ? "Cotización actualizada." : `Cotización ${guardada.folio} creada.`,
  });

  async function enviar(datos: CotizacionFormulario) {
    const resultado = await guardar.ejecutar(datos);
    if (resultado.ok) onGuardada(resultado.salida);
  }

  function elegirLocal(id: string) {
    const elegido = locales.find((l) => l.id === id);
    form.setValue("localId", id, { shouldValidate: true });
    form.setValue("reglaPropia", null);
    if (elegido) {
      form.setValue("rentaMensual", elegido.precioVigente);
      if (elegido.giro) form.setValue("giro", elegido.giro);
    }
  }

  const plazaDe = new Map(plazas.map((p) => [p.id, p.nombre]));
  const opcionesLocal = locales
    .filter((l) => localCotizable(l) || l.id === cotizacion?.localId)
    .flatMap((l) => {
      const plaza = plazaDe.get(l.plazaId);
      return plaza
        ? [
            {
              valor: l.id,
              etiqueta: `${l.codigo} · ${plaza}`,
              descripcion: l.estatus === "EN_COTIZACION" ? "En cotización" : "Disponible",
            },
          ]
        : [];
    });
  const reglaVigente = reglaPropia ?? local?.regla;
  const opcionesCampana = [
    { valor: SIN_CAMPANA, etiqueta: "Sin campaña" },
    ...opcionesDeCampana(
      campanas,
      local?.sucursalId,
      hoyReal(),
      (cotizacion && campanaDeCotizacion(cotizacion)) ?? "",
    ).map((campana) => ({
      valor: campana.id,
      etiqueta: campana.nombre,
      descripcion: ETIQUETA_ORIGEN_DE_PROSPECTO[campana.canal],
    })),
  ];

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="flex flex-col gap-4">
      <SectionCard titulo="Local">
        <div className="flex flex-col gap-3">
          <CampoFormulario
            etiqueta="Local"
            htmlFor="cotizacion-local"
            requerido
            error={errors.localId?.message}
            ayuda={cotizacion ? "El local de una cotización no cambia." : undefined}
          >
            <SelectorBuscable
              id="cotizacion-local"
              opciones={opcionesLocal}
              valor={localId || undefined}
              onChange={elegirLocal}
              marcador="Buscar local disponible"
              vacio="No hay locales disponibles en la sucursal elegida."
              disabled={cotizacion !== undefined}
              aria-invalid={errors.localId ? true : undefined}
            />
          </CampoFormulario>
          {local ? (
            <ContraMinimo
              local={local}
              valores={{
                rentaMensual: valores.rentaMensual ?? Number.NaN,
                plazoMeses: valores.plazoMeses ?? Number.NaN,
                depositoMeses: valores.depositoMeses ?? Number.NaN,
                mesesGracia: valores.mesesGracia ?? Number.NaN,
              }}
            />
          ) : null}
        </div>
      </SectionCard>

      <SectionCard titulo="Arrendatario">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="tipoDestinatario"
              render={({ field }) => (
                <SegmentedControl<TipoDestinatario>
                  etiqueta="A quién se le cotiza"
                  opciones={OPCIONES_DESTINATARIO}
                  valor={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
          {tipoDestinatario === "CLIENTE" ? (
            <div className="sm:col-span-2">
              <CampoFormulario
                etiqueta="Cliente"
                htmlFor="cotizacion-cliente"
                requerido
                error={errors.clienteId?.message}
              >
                <Controller
                  control={form.control}
                  name="clienteId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizacion-cliente"
                      opciones={clientes
                        .filter((c) => c.activo || c.id === field.value)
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
            </div>
          ) : (
            <>
              <CampoFormulario
                etiqueta="Nombre o razón social"
                htmlFor="cotizacion-prospecto"
                requerido
                error={errors.prospectoNombre?.message}
              >
                <Input
                  id="cotizacion-prospecto"
                  autoComplete="off"
                  aria-invalid={errors.prospectoNombre ? true : undefined}
                  {...form.register("prospectoNombre")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Tipo de persona"
                htmlFor="cotizacion-tipo-persona"
                requerido
              >
                <Controller
                  control={form.control}
                  name="prospectoTipoPersona"
                  render={({ field }) => (
                    <Select
                      items={ITEMS_TIPO_PERSONA}
                      value={field.value}
                      onValueChange={(valor) =>
                        field.onChange(valor === "FISICA" ? "FISICA" : "MORAL")
                      }
                    >
                      <SelectTrigger id="cotizacion-tipo-persona" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MORAL">
                          {ETIQUETA_TIPO_PERSONA.MORAL}
                        </SelectItem>
                        <SelectItem value="FISICA">
                          {ETIQUETA_TIPO_PERSONA.FISICA}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="RFC"
                htmlFor="cotizacion-rfc"
                error={errors.prospectoRfc?.message}
                ayuda="Puede faltar al cotizar; para generar el contrato debe ser válido."
              >
                <Input
                  id="cotizacion-rfc"
                  autoComplete="off"
                  className="uppercase"
                  aria-invalid={errors.prospectoRfc ? true : undefined}
                  {...form.register("prospectoRfc")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Contacto"
                htmlFor="cotizacion-contacto"
                error={errors.prospectoContacto?.message}
                ayuda="Teléfono o correo."
              >
                <Input
                  id="cotizacion-contacto"
                  autoComplete="off"
                  {...form.register("prospectoContacto")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Origen"
                htmlFor="cotizacion-origen"
                ayuda="Por dónde llegó el prospecto."
              >
                <Controller
                  control={form.control}
                  name="prospectoOrigen"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizacion-origen"
                      opciones={OPCIONES_ORIGEN}
                      valor={field.value || SIN_ORIGEN}
                      onChange={(valor) =>
                        field.onChange(
                          ORIGENES_DE_PROSPECTO.find((origen) => origen === valor) ?? "",
                        )
                      }
                      marcador="Buscar origen"
                    />
                  )}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Campaña"
                htmlFor="cotizacion-campana"
                ayuda={
                  local
                    ? "Las vigentes de la sucursal del local."
                    : "Elige primero el local: las campañas son de su sucursal."
                }
              >
                <Controller
                  control={form.control}
                  name="prospectoCampanaId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizacion-campana"
                      opciones={opcionesCampana}
                      valor={field.value || SIN_CAMPANA}
                      onChange={(valor) =>
                        field.onChange(valor === SIN_CAMPANA ? "" : valor)
                      }
                      marcador="Buscar campaña"
                      vacio="No hay campañas vigentes en la sucursal del local."
                    />
                  )}
                />
              </CampoFormulario>
            </>
          )}
          <CampoFormulario etiqueta="Giro" htmlFor="cotizacion-giro" requerido>
            <Controller
              control={form.control}
              name="giro"
              render={({ field }) => (
                <Select
                  items={ITEMS_GIRO}
                  value={field.value}
                  onValueChange={(valor) => {
                    const giro = GIROS.find((g) => g === valor);
                    if (giro) field.onChange(giro);
                  }}
                >
                  <SelectTrigger id="cotizacion-giro" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GIROS.map((giro) => (
                      <SelectItem key={giro} value={giro}>
                        {ETIQUETA_GIRO[giro]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Nombre comercial"
            htmlFor="cotizacion-nombre-comercial"
            requerido
            error={errors.nombreComercial?.message}
          >
            <Input
              id="cotizacion-nombre-comercial"
              autoComplete="off"
              aria-invalid={errors.nombreComercial ? true : undefined}
              {...form.register("nombreComercial")}
            />
          </CampoFormulario>
        </div>
      </SectionCard>

      <SectionCard titulo="Términos">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CampoFormulario
            etiqueta="Renta mensual"
            htmlFor="cotizacion-renta"
            requerido
            error={errors.rentaMensual?.message}
            ayuda="Nace en el precio de lista."
          >
            <Controller
              control={form.control}
              name="rentaMensual"
              render={({ field }) => (
                <CampoMoneda
                  id="cotizacion-renta"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.rentaMensual ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Plazo (meses)"
            htmlFor="cotizacion-plazo"
            requerido
            error={errors.plazoMeses?.message}
            ayuda="De 1 a 60 meses."
          >
            <Input
              id="cotizacion-plazo"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              aria-invalid={errors.plazoMeses ? true : undefined}
              {...form.register("plazoMeses", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Inicio del contrato"
            htmlFor="cotizacion-inicio"
            requerido
            error={errors.inicioContrato?.message}
          >
            <Input
              id="cotizacion-inicio"
              type="date"
              aria-invalid={errors.inicioContrato ? true : undefined}
              {...form.register("inicioContrato")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Depósito (meses)"
            htmlFor="cotizacion-deposito"
            requerido
            error={errors.depositoMeses?.message}
          >
            <Input
              id="cotizacion-deposito"
              type="number"
              inputMode="numeric"
              min={0}
              max={12}
              aria-invalid={errors.depositoMeses ? true : undefined}
              {...form.register("depositoMeses", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Meses de gracia"
            htmlFor="cotizacion-gracia"
            requerido
            error={errors.mesesGracia?.message}
          >
            <Input
              id="cotizacion-gracia"
              type="number"
              inputMode="numeric"
              min={0}
              aria-invalid={errors.mesesGracia ? true : undefined}
              {...form.register("mesesGracia", { valueAsNumber: true })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Aval o fianza"
            htmlFor="cotizacion-aval"
            error={errors.aval?.message}
            ayuda={
              Number.isFinite(plazoMeses) && plazoMeses >= MESES_CON_AVAL
                ? `Con ${MESES_CON_AVAL} meses o más, el contrato lo exige.`
                : `Se exige desde ${MESES_CON_AVAL} meses de plazo.`
            }
          >
            <Input id="cotizacion-aval" autoComplete="off" {...form.register("aval")} />
          </CampoFormulario>
          <div className="sm:col-span-2 lg:col-span-3">
            <p className="mb-1.5 text-sm font-medium text-texto">
              Regla de actualización pactada
            </p>
            {reglaVigente ? (
              <div className="flex flex-wrap items-center gap-2">
                <span>{describirRegla(reglaVigente)}</span>
                <StatusChip
                  tono={reglaPropia ? "azul" : "neutro"}
                  etiqueta={reglaPropia ? "Pactada" : "La del local"}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPactando(true)}
                >
                  Pactar otra
                </Button>
                {reglaPropia ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => form.setValue("reglaPropia", null)}
                  >
                    Usar la del local
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="text-texto-secundario">Elige el local para ver su regla.</p>
            )}
          </div>
          {veTodas ? (
            <CampoFormulario
              etiqueta="Vendedor"
              htmlFor="cotizacion-vendedor"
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
                    <SelectTrigger id="cotizacion-vendedor" className="w-full">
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
          ) : null}
        </div>
      </SectionCard>

      <AccionesFormulario
        onCancelar={onCancelar}
        pendiente={guardar.pendiente}
        textoGuardar={cotizacion ? "Guardar cambios" : "Crear cotización"}
      />
      {reglaVigente ? (
        <EditorRegla
          titulo="Pactar otra regla"
          descripcion="La regla con que se actualizará la renta de este contrato."
          regla={reglaVigente}
          abierto={pactando}
          onAbiertoChange={setPactando}
          pendiente={false}
          onGuardar={async (regla) => {
            form.setValue("reglaPropia", regla);
            return true;
          }}
        />
      ) : null}
    </form>
  );
}

/** Pantalla de una cotización nueva; llega con `?local=` desde la ficha del local. */
export function PantallaNuevaCotizacion({ localId }: { localId?: string }) {
  const router = useRouter();
  return (
    <SoloConPermiso
      permiso="inmuebles.cotizaciones.crear"
      alterno={<PantallaNoDisponible motivo="sin-permiso" />}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          titulo="Nueva cotización de renta"
          descripcion="Se guarda como borrador; desde su detalle se envía y se aparta el local 72 horas."
        />
        <FormularioCotizacion
          localInicialId={localId}
          onGuardada={(c) => router.push(`/inmuebles/cotizaciones/${c.folio}`)}
          onCancelar={() => router.push("/inmuebles/cotizaciones")}
        />
      </div>
    </SoloConPermiso>
  );
}
