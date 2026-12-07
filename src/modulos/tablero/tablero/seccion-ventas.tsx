"use client";

import Link from "next/link";

import {
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import { repoClientes } from "@/modulos/catalogos";
import {
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoVentasHistoricas,
} from "@/modulos/ventas";
import { useLista } from "@/nucleo/datos/hooks";
import {
  formatMesAnio,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Rol } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import {
  MESES_VENTAS,
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  resumenVentas,
} from "./agregados";
import {
  BloqueSeccion,
  EsqueletoGrafica,
  EsqueletoLista,
  estadoDeConsultas,
} from "./bloque-seccion";

const ALTO_GRAFICA = 240;
/** Días abierto a partir de los cuales un pedido pide atención. */
const DIAS_ATENCION = 30;

/** Venta del equipo contra su meta, venta de doce meses, clientes y pedidos por facturar. */
export function SeccionVentas({
  rol,
  hoy,
  sucursalActivaId,
}: {
  rol: Rol | undefined;
  hoy: FechaISO;
  sucursalActivaId: string | null;
}) {
  const facturas = useLista(repoFacturasVenta);
  const historicas = useLista(repoVentasHistoricas);
  const metas = useLista(repoMetas);
  const usuarios = useLista(repoUsuarios);
  const pedidos = useLista(repoPedidos);
  const clientes = useLista(repoClientes);
  const { cargando, error } = estadoDeConsultas([
    facturas,
    historicas,
    metas,
    usuarios,
    pedidos,
    clientes,
  ]);

  const resumen = resumenVentas({
    facturas: facturas.datos,
    historicas: historicas.datos,
    metas: metas.datos,
    usuarios: usuarios.datos,
    pedidos: pedidos.datos,
    hoy,
    sucursalId: sucursalActivaId,
  });
  const nombreCliente = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
  const serie = resumen.serie.map((mes) => ({
    ...mes,
    etiqueta: formatMesAnio(mes.mes),
  }));
  const anio = hoy.slice(0, 4);
  const enlaceVendedores = enlaceSiPuede(
    rol,
    PERMISOS_TABLERO.vendedores,
    RUTAS_TABLERO.vendedores,
  );
  const enlacePedidos = enlaceSiPuede(
    rol,
    PERMISOS_TABLERO.pedidos,
    RUTAS_TABLERO.pedidos,
  );
  const { ritmo } = resumen;

  return (
    <BloqueSeccion
      titulo="Ventas"
      descripcion="Venta facturada con IVA del equipo de la sucursal, contra la meta mensual de sus vendedores."
      error={error}
    >
      <KpiRow>
        <KpiCard
          etiqueta="Venta del mes"
          valor={formatMoneda(resumen.ventaDelMes)}
          delta={
            ritmo === null
              ? undefined
              : {
                  texto: `${formatPorcentaje(Math.abs(ritmo))} ${ritmo < 0 ? "abajo" : "arriba"} de la meta`,
                  direccion: ritmo < 0 ? "baja" : "sube",
                  tono: ritmo < 0 ? "peligro" : "positivo",
                }
          }
          subtexto={ritmo === null ? "Sin meta" : undefined}
          cargando={cargando}
          href={enlaceVendedores}
        />
        <KpiCard
          etiqueta="Meta del mes"
          valor={resumen.meta > 0 ? formatMoneda(resumen.meta) : "Sin meta"}
          subtexto="Suma de las metas de los vendedores activos"
          cargando={cargando}
          href={enlaceVendedores}
        />
        <KpiCard
          etiqueta={`Venta de ${anio}`}
          valor={formatMoneda(resumen.ventaDelAnio)}
          subtexto="Del 1 de enero a hoy"
          cargando={cargando}
          href={enlaceVendedores}
        />
        <KpiCard
          etiqueta="Pedidos sin facturar"
          valor={formatNumero(resumen.pedidosAbiertos)}
          subtexto={`${formatMoneda(resumen.importeSinFacturar)} por facturar`}
          tono={resumen.pedidosAbiertos > 0 ? "alerta" : "neutro"}
          cargando={cargando}
          href={enlacePedidos}
        />
      </KpiRow>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SectionCard titulo={`Venta de los últimos ${MESES_VENTAS} meses`}>
          {cargando ? (
            <EsqueletoGrafica alto={ALTO_GRAFICA} />
          ) : (
            <GraficaBarras
              datos={serie}
              claveX="etiqueta"
              series={[{ clave: "total", etiqueta: "Venta", tono: "serie1" }]}
              formatoValor={formatMonedaCompacta}
              etiqueta={`Venta facturada de cada uno de los últimos ${MESES_VENTAS} meses`}
              alto={ALTO_GRAFICA}
            />
          )}
        </SectionCard>
        <SectionCard titulo={`Clientes principales de ${anio}`}>
          {cargando ? (
            <EsqueletoLista />
          ) : resumen.principales.length === 0 ? (
            <p className="text-sm text-texto-secundario">Sin ventas en el año.</p>
          ) : (
            <ol className="divide-y divide-borde text-sm">
              {resumen.principales.map((cliente, i) => (
                <li key={cliente.clienteId} className="flex items-baseline gap-3 py-2">
                  <span className="w-4 text-texto-terciario tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {nombreCliente.get(cliente.clienteId) ?? cliente.clienteId}
                  </span>
                  <MoneyAmount valor={cliente.total} className="font-medium" />
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </div>

      <SectionCard
        titulo="Pedidos sin facturar más antiguos"
        extra={
          enlacePedidos ? (
            <Link
              href={enlacePedidos}
              className="text-sm font-medium text-marca hover:underline"
            >
              Ver pedidos
            </Link>
          ) : null
        }
      >
        {cargando ? (
          <EsqueletoLista renglones={3} />
        ) : resumen.pedidosAntiguos.length === 0 ? (
          <p className="text-sm text-texto-secundario">No hay pedidos abiertos.</p>
        ) : (
          <ol className="divide-y divide-borde text-sm">
            {resumen.pedidosAntiguos.map((pedido) => (
              <li key={pedido.pedidoId} className="flex items-baseline gap-3 py-2">
                <span className="font-mono text-xs">{pedido.folio}</span>
                <span className="min-w-0 flex-1 truncate">
                  {nombreCliente.get(pedido.clienteId) ?? pedido.clienteId}
                </span>
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    pedido.diasAbierto > DIAS_ATENCION
                      ? "text-atencion"
                      : "text-texto-secundario",
                  )}
                >
                  {formatNumero(pedido.diasAbierto)}{" "}
                  {pedido.diasAbierto === 1 ? "día" : "días"}
                </span>
                <MoneyAmount valor={pedido.total} />
              </li>
            ))}
          </ol>
        )}
      </SectionCard>
    </BloqueSeccion>
  );
}
