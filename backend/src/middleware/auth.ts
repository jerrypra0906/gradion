import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { isAccountClosed } from '../services/accountClosure.service.js';
import { canAccessPage, type PageKey } from '../services/pageAccess.service.js';

export interface AuthUser {
  id: number;
  email: string;
  role: string;
  name?: string;
}

export interface AuthenticatedRequest extends FastifyRequest {
  user?: AuthUser;
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      reply.code(401).send({ error: 'Unauthorized - No token provided' });
      return;
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, config.auth.jwtSecret) as AuthUser;
    if (isAccountClosed(decoded.id)) {
      reply.code(401).send({ error: 'This account has been closed', code: 'account_closed' });
      return;
    }

    (request as AuthenticatedRequest).user = decoded;
  } catch {
    reply.code(401).send({ error: 'Unauthorized - Invalid token' });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!(request as AuthenticatedRequest).user) {
      await authenticate(request, reply);
      if (reply.sent) return;
    }

    const user = (request as AuthenticatedRequest).user;

    if (!user) {
      if (!reply.sent) {
        reply.code(401).send({ error: 'Unauthorized' });
      }
      return;
    }

    const userRole = user.role ? user.role.toLowerCase().trim() : null;
    const normalizedAllowedRoles = allowedRoles.map((r) => r.toLowerCase().trim());

    if (!userRole || !normalizedAllowedRoles.includes(userRole)) {
      if (config.nodeEnv === 'development') {
        logger.debug(
          {
            userId: user.id,
            userRole,
            requiredRoles: allowedRoles,
            method: request.method,
            url: request.url,
          },
          'Authorization denied: insufficient role'
        );
      }
      if (!reply.sent) {
        reply.code(403).send({
          error: 'Forbidden - Insufficient permissions',
        });
      }
      return;
    }
  };
}

/**
 * Allow roles that may open this page (Admin › Role access). Admins always
 * pass. Use after `authenticate`.
 */
export function requirePage(page: PageKey) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = (request as AuthenticatedRequest).user;
    if (!user) {
      if (!reply.sent) reply.code(401).send({ error: 'Unauthorized' });
      return;
    }
    if (!(await canAccessPage(user.role, page))) {
      reply.code(403).send({ error: 'Your role does not have access to this page', code: 'page_forbidden' });
    }
  };
}
