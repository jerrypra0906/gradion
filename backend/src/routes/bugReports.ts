import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';
import { BUG_CATEGORIES, BugReportError, createBugReport } from '../services/bugReport.service.js';

const submitSchema = z.object({
  category: z.enum(BUG_CATEGORIES),
  description: z.string().trim().min(5, 'Please describe the problem').max(4000),
  path: z.string().max(500).optional().nullable(),
  page_url: z.string().max(1000).optional().nullable(),
  session_id: z.string().max(100).optional().nullable(),
  device: z.string().max(100).optional().nullable(),
  context: z.record(z.string(), z.unknown()).optional().nullable(),
  // data:image/jpeg;base64,… — size is checked after decoding.
  screenshot: z.string().max(3_600_000).optional().nullable(),
});

export async function bugReportRoutes(fastify: FastifyInstance, _options: FastifyPluginOptions) {
  /** Submit a bug report from the floating bug button (any signed-in user). */
  fastify.post(
    '/',
    { preHandler: [authenticate], bodyLimit: 4 * 1024 * 1024 },
    async (request, reply) => {
      const parsed = submitSchema.safeParse(request.body);
      if (!parsed.success) {
        reply.code(400);
        return { success: false, error: parsed.error.issues[0]?.message || 'Invalid report', code: 'invalid' };
      }
      const auth = (request as AuthenticatedRequest).user!;
      const me = await prisma.user.findUnique({ where: { id: auth.id }, select: { name: true, email: true, role: true } });
      try {
        const result = await createBugReport({
          userId: auth.id,
          role: me?.role ?? auth.role ?? null,
          userEmail: me?.email ?? null,
          userName: me?.name ?? null,
          category: parsed.data.category,
          description: parsed.data.description,
          path: parsed.data.path,
          pageUrl: parsed.data.page_url,
          sessionId: parsed.data.session_id,
          device: parsed.data.device,
          context: parsed.data.context,
          screenshot: parsed.data.screenshot,
        });
        reply.code(201);
        return { success: true, data: result };
      } catch (err) {
        if (err instanceof BugReportError) {
          reply.code(err.statusCode);
          return { success: false, error: err.message, code: err.code };
        }
        logger.error({ err }, 'Failed to save bug report');
        reply.code(500);
        return { success: false, error: 'Could not send the report' };
      }
    },
  );
}
