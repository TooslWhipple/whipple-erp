export type Celda = string | number;

function escapar(valor: Celda): string {
  const texto = String(valor);
  return /[",\n\r]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

/** Arma un CSV con encabezados; escapa comas, comillas y saltos de línea. */
export function aCsv(
  encabezados: readonly string[],
  filas: readonly (readonly Celda[])[],
): string {
  return [encabezados, ...filas].map((fila) => fila.map(escapar).join(",")).join("\r\n");
}

/** Descarga un archivo de texto en el navegador, con BOM UTF-8 para que Excel lea los acentos. */
export function descargarArchivo(nombre: string, contenido: string): void {
  const blob = new Blob(["﻿", contenido], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
