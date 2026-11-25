import { FastifyInstance } from 'fastify';
import { SipolService } from '../lib/sipol';
import { resolverCpfOperador } from '../lib/cpf-operador';
import { z } from 'zod'
import { bearerSecurity } from '../openapi/components';
import { zodToSchema } from '../openapi/zod-to-schema';

const sipolPersonBodySchema = z.object({
  /** Opcional: se omitido, resolve o CPF do usuário autenticado no AD. */
  document_user: z.string().optional(),
  document_secondary: z.string().optional(),
  document: z.string().optional(),
  name: z.string().optional(),
  mather: z.string().optional(),
  birthday: z.string().optional(),
})

type SipolPersonBodySchema = z.infer<typeof sipolPersonBodySchema>

export async function sipolRoutes(app: FastifyInstance) {
 app.post('/sipol/person', {
    preHandler: [app.authenticate],
    schema: {
      tags: ['Sipol'],
      summary:
        'Consultar pessoa no Sipol. success=true indica SIPOL online; person traz os dados (null se nada constatado).',
      security: [...bearerSecurity],
      body: zodToSchema(sipolPersonBodySchema),
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            person: {},
          },
        },
        401: { $ref: 'ErrorAuth#' },
        403: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
          },
        },
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
          },
        },
        503: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        document_user,
        document_secondary,
        document,
        name,
        mather,
        birthday
      } = (request.body ?? {}) as SipolPersonBodySchema;

      const documentUser = await resolverCpfOperador(
        request.user.username,
        document_user,
      );

      const raw = await SipolService.findSipol({
        document_user: documentUser,
        document_secondary,
        document,
        name,
        mather,
        birthday,
      });

      // success = SIPOL online; person = dados (null se nada constatado)
      const person =
        raw === 202 || raw === false || raw == null ? null : raw;

      return reply.status(200).send({
        success: true,
        person,
      });

    } catch (error: any) {
      const message = error.message || 'Usuário não encontrado';
      const unavailable =
        typeof message === 'string' &&
        (message.includes('não está disponível') ||
          message.includes('desabilitada'));
      const missingCpf =
        typeof message === 'string' &&
        message.includes('CPF do operador');

      return reply.status(unavailable ? 503 : missingCpf ? 403 : 404).send({
        success: false,
        message,
      });
    }
  });
}
