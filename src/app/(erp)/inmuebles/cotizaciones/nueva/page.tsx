import { PantallaNuevaCotizacion } from "@/modulos/inmuebles/comercializacion/cotizaciones/editor-cotizacion";

export default async function PaginaNuevaCotizacionDeRenta({
  searchParams,
}: PageProps<"/inmuebles/cotizaciones/nueva">) {
  const { local } = await searchParams;
  return (
    <PantallaNuevaCotizacion localId={typeof local === "string" ? local : undefined} />
  );
}
