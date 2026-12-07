import { ResponderLicitacion } from "@/modulos/obra/portal/responder-licitacion";

export default async function PaginaResponderLicitacion({
  params,
}: PageProps<"/mis-licitaciones/[licitacionId]">) {
  const { licitacionId } = await params;
  return <ResponderLicitacion licitacionId={licitacionId} />;
}
