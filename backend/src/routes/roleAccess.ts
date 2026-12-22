import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { authenticate, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import {
  CONFIGURABLE_ROLES,
  getAccessMatrix,
  isConfigurable,
  listAllowedPages,
  saveAccess,
} from '../services/pageAccess.service.js';

const saveSchema = z.object({
  changes: z
    .array(
      z.object({
        role: z.enum(CONFIGURABLE_ROLES),
        page_key: z.string().max(60),
        allowed: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
});

export async function roleAccessRoutes(fastify: FastifyInstance, _options: FastifyPluginOptions) {
  /** Pages the signed-in user may open. */
  fastify.get('/me', { preHandler: authenticate }, async (request) => {
    const user = (request as AuthenticatedRequest).user!;
    return { success: true, data: { role: user.role, pages: await listAllowedPages(user.role) } };
  });

  fastify.get('/', { preHandler: [authenticate, requireRole('admin')] }, async () => ({
    success: true,
    data: await getAccessMatrix(),
  }));

  fastify.put('/', { preHandler: [authenticate, requireRole('admin')] }, async (request, reply) => {
    const parsed = saveSchema.safeParse(request.body);
    if (!parsed.success || parsed.data.changes.some((c) => !isConfigurable(c.role, c.page_key))) {
      reply.code(400);
      return { success: false, error: 'These access settings are not valid' };
    }
    await saveAccess(parsed.data.changes, (request as AuthenticatedRequest).user!.id);
    return { success: true, data: await getAccessMatrix() };
  });
}
