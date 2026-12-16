"use client";

import { useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";

import {
  BarraProgreso,
  DialogoConfirmar,
  PanelDetalle,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Producto } from "@/modulos/catalogos";
import { repoReposiciones } from "@/modulos/inventario";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import {
  formatCantidad,
  formatFecha,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { Dato, SinDato } from "../comun/piezas";
import { solicitarOrdenSugerida } from "../datos/planeacion-datos";
import {
  ETIQUETA_NIVEL_RIESGO,
  TONO_NIVEL_RIESGO,
  partidasDeOrdenSugerida,
  solicitudesAbiertas,
  type TarjetaDeProveedor,
} from "../dominio/mrp";

/**
 * Panel de un proveedor en la planeación (decisiones 14 y 15): sus productos
 * con cobertura, nivel, cantidad sugerida y fecha límite; «Solicitar
 * autorización» manda los críticos y en riesgo a la reposición del 10, que se
 * autoriza en la bandeja y se ordena en Inventario visual.
 */
export function PanelProveedor({
  tarjeta,
  nombre,
  productos,
  onCerrar,
}: {
  tarjeta: TarjetaDeProveedor;
  nombre: string;
  productos: ReadonlyMap<string, Producto>;
  onCerrar: () => void;
}) {
  const { sucursalActivaId } = useSesion();
  const puedeSolicitar =
    usePermiso("compras.planeacion.solicitar") && sucursalActivaId !== null;
  const conInventarioVisual = useSolucionActiva("inventario-visual");
  const reposiciones = useLista(repoReposiciones);
  const autorizaciones = useLista(repoAutorizaciones);
  const [confirmando, setConfirmando] = useState(false);

  const partidas = partidasDeOrdenSugerida(
    tarjeta,
    new Map([...productos.values()].map((p) => [p.id, p.costo])),
  );
  const abiertas = solicitudesAbiertas(reposiciones.datos, autorizaciones.datos);
  const pendientes = abiertas.filter((a) => a.estado === "PENDIENTE");
  const autorizadas = abiertas.filter((a) => a.estado === "AUTORIZADA");

  const solicitar = useMutacion({
    ejecutar: () => solicitarOrdenSugerida(tarjeta.proveedorId),
    exito: (s) => `Solicitud ${s.folio} enviada a autorizar.`,
  });

  const secciones = [
    {
      titulo: "Resumen",
      contenido: (
        <dl>
          <Dato etiqueta="Tiempo de entrega">
            {formatCantidad(tarjeta.plazo, "día", "días")}
          </Dato>
          <Dato etiqueta="Cobertura promedio">
            {formatCantidad(Math.round(tarjeta.coberturaPromedio), "día", "días")}
          </Dato>
          <Dato etiqueta="Contra objetivo">
            <BarraProgreso
              valor={tarjeta.barra}
              tono={TONO_NIVEL_RIESGO[tarjeta.nivel]}
              etiqueta={`Cobertura ${formatPorcentaje(tarjeta.barra, 0)} del objetivo más la entrega`}
            />
          </Dato>
          <Dato etiqueta="Próxima llegada">
            {tarjeta.proximaLlegada ? formatFecha(tarjeta.proximaLlegada) : <SinDato />}
          </Dato>
          <Dato etiqueta="Piezas por llegar">
            {formatNumero(tarjeta.piezasPorLlegar)}
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Productos",
      contenido: (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-texto-secundario">
              <tr className="border-b border-borde">
                <th className="py-2 pr-2 text-left font-medium">Producto</th>
                <th className="py-2 text-right font-medium">Existencia</th>
                <th className="py-2 text-right font-medium">Tránsito</th>
                <th className="py-2 text-right font-medium">Consumo/día</th>
                <th className="py-2 text-right font-medium">Cobertura</th>
                <th className="py-2 pl-2 text-left font-medium">Nivel</th>
                <th className="py-2 text-right font-medium">Sugerida</th>
                <th className="py-2 text-right font-medium">Comprar antes de</th>
              </tr>
            </thead>
            <tbody>
              {tarjeta.productos.map((p) => (
                <tr
                  key={p.productoId}
                  className="border-b border-borde last:border-0"
                  title={p.razon}
                >
                  <td className="py-2 pr-2">
                    {productos.get(p.productoId)?.descripcion ?? p.productoId}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(p.existencia)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(p.enTransito)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(Math.round(p.consumoDiario * 10) / 10)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(Math.floor(p.dias))} d
                  </td>
                  <td className="py-2 pl-2">
                    <StatusChip
                      tono={TONO_NIVEL_RIESGO[p.nivel]}
                      etiqueta={ETIQUETA_NIVEL_RIESGO[p.nivel]}
                    />
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumero(p.sugerida)}
                  </td>
                  <td className="py-2 text-right">{formatFecha(p.fechaLimite)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    },
    {
      titulo: "Solicitudes de la sucursal",
      contenido: (
        <div className="space-y-3 text-sm">
          {abiertas.length === 0 ? (
            <p className="text-texto-secundario">
              Sin solicitudes de reposición abiertas.
            </p>
          ) : null}
          {pendientes.length > 0 ? (
            <p>
              <span className="text-texto-secundario">Esperan autorización: </span>
              {pendientes.map((a) => a.solicitud.folio).join(", ")}
            </p>
          ) : null}
          {autorizadas.length > 0 ? (
            <p>
              <span className="text-texto-secundario">Listas para ordenar: </span>
              {autorizadas.map((a) => a.solicitud.folio).join(", ")}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/bandeja/autorizaciones"
              className={buttonVariants({ variant: "link", size: "sm" })}
            >
              Ir a Autorizaciones
            </Link>
            {conInventarioVisual ? (
              <Link
                href="/inventario/cobertura"
                className={buttonVariants({ variant: "link", size: "sm" })}
              >
                Ir a Inventario visual
              </Link>
            ) : null}
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={nombre}
        subtitulo={`${formatCantidad(tarjeta.productos.length, "producto", "productos")} · ${formatCantidad(tarjeta.criticos, "crítico", "críticos")}`}
        estado={
          <StatusChip
            tono={TONO_NIVEL_RIESGO[tarjeta.nivel]}
            etiqueta={ETIQUETA_NIVEL_RIESGO[tarjeta.nivel]}
          />
        }
        secciones={secciones}
        acciones={
          puedeSolicitar && conInventarioVisual && partidas.length > 0 ? (
            <Button onClick={() => setConfirmando(true)}>
              <Send /> Solicitar autorización
            </Button>
          ) : undefined
        }
      />
      <DialogoConfirmar
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo={`Orden sugerida a ${nombre}`}
        descripcion={`Se pide autorización para ${formatCantidad(partidas.length, "producto crítico o en riesgo", "productos críticos o en riesgo")} (${partidas
          .map(
            (p) =>
              `${formatNumero(p.cantidad)} de ${productos.get(p.productoId)?.descripcion ?? p.productoId}`,
          )
          .join(
            "; ",
          )}) al almacén general de la sucursal. La orden de compra se crea en Inventario visual cuando esté autorizada.`}
        textoConfirmar="Solicitar autorización"
        onConfirmar={async () => {
          const resultado = await solicitar.ejecutar(undefined);
          if (resultado.ok) setConfirmando(false);
        }}
      />
    </>
  );
}
