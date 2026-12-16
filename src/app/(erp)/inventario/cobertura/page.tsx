import { PantallaInventarioVisual } from "@/modulos/inventario/visual/inventario-visual";

export default async function PaginaInventarioVisual({
  searchParams,
}: PageProps<"/inventario/cobertura">) {
  const { reposicion } = await searchParams;
  return (
    <PantallaInventarioVisual
      reposicionInicial={typeof reposicion === "string" ? reposicion : undefined}
    />
  );
}
