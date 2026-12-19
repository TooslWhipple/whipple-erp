"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import {
  CampoFormulario,
  CampoMoneda,
  SelectorBuscable,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Producto } from "@/modulos/catalogos";
import {
  ETIQUETA_METODO_PAGO,
  FORMAS_DE_COBRO,
  datosDeFormulario,
  validarCobro,
  type CuentaBancaria,
  type CuentaPorCobrar,
} from "@/modulos/finanzas";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { RutaDeReparto } from "../../dominio/tipos";
import { cobrarEnRuta, enviarCierre, levantarPedido } from "../datos/servicios-asesores";
import {
  armarEntradaDePedido,
  totalDePedido,
  type RenglonDePedido,
  type ResumenDelCierre,
} from "../dominio/asesores";
import { facturasPorCobrar, textosDelCierre, type ClienteDeRuta } from "./agregados";
import {
  COBRO_EN_RUTA_VACIO,
  PEDIDO_VACIO,
  esquemaCobro,
  esquemaPedido,
  type CobroEnRutaFormulario,
  type PedidoFormulario,
} from "./esquemas";

/* Las tres pantallas del teléfono del asesor: nuevo pedido, cobranza y cierre del día. */

const TEXTO_SIN_SENAL = "Se sincroniza al tener señal";

/** Etiqueta ámbar de lo que se guarda sin señal. */
export function AvisoSinSenal() {
  return <StatusChip tono="ambar" etiqueta={TEXTO_SIN_SENAL} />;
}

/** Los renglones del formulario ya con descripción, unidad y precio del catálogo. */
function renglonesDe(
  valores: Pick<PedidoFormulario, "renglones">,
  productos: ReadonlyMap<string, Producto>,
): RenglonDePedido[] {
  return valores.renglones.flatMap((r) => {
    const producto = productos.get(r.productoId);
    return producto && Number.isFinite(r.cantidad)
      ? [
          {
            productoId: producto.id,
            descripcion: producto.descripcion,
            unidad: producto.unidad,
            cantidad: r.cantidad,
            precioUnitario: producto.precioVenta,
          },
        ]
      : [];
  });
}

export function PantallaNuevoPedido({
  ruta,
  vendedorId,
  clientes,
  productos,
  hoy,
  opera,
}: {
  ruta: RutaDeReparto;
  /** El asesor dueño de la ruta: el vendedor del pedido. */
  vendedorId: string;
  clientes: readonly ClienteDeRuta[];
  productos: readonly Producto[];
  hoy: FechaISO;
  opera: boolean;
}) {
  const esquema = useMemo(
    () => esquemaPedido(clientes.map((c) => c.clienteId)),
    [clientes],
  );
  const form = useForm<PedidoFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: PEDIDO_VACIO,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "renglones",
  });
  const { errors } = form.formState;
  const renglones = useWatch({ control: form.control, name: "renglones" });
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const opciones = productos.map((p) => ({
    valor: p.id,
    etiqueta: p.descripcion,
    descripcion: `${p.clave} · ${formatMoneda(p.precioVenta)}`,
  }));
  const total = totalDePedido(renglonesDe({ renglones }, porId)).total;
  const levantar = useMutacion({
    ejecutar: (valores: PedidoFormulario) =>
      levantarPedido(
        ruta.id,
        armarEntradaDePedido({
          clienteId: valores.clienteId,
          vendedorId,
          fecha: hoy,
          renglones: renglonesDe(valores, porId),
          firmadoPor: valores.firmadoPor,
        }),
      ),
    exito: (r) =>
      r.encolada
        ? `Pedido guardado: ${TEXTO_SIN_SENAL.toLowerCase()}.`
        : `Pedido ${r.resultado.folio} creado.`,
  });

  async function enviar(valores: PedidoFormulario) {
    const resultado = await levantar.ejecutar(valores);
    if (resultado.ok) form.reset(PEDIDO_VACIO);
  }

  if (!opera) {
    return (
      <p className="text-xs text-texto-secundario">
        Vista de solo lectura: el pedido lo levanta el asesor de la ruta.
      </p>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-3">
      {ruta.sinSenal ? <AvisoSinSenal /> : null}
      <CampoFormulario
        etiqueta="Cliente"
        htmlFor="asesor-pedido-cliente"
        requerido
        error={errors.clienteId?.message}
      >
        <Controller
          control={form.control}
          name="clienteId"
          render={({ field }) => (
            <SelectorBuscable
              id="asesor-pedido-cliente"
              opciones={clientes.map((c) => ({
                valor: c.clienteId,
                etiqueta: c.cliente,
              }))}
              valor={field.value || undefined}
              onChange={field.onChange}
              marcador="Cliente de tu ruta"
            />
          )}
        />
      </CampoFormulario>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-xs font-medium text-texto">Productos</legend>
        {fields.map((campo, i) => {
          const error = errors.renglones?.[i];
          return (
            <div key={campo.id} className="grid gap-1 rounded-md border border-borde p-2">
              <Controller
                control={form.control}
                name={`renglones.${i}.productoId`}
                render={({ field }) => (
                  <SelectorBuscable
                    id={`asesor-pedido-producto-${i}`}
                    opciones={opciones}
                    valor={field.value || undefined}
                    onChange={field.onChange}
                    marcador="Producto"
                    aria-invalid={error?.productoId ? true : undefined}
                  />
                )}
              />
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  placeholder="Cantidad"
                  aria-label={`Cantidad del producto ${i + 1}`}
                  className="tabular-nums"
                  aria-invalid={error?.cantidad ? true : undefined}
                  {...form.register(`renglones.${i}.cantidad`, { valueAsNumber: true })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar el producto ${i + 1}`}
                  disabled={fields.length === 1}
                  onClick={() => remove(i)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              {error?.productoId?.message || error?.cantidad?.message ? (
                <p className="text-xs text-peligro">
                  {error.productoId?.message ?? error.cantidad?.message}
                </p>
              ) : null}
            </div>
          );
        })}
        {errors.renglones?.message ? (
          <p className="text-xs text-peligro">{errors.renglones.message}</p>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => append({ productoId: "", cantidad: Number.NaN })}
        >
          <Plus aria-hidden />
          Agregar producto
        </Button>
      </fieldset>

      <p className="flex justify-between text-sm">
        <span>Total con IVA</span>
        <strong className="tabular-nums">{formatMoneda(total)}</strong>
      </p>

      <CampoFormulario
        etiqueta="Firma de quien recibe el pedido"
        htmlFor="asesor-pedido-firma"
        requerido
        error={errors.firmadoPor?.message}
      >
        <Input
          id="asesor-pedido-firma"
          autoComplete="off"
          aria-invalid={errors.firmadoPor ? true : undefined}
          {...form.register("firmadoPor")}
        />
      </CampoFormulario>
      <Button type="submit" disabled={levantar.pendiente}>
        Confirmar y firmar
      </Button>
    </form>
  );
}

const ITEMS_FORMA = Object.fromEntries(
  FORMAS_DE_COBRO.map((f) => [f, ETIQUETA_METODO_PAGO[f]]),
);

export function PantallaCobranza({
  ruta,
  clientes,
  cuentas,
  bancos,
  hoy,
  opera,
}: {
  ruta: RutaDeReparto;
  clientes: readonly ClienteDeRuta[];
  cuentas: readonly CuentaPorCobrar[];
  bancos: readonly CuentaBancaria[];
  hoy: FechaISO;
  opera: boolean;
}) {
  const form = useForm<CobroEnRutaFormulario>({
    resolver: zodResolver(esquemaCobro),
    defaultValues: COBRO_EN_RUTA_VACIO,
  });
  const { errors } = form.formState;
  const [clienteId, forma, cuentaId] = useWatch({
    control: form.control,
    name: ["clienteId", "forma", "cuentaId"],
  });
  const [ultimoTicket, setUltimoTicket] = useState<string | null>(null);
  const facturas = clienteId ? facturasPorCobrar(cuentas, clienteId, hoy) : [];
  const elegida = facturas.find((f) => f.cuentaId === cuentaId);
  const bancosActivos = bancos.filter((b) => b.activa);
  const itemsBanco = Object.fromEntries(
    bancosActivos.map((b) => [b.id, `${b.banco} · ${b.terminacion}`]),
  );
  const cobrar = useMutacion({
    ejecutar: (valores: CobroEnRutaFormulario) =>
      cobrarEnRuta(ruta.id, {
        cuentaId: valores.cuentaId,
        forma: valores.forma,
        monto: valores.monto,
        datos: datosDeFormulario(valores),
      }),
    exito: (r) =>
      r.encolada
        ? `Cobro guardado: ${TEXTO_SIN_SENAL.toLowerCase()}.`
        : `Cobro registrado con el ticket ${r.resultado.ticket.folio}.`,
  });

  async function enviar(valores: CobroEnRutaFormulario) {
    const validacion = validarCobro(
      valores.forma,
      valores.monto,
      elegida?.saldo ?? 0,
      datosDeFormulario(valores),
    );
    if (!validacion.valido) {
      form.setError("root", { message: validacion.motivo });
      return;
    }
    const resultado = await cobrar.ejecutar(valores);
    if (resultado.ok) {
      setUltimoTicket(
        resultado.salida.encolada ? null : resultado.salida.resultado.ticket.folio,
      );
      form.reset({ ...COBRO_EN_RUTA_VACIO, clienteId: valores.clienteId });
    }
  }

  return (
    <div className="grid gap-3">
      {ruta.sinSenal ? <AvisoSinSenal /> : null}
      <CampoFormulario etiqueta="Cliente" htmlFor="asesor-cobro-cliente">
        <Controller
          control={form.control}
          name="clienteId"
          render={({ field }) => (
            <SelectorBuscable
              id="asesor-cobro-cliente"
              opciones={clientes.map((c) => ({
                valor: c.clienteId,
                etiqueta: c.cliente,
              }))}
              valor={field.value || undefined}
              onChange={(valor) => {
                field.onChange(valor);
                form.setValue("cuentaId", "");
              }}
              marcador="Cliente de tu ruta"
            />
          )}
        />
      </CampoFormulario>

      {clienteId && facturas.length === 0 ? (
        <p className="text-xs text-texto-secundario">
          El cliente no tiene saldo pendiente.
        </p>
      ) : null}
      {facturas.length > 0 ? (
        <ul className="grid gap-1.5" aria-label="Facturas con saldo">
          {facturas.map((f) => (
            <li key={f.cuentaId}>
              <button
                type="button"
                disabled={!opera}
                aria-pressed={f.cuentaId === cuentaId}
                onClick={() => {
                  form.setValue("cuentaId", f.cuentaId, { shouldValidate: true });
                  form.setValue("monto", f.saldo);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-borde px-2 py-1.5 text-left text-xs disabled:cursor-default aria-pressed:border-marca"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{f.folio}</span>
                  <span className="tabular-nums">{f.saldoTexto}</span>
                </span>
                <StatusChip tono={f.tono} etiqueta={f.etiqueta} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {errors.cuentaId?.message ? (
        <p className="text-xs text-peligro">{errors.cuentaId.message}</p>
      ) : null}

      {opera && elegida ? (
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-3">
          <CampoFormulario
            etiqueta="Forma de pago"
            htmlFor="asesor-cobro-forma"
            requerido
          >
            <Controller
              control={form.control}
              name="forma"
              render={({ field }) => (
                <Select
                  items={ITEMS_FORMA}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="asesor-cobro-forma" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FORMAS_DE_COBRO.map((f) => (
                      <SelectItem key={f} value={f}>
                        {ETIQUETA_METODO_PAGO[f]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Monto"
            htmlFor="asesor-cobro-monto"
            requerido
            error={errors.monto?.message}
          >
            <Controller
              control={form.control}
              name="monto"
              render={({ field }) => (
                <CampoMoneda
                  id="asesor-cobro-monto"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                />
              )}
            />
          </CampoFormulario>
          {forma === "EFECTIVO" ? (
            <CampoFormulario
              etiqueta="Recibido en efectivo"
              htmlFor="asesor-cobro-recibido"
            >
              <Controller
                control={form.control}
                name="montoRecibido"
                render={({ field }) => (
                  <CampoMoneda
                    id="asesor-cobro-recibido"
                    valor={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          {forma === "TRANSFERENCIA" ? (
            <CampoFormulario etiqueta="Clave de rastreo" htmlFor="asesor-cobro-rastreo">
              <Input id="asesor-cobro-rastreo" {...form.register("claveRastreo")} />
            </CampoFormulario>
          ) : null}
          {forma === "TARJETA" ? (
            <>
              <CampoFormulario
                etiqueta="Últimos cuatro dígitos"
                htmlFor="asesor-cobro-tarjeta"
              >
                <Input
                  id="asesor-cobro-tarjeta"
                  inputMode="numeric"
                  maxLength={4}
                  {...form.register("ultimosCuatro")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Autorización"
                htmlFor="asesor-cobro-autorizacion"
              >
                <Input
                  id="asesor-cobro-autorizacion"
                  {...form.register("autorizacion")}
                />
              </CampoFormulario>
            </>
          ) : null}
          {forma === "CHEQUE" ? (
            <>
              <CampoFormulario etiqueta="Banco emisor" htmlFor="asesor-cobro-emisor">
                <Input id="asesor-cobro-emisor" {...form.register("bancoEmisor")} />
              </CampoFormulario>
              <CampoFormulario etiqueta="Número de cheque" htmlFor="asesor-cobro-cheque">
                <Input id="asesor-cobro-cheque" {...form.register("numeroCheque")} />
              </CampoFormulario>
            </>
          ) : null}
          {forma !== "EFECTIVO" ? (
            <CampoFormulario etiqueta="Banco de depósito" htmlFor="asesor-cobro-banco">
              <Controller
                control={form.control}
                name="cuentaBancariaId"
                render={({ field }) => (
                  <Select
                    items={itemsBanco}
                    value={field.value || null}
                    onValueChange={(valor) => field.onChange(valor ?? "")}
                  >
                    <SelectTrigger id="asesor-cobro-banco" className="w-full">
                      <SelectValue placeholder="Elige el banco" />
                    </SelectTrigger>
                    <SelectContent>
                      {bancosActivos.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {itemsBanco[b.id]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          ) : null}
          {errors.root?.message ? (
            <p role="alert" className="text-xs text-peligro">
              {errors.root.message}
            </p>
          ) : null}
          <Button type="submit" disabled={cobrar.pendiente}>
            Cobrar
          </Button>
        </form>
      ) : null}
      {ultimoTicket ? (
        <p role="status" className="text-xs">
          Último ticket: <strong>{ultimoTicket}</strong>
        </p>
      ) : null}
    </div>
  );
}

export function PantallaCierre({
  ruta,
  resumen,
  hoy,
  cerrado,
  opera,
}: {
  ruta: RutaDeReparto;
  resumen: ResumenDelCierre;
  hoy: FechaISO;
  /** El día del asesor ya tiene cierre. */
  cerrado: boolean;
  opera: boolean;
}) {
  const textos = textosDelCierre(resumen);
  const [entregado, setEntregado] = useState<number | undefined>(undefined);
  const enviar = useMutacion({
    ejecutar: (efectivoEntregado: number) =>
      enviarCierre(ruta.id, { fecha: hoy, efectivoEntregado }),
    exito: (r) =>
      r.encolada
        ? `Cierre guardado: ${TEXTO_SIN_SENAL.toLowerCase()}.`
        : "Cierre enviado al ERP.",
  });

  return (
    <div className="grid gap-3">
      {ruta.sinSenal ? <AvisoSinSenal /> : null}
      <dl className="grid gap-1.5 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-texto-secundario">Pedidos</dt>
          <dd className="text-right tabular-nums">{textos.pedidos}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-texto-secundario">Cobros</dt>
          <dd className="text-right tabular-nums">{textos.cobros}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-texto-secundario">Visitas</dt>
          <dd className="text-right tabular-nums">{textos.visitas}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-texto-secundario">Efectivo a entregar</dt>
          <dd className="text-right font-semibold tabular-nums">
            {textos.efectivoSugerido}
          </dd>
        </div>
      </dl>
      {resumen.folios.length > 0 ? (
        <p className="text-xs text-texto-secundario">
          Tickets: {resumen.folios.join(", ")}
        </p>
      ) : null}
      {cerrado ? (
        <StatusChip tono="verde" etiqueta="El día ya está cerrado" />
      ) : opera ? (
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(evento) => {
            evento.preventDefault();
            void enviar.ejecutar(entregado ?? resumen.efectivoSugerido);
          }}
        >
          <CampoFormulario etiqueta="Efectivo entregado" htmlFor="asesor-cierre-efectivo">
            <CampoMoneda
              id="asesor-cierre-efectivo"
              valor={entregado ?? resumen.efectivoSugerido}
              onChange={setEntregado}
            />
          </CampoFormulario>
          <Button type="submit" disabled={enviar.pendiente}>
            Enviar cierre al ERP
          </Button>
        </form>
      ) : (
        <p className="text-xs text-texto-secundario">
          El cierre lo envía el asesor de la ruta.
        </p>
      )}
    </div>
  );
}
