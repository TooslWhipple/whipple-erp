import { PantallaSeguimiento } from "@/modulos/logistica/campo/seguimiento/seguimiento";

export default async function PaginaSeguimiento({
  searchParams,
}: PageProps<"/logistica/seguimiento">) {
  const { ruta, parada } = await searchParams;
  const rutaInicial = typeof ruta === "string" ? ruta : undefined;
  const paradaInicial = typeof parada === "string" ? parada : undefined;
  return (
    <PantallaSeguimiento
      key={rutaInicial && paradaInicial ? `${rutaInicial}:${paradaInicial}` : "lista"}
      rutaInicial={rutaInicial}
      paradaInicial={paradaInicial}
    />
  );
}
