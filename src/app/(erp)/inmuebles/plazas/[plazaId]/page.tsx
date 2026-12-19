import { DetallePlaza } from "@/modulos/inmuebles/plazas/detalle-plaza";

export default async function PaginaDetallePlaza({
  params,
  searchParams,
}: PageProps<"/inmuebles/plazas/[plazaId]">) {
  const { plazaId } = await params;
  const { local } = await searchParams;
  return (
    <DetallePlaza
      plazaId={plazaId}
      localId={typeof local === "string" ? local : undefined}
    />
  );
}
