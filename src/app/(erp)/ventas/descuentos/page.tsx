import { PantallaDescuentos } from "@/modulos/ventas/descuentos/descuentos";

export default async function PaginaDescuentos({
  searchParams,
}: PageProps<"/ventas/descuentos">) {
  const { id } = await searchParams;
  const solicitudInicial = typeof id === "string" ? id : undefined;
  return (
    <PantallaDescuentos
      key={solicitudInicial ?? "lista"}
      solicitudInicial={solicitudInicial}
    />
  );
}
