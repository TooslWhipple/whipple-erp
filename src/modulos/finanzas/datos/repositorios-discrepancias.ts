import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";

import {
  ETIQUETA_TIPO_DOCUMENTO,
  type DocumentoDeProveedor,
} from "../dominio/discrepancias";
import { semillaDocumentosDeProveedor } from "./semillas-discrepancias";

/* Facturas y notas de crédito de proveedor por orden de compra (sub-plan 07, decisión 13). */
export const repoDocumentosDeProveedor: Repositorio<DocumentoDeProveedor> =
  crearRepositorio<DocumentoDeProveedor>({
    coleccion: "finanzas.documentosDeProveedor",
    etiqueta: "Documentos de proveedor",
    prefijoId: "dpr",
    porSucursal: true,
    semilla: semillaDocumentosDeProveedor,
    describir: (documento) =>
      `${ETIQUETA_TIPO_DOCUMENTO[documento.tipo]} ${documento.folio} por ${formatMoneda(documento.total)}`,
  });
