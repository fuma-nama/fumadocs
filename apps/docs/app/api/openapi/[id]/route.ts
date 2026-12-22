import { openapi } from '@/lib/openapi';

export const dynamicParams = false;

export async function GET(_req: Request, { params }: RouteContext<'/api/openapi/[id]'>) {
  const { id } = await params;
  return Response.json((await openapi[id].getSchema(id)).bundled);
}

export function generateStaticParams() {
  return Object.keys(openapi).map((id) => ({ id }));
}
