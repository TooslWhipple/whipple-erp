"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { MessageCircle, Plus, Search } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMomento, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { useAlcanceVentas } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_DE_AVISO,
  ETIQUETA_EVENTO_DE_AVISO,
  type AvisoWhatsapp,
} from "../dominio/avisos";
import { repoAvisos } from "../datos/repositorios-comercial";
import {
  TONO_ESTADO_DE_AVISO,
  avisosDePestana,
  avisosVisibles,
  buscarAvisos,
  conteoPorEstado,
  fechaDeAviso,
  type PestanaAvisos,
} from "./agregados";
import { DialogoAviso } from "./dialogo-aviso";
import { EnlaceDocumento, PanelAviso } from "./panel-aviso";
import { PlantillasDeAviso } from "./plantillas";

const PESTANAS: readonly PestanaAvisos[] = ["BORRADORES", "HISTORIAL", "PLANTILLAS"];

/**
 * Avisos por WhatsApp (captura p20-1; decisiones 10 a 12 del sub-plan 08 del
 * catálogo 88). Cada aviso es un borrador que sale de una plantilla con los
 * datos del documento y que el usuario revisa y envía: nada sale solo. Con
 * `?cliente=` abre el borrador de seguimiento de ese cliente, solo si existe,
 * está activo y el usuario puede redactar (decisión 14). Funciona sola,
 * sin Ventas y CRM: entonces los documentos se muestran sin enlace.
 */
export function PantallaAvisos({ clienteInicial }: { clienteInicial?: string }) {
  const avisos = useLista(repoAvisos);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeRedactar = usePermiso("ventas.avisos.editar");
  const [pestana, setPestana] = useState<PestanaAvisos>("BORRADORES");
  const [busqueda, setBusqueda] = useState("");
  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [inicialCerrado, setInicialCerrado] = useState(false);

  /* El permiso y la lista de clientes pueden resolverse después del primer
   * render: el diálogo de partida se deriva en cada render, no del estado inicial. */
  const clienteDePartida =
    clienteInicial !== undefined &&
    puedeRedactar &&
    clientes.datos.some((c) => c.id === clienteInicial && c.activo)
      ? clienteInicial
      : undefined;
  const abiertoConCliente = clienteDePartida !== undefined && !inicialCerrado;
  const dialogoAbierto = nuevo || abiertoConCliente;

  const visibles = useMemo(
    () => avisosVisibles(avisos.datos, usuarioId, verEquipo),
    [avisos.datos, usuarioId, verEquipo],
  );
  const conteo = conteoPorEstado(visibles);
  const abierto = visibles.find((aviso) => aviso.id === abiertoId);
  const filas =
    pestana === "PLANTILLAS"
      ? []
      : buscarAvisos(avisosDePestana(visibles, pestana), busqueda);

  const columnas: ColumnDef<AvisoWhatsapp>[] = [
    {
      id: "evento",
      header: "Evento",
      accessorFn: (aviso) => ETIQUETA_EVENTO_DE_AVISO[aviso.evento],
    },
    {
      id: "destinatario",
      header: "Destinatario",
      accessorFn: (aviso) => aviso.destinatario,
      cell: ({ row }) => (
        <span className="block max-w-64 truncate font-medium">
          {row.original.destinatario}
        </span>
      ),
    },
    {
      id: "documento",
      header: "Documento",
      accessorFn: (aviso) => aviso.origen.folio ?? "Seguimiento",
      cell: ({ row }) => <EnlaceDocumento aviso={row.original} />,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (aviso) => ETIQUETA_ESTADO_DE_AVISO[aviso.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_DE_AVISO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_DE_AVISO[row.original.estado]}
        />
      ),
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (aviso) => fechaDeAviso(aviso),
      cell: ({ row }) => (
        <span className="tabular-nums">{formatMomento(fechaDeAviso(row.original))}</span>
      ),
    },
  ];

  const botonNuevo = (
    <Button onClick={() => setNuevo(true)}>
      <Plus aria-hidden />
      Nuevo borrador
    </Button>
  );

  const tabla = (
    <div className="flex flex-col gap-3">
      <div className="w-full max-w-xs">
        <InputGroup>
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Buscar por folio o destinatario"
            placeholder="Buscar por folio o destinatario"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
          />
        </InputGroup>
      </div>
      <DataTable
        columnas={columnas}
        datos={filas}
        cargando={avisos.cargando}
        idDeFila={(aviso) => aviso.id}
        filaActivaId={abierto?.id}
        onFilaClick={(aviso) => setAbiertoId(aviso.id)}
        exportar={{ nombreArchivo: "avisos-por-whatsapp" }}
        filtrosActivos={busqueda.trim() !== ""}
        onLimpiarFiltros={() => setBusqueda("")}
        ocultarEnMovil={["documento", "fecha"]}
        vacio={
          <EmptyState
            icono={MessageCircle}
            titulo={
              pestana === "BORRADORES"
                ? "No hay avisos por enviar"
                : "Aún no se envía ni se descarta ningún aviso"
            }
            descripcion="Los pedidos nuevos, facturados o cancelados proponen su aviso; también puedes crear uno desde una cotización o de seguimiento."
          />
        }
      />
    </div>
  );

  return (
    <>
      <PageHeader
        titulo="Avisos por WhatsApp"
        conteo={visibles.length}
        descripcion="Cada aviso es un borrador que sale de una plantilla con los datos del documento: lo revisas, lo ajustas y lo envías tú; nada sale solo. Las plantillas y sus eventos son diseño propio, por validar con Allan."
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">Conexión de demostración</Badge>
            <SoloConPermiso permiso="ventas.avisos.editar">{botonNuevo}</SoloConPermiso>
          </div>
        }
      />

      {avisos.error ? (
        <EstadoError
          error={avisos.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por enviar"
              valor={formatNumero(conteo.BORRADOR)}
              tono={conteo.BORRADOR > 0 ? "alerta" : "neutro"}
              cargando={avisos.cargando}
              onClick={() => setPestana("BORRADORES")}
              activo={pestana === "BORRADORES"}
            />
            <KpiCard
              etiqueta="Enviados"
              valor={formatNumero(conteo.ENVIADO)}
              cargando={avisos.cargando}
              onClick={() => setPestana("HISTORIAL")}
            />
            <KpiCard
              etiqueta="Descartados"
              valor={formatNumero(conteo.DESCARTADO)}
              cargando={avisos.cargando}
              onClick={() => setPestana("HISTORIAL")}
            />
          </KpiRow>

          <Tabs
            value={pestana}
            onValueChange={(valor) =>
              setPestana(PESTANAS.find((p) => p === valor) ?? "BORRADORES")
            }
          >
            <TabsList>
              <TabsTrigger value="BORRADORES">Borradores</TabsTrigger>
              <TabsTrigger value="HISTORIAL">Historial</TabsTrigger>
              <TabsTrigger value="PLANTILLAS">Plantillas</TabsTrigger>
            </TabsList>
            <TabsContent value="BORRADORES">{tabla}</TabsContent>
            <TabsContent value="HISTORIAL">{tabla}</TabsContent>
            <TabsContent value="PLANTILLAS">
              <PlantillasDeAviso />
            </TabsContent>
          </Tabs>
        </>
      )}

      <PanelAviso
        key={abierto?.id ?? "ninguno"}
        aviso={abierto}
        onCerrar={() => setAbiertoId(null)}
      />
      <DialogoAviso
        key={dialogoAbierto ? "abierto" : "cerrado"}
        abierto={dialogoAbierto}
        onAbiertoChange={(abrir) => {
          setNuevo(abrir);
          if (!abrir) setInicialCerrado(true);
        }}
        clienteInicial={abiertoConCliente ? clienteDePartida : undefined}
        onCreado={(aviso) => {
          setPestana("BORRADORES");
          setAbiertoId(aviso.id);
        }}
      />
    </>
  );
}
