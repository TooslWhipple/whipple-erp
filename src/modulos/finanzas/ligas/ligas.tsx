"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Link2, Plus, Send } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMomento } from "@/nucleo/formato";

import { nombreDeBanco } from "../comun/dialogo-pago";
import { formatoClabe } from "../dominio/clabe";
import { ETIQUETA_ESTADO_LIGA, TONO_ESTADO_LIGA, urlDeLiga } from "../dominio/liga";
import { repoCuentasBancarias, repoCuentasPorCobrar } from "../datos/repositorios";
import { repoClabes, repoDepositos, repoLigasDePago } from "../datos/repositorios-pagos";
import { cancelarLigaDePago, enviarLigaDePago } from "../datos/servicios-pagos";
import {
  clabesPorCliente,
  filasDeLigas,
  type ClabesDeCliente,
  type FilaLiga,
} from "./agregados";
import { DialogoLiga } from "./dialogo-liga";
import { VistaCliente } from "./vista-cliente";

type Seccion = "ligas" | "clabes";

/**
 * Ligas de pago y CLABE (captura p23-1): las ligas por el saldo de una cuenta,
 * su envío por WhatsApp o correo y el teléfono del cliente que la paga; y la
 * CLABE única de cada cliente por banco. Todo simulado (decisión 7).
 */
export function PantallaLigasDePago() {
  const ligas = useLista(repoLigasDePago);
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const clabes = useLista(repoClabes);
  const bancos = useLista(repoCuentasBancarias);
  const depositos = useLista(repoDepositos);
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [seccion, setSeccion] = useState<Seccion>("ligas");
  const [elegidaId, setElegidaId] = useState<string | undefined>(undefined);
  const [creando, setCreando] = useState(false);
  const [cancelando, setCancelando] = useState<FilaLiga | null>(null);

  const consultas = [ligas, cuentas, clientes, clabes, bancos, depositos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const folioDeCuenta = useMemo(
    () => new Map(cuentas.datos.map((cuenta) => [cuenta.id, cuenta.folio])),
    [cuentas.datos],
  );
  const filas = useMemo(
    () => filasDeLigas(ligas.datos, cuentas.datos, nombreCliente, fechaHoy),
    [ligas.datos, cuentas.datos, nombreCliente, fechaHoy],
  );
  const grupos = useMemo(
    () =>
      clabesPorCliente(
        clabes.datos,
        nombreCliente,
        new Map(bancos.datos.map((banco) => [banco.id, nombreDeBanco(banco)])),
      ),
    [clabes.datos, nombreCliente, bancos.datos],
  );
  const elegida = filas.find((fila) => fila.liga.id === elegidaId) ?? filas[0];
  const depositoDeElegida = elegida
    ? depositos.datos
        .filter(
          (deposito) =>
            deposito.id === elegida.liga.depositoId ||
            deposito.ligaId === elegida.liga.id,
        )
        .sort((a, b) => b.recibidoEn.localeCompare(a.recibidoEn))[0]
    : undefined;

  const enviar = useMutacion({
    ejecutar: (ligaId: string) => enviarLigaDePago(ligaId),
    exito: (mensaje) =>
      mensaje.estado === "ENVIADO"
        ? `Liga enviada por ${mensaje.canal === "WHATSAPP" ? "WhatsApp" : "correo"} a ${mensaje.destinatario.nombre}.`
        : `No salió: ${mensaje.motivoFalla ?? "revisa el contacto del cliente"}.`,
  });
  const cancelar = useMutacion({
    ejecutar: (ligaId: string) => cancelarLigaDePago(ligaId),
    exito: "Liga de pago cancelada.",
  });

  const columnas: ColumnDef<FilaLiga>[] = [
    {
      id: "folio",
      header: "Cuenta",
      accessorFn: (fila) => fila.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (fila) => fila.cliente,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium">
          {row.original.cliente}
        </span>
      ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (fila) => fila.liga.monto,
      cell: ({ row }) => <MoneyAmount valor={row.original.liga.monto} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "vencimiento",
      header: "Vencimiento",
      accessorFn: (fila) => fila.vencimiento,
      cell: ({ row }) => (
        <span className="text-texto-secundario">{row.original.vencimiento}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_LIGA[fila.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_LIGA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_LIGA[row.original.estado]}
        />
      ),
    },
    {
      id: "enviada",
      header: "Enviada",
      accessorFn: (fila) =>
        fila.liga.enviadaEn ? formatMomento(fila.liga.enviadaEn) : "No",
      cell: ({ row }) => (
        <span className="text-texto-secundario">
          {row.original.liga.enviadaEn
            ? formatMomento(row.original.liga.enviadaEn)
            : "No"}
        </span>
      ),
    },
    {
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      cell: ({ row }) =>
        row.original.estado === "ACTIVA" ? (
          <div className="flex justify-end gap-1.5">
            <SoloConPermiso permiso="finanzas.ligas.crear">
              <Button
                variant="ghost"
                size="sm"
                onClick={(evento) => {
                  evento.stopPropagation();
                  setCancelando(row.original);
                }}
              >
                Cancelar
              </Button>
            </SoloConPermiso>
            <SoloConPermiso permiso="finanzas.ligas.enviar">
              <Button
                variant="outline"
                size="sm"
                disabled={enviar.pendiente}
                onClick={(evento) => {
                  evento.stopPropagation();
                  void enviar.ejecutar(row.original.liga.id);
                }}
              >
                <Send aria-hidden />
                Enviar
              </Button>
            </SoloConPermiso>
          </div>
        ) : null,
    },
  ];

  const columnasClabe: ColumnDef<ClabesDeCliente>[] = [
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (grupo) => grupo.cliente,
      cell: ({ row }) => <span className="font-medium">{row.original.cliente}</span>,
    },
    {
      id: "clabes",
      header: "CLABE por banco",
      accessorFn: (grupo) =>
        grupo.porBanco.map((fila) => `${fila.banco} ${fila.clabe}`).join(" "),
      cell: ({ row }) => (
        <ul className="flex flex-col gap-1">
          {row.original.porBanco.map((fila) => (
            <li
              key={fila.cuentaBancariaId}
              className="flex flex-wrap items-baseline gap-x-3"
            >
              <span className="font-mono">{formatoClabe(fila.clabe)}</span>
              <span className="text-xs text-texto-secundario">{fila.banco}</span>
            </li>
          ))}
        </ul>
      ),
      meta: {
        etiquetaCsv: "CLABE",
        valorCsv: (grupo) => grupo.porBanco.map((fila) => fila.clabe).join(" "),
      },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Ligas de pago y CLABE"
        conteo={ligas.datos.length}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            Cobra con una liga por el saldo de la cuenta; cada cliente paga por SPEI a su
            CLABE única y el pago se aplica solo.
            <Badge variant="outline">Conexión de demostración</Badge>
          </span>
        }
        acciones={
          <SoloConPermiso permiso="finanzas.ligas.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nueva liga
            </Button>
          </SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <SegmentedControl<Seccion>
            etiqueta="Sección"
            valor={seccion}
            onChange={setSeccion}
            opciones={[
              { valor: "ligas", etiqueta: "Ligas" },
              { valor: "clabes", etiqueta: "CLABE por cliente" },
            ]}
          />
          {seccion === "ligas" ? (
            <>
              <DataTable
                columnas={columnas}
                datos={filas}
                cargando={cargando}
                idDeFila={(fila) => fila.liga.id}
                onFilaClick={(fila) => setElegidaId(fila.liga.id)}
                filaActivaId={elegida?.liga.id}
                busqueda={{ marcador: "Buscar por cuenta o cliente" }}
                exportar={{ nombreArchivo: "ligas-de-pago" }}
                ocultarEnMovil={["enviada", "vencimiento"]}
                vacio={
                  <EmptyState
                    icono={Link2}
                    titulo="Aún no hay ligas de pago"
                    descripcion="Crea una sobre una cuenta por cobrar en pesos con saldo."
                  />
                }
              />
              {elegida ? (
                <SectionCard
                  titulo={`Liga de ${elegida.folio} · ${elegida.cliente}`}
                  extra={
                    <span className="font-mono text-xs text-texto-secundario">
                      {urlDeLiga(elegida.liga)}
                    </span>
                  }
                >
                  <VistaCliente
                    key={elegida.liga.id}
                    fila={elegida}
                    deposito={depositoDeElegida}
                    folioDeCuenta={folioDeCuenta}
                  />
                </SectionCard>
              ) : null}
            </>
          ) : (
            <DataTable
              columnas={columnasClabe}
              datos={grupos}
              cargando={cargando}
              idDeFila={(grupo) => grupo.clienteId}
              busqueda={{ marcador: "Buscar por cliente o CLABE" }}
              exportar={{ nombreArchivo: "clabe-de-clientes" }}
              vacio={
                <EmptyState
                  icono={Link2}
                  titulo="Ningún cliente tiene CLABE todavía"
                  descripcion="Se asigna sola la primera vez que un cliente paga por SPEI."
                />
              }
            />
          )}
        </div>
      )}

      <DialogoLiga
        abierto={creando}
        onAbiertoChange={setCreando}
        cuentas={cuentas.datos}
        nombreCliente={nombreCliente}
        onCreada={(liga) => setElegidaId(liga.id)}
      />

      <DialogoConfirmar
        abierto={cancelando !== null}
        onAbiertoChange={(abrir) => !abrir && setCancelando(null)}
        destructivo
        titulo={`¿Cancelar la liga de ${cancelando?.folio ?? ""}?`}
        descripcion="El cliente ya no podrá pagar con ella. Puedes crear otra cuando la necesites."
        textoConfirmar="Cancelar liga"
        onConfirmar={async () => {
          if (cancelando) {
            const resultado = await cancelar.ejecutar(cancelando.liga.id);
            if (resultado.ok) {
              setCancelando(null);
            }
          }
        }}
      />
    </>
  );
}
