import cookie from '@fastify/cookie';
import { decisionBody, officeBody, signInBody, syncBody, type SignedOut, type SyncAnswer } from '@demo/shared';
import fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z, ZodError } from 'zod';
import { checkPassword, endSession, findSession, SESSION_HOURS, startSession, type Visitor } from './auth.ts';
import type { Db } from './db.ts';
import { UserError } from './errors.ts';
import * as service from './service.ts';

/** The sandbox outlives the session, so signing in as someone else shows the same sheets from the other side. */
const SANDBOX = 'sandbox';
const SESSION = 'session';
const params = z.object({ id: z.uuid() });

export function buildApp({ db, secureCookie = false }: { db: Db; secureCookie?: boolean }) {
  const app = fastify({ bodyLimit: 128 * 1024 });
  app.register(cookie);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof UserError) return reply.code(error.status).send({ code: error.code });
    if (error instanceof ZodError) return reply.code(400).send({ code: 'invalid' });
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ code: 'invalid' });
    console.error(error);
    return reply.code(500).send({ code: 'server' });
  });

  async function visitorOf(request: FastifyRequest): Promise<Visitor> {
    const visitor = await findSession(db, request.cookies[SESSION]);
    if (!visitor) throw new UserError(401, 'signed_out');
    return visitor;
  }

  async function sandboxOf(request: FastifyRequest) {
    const id = z.uuid().safeParse(request.cookies[SANDBOX]);
    return (id.success && (await service.findSandbox(db, id.data))) || (await service.createSandbox(db));
  }

  const cookieFor = (hours: number) => ({ httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/', maxAge: hours * 3600 }) as const;

  app.register(async (api) => {
    api.addHook('onSend', async (_request: FastifyRequest, reply: FastifyReply) => {
      reply.header('cache-control', 'no-store');
    });

    api.get('/state', async (request) => {
      const visitor = await findSession(db, request.cookies[SESSION]);
      return visitor ? service.getState(db, visitor) : ({ user: null } satisfies SignedOut);
    });

    api.post('/sign-in', async (request, reply) => {
      const user = await checkPassword(db, signInBody.parse(request.body), request.ip);
      await endSession(db, request.cookies[SESSION]);
      const sandbox = await sandboxOf(request);
      reply.setCookie(SANDBOX, sandbox.id, cookieFor(24));
      reply.setCookie(SESSION, await startSession(db, user.id, sandbox.id), cookieFor(SESSION_HOURS));
      return service.getState(db, { user, sandboxId: sandbox.id });
    });

    api.post('/sign-out', async (request, reply) => {
      await endSession(db, request.cookies[SESSION]);
      reply.clearCookie(SESSION, { path: '/' });
      return { user: null } satisfies SignedOut;
    });

    api.post('/reset', async (request) => {
      const visitor = await visitorOf(request);
      await service.resetSandbox(db, visitor);
      return service.getState(db, visitor);
    });

    /** What the device typed goes up, and what changed in the meantime comes back. */
    api.post('/sync', async (request) => {
      const visitor = await visitorOf(request);
      service.requireRole(visitor, 'lead');
      const outcomes = await service.sync(db, visitor, syncBody.parse(request.body).changes);
      return { outcomes, state: await service.getState(db, visitor) } satisfies SyncAnswer;
    });

    api.post('/sheets/:id/decision', async (request) => {
      const visitor = await visitorOf(request);
      await service.decide(db, visitor, params.parse(request.params).id, decisionBody.parse(request.body));
      return service.getState(db, visitor);
    });

    api.post('/demo/office', async (request) => {
      const visitor = await visitorOf(request);
      await service.correctAsOffice(db, visitor, officeBody.parse(request.body));
      return service.getState(db, visitor);
    });
  }, { prefix: '/api' });

  return app;
}
