import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppServices } from '../app.js';

const setupSchema = z.object({
  name: z.string().trim().min(1, '请输入姓名或昵称').max(64),
  email: z.string().trim().min(2, '请输入登录账号或邮箱').max(256),
  password: z.string().min(8, '密码长度至少 8 位').max(128),
  setupToken: z.string().optional(),
  seedDemo: z.boolean().optional().default(true),
});

const loginSchema = z.object({
  email: z.string().trim().min(1, '请输入登录账号或邮箱').max(256),
  password: z.string().min(1, '请输入密码'),
});

export function registerAuthRoutes(app: FastifyInstance, services: AppServices) {
  app.get('/api/auth/status', async () => {
    return {
      setupRequired: services.auth.isSetupRequired(),
      setupTokenRequired: Boolean(services.config.setupToken),
      publicUrl: services.config.publicUrl,
      version: '2.0.0',
    };
  });

  app.post('/api/auth/setup', async (req, reply) => {
    const body = setupSchema.parse(req.body);
    const { user, sessionToken } = await services.auth.setupFirstAdmin(body);
    services.auth.setSessionCookie(req, reply, sessionToken);

    let demoSiteId: string | null = null;
    if (body.seedDemo) {
      const seeded = services.seedDemo(user.id);
      demoSiteId = seeded.siteId;
    }

    services.auth.audit(demoSiteId, user, 'auth.setup', { seedDemo: body.seedDemo });
    return reply.code(201).send({ user, demoSiteId });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const { user, sessionToken } = await services.auth.login(body.email, body.password);
    services.auth.setSessionCookie(req, reply, sessionToken);
    return { user };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    services.auth.logout(req.cookies?.baize_session);
    services.auth.clearSessionCookie(reply);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    const user = services.auth.getRequestUser(req);
    return { user };
  });

  app.post('/api/auth/change-password', async (req) => {
    const user = services.auth.getRequestUser(req);
    const body = z
      .object({
        currentPassword: z.string().min(1, '请输入当前密码'),
        newPassword: z.string().min(8, '新密码至少 8 位').max(128),
      })
      .parse(req.body);
    await services.auth.changePassword(user.id, body.currentPassword, body.newPassword);
    services.auth.audit(null, user, 'auth.change_password');
    return { ok: true };
  });
}
