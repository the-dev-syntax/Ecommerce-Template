import { auth } from '@/auth'
import { requireAdmin } from '@/lib/access'
import { maintenanceHealth } from '@/lib/maintenance/runs'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }

export async function GET() {
  const session = await auth()
  try {
    requireAdmin(session)
  } catch {
    return new Response(null, { status: 403, headers })
  }
  try {
    return Response.json(await maintenanceHealth(), { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
