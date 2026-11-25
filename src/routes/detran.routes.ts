import { FastifyInstance } from 'fastify';
import { DetranService } from '../lib/detran';
import { z } from 'zod'
import { XMLParser } from 'fast-xml-parser';
import { bearerSecurity } from '../openapi/components';
import { zodToSchema } from '../openapi/zod-to-schema';

const detranPersonBodySchema = z.object({
  document_user: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 11, {
      message: 'document_user deve ser um CPF com 11 dígitos.',
    }),
  document_secondary: z.string().optional(),
  document: z.string().optional(),
  name: z.string().optional(),
  mather: z.string().optional(),
  birthday: z.string().optional(),
})

export async function detranRoutes(app: FastifyInstance) {
 app.post('/detran/person', {
    preHandler: [app.authenticate],
    schema: {
      tags: ['Detran'],
      summary: 'Consultar pessoa no Detran',
      security: [...bearerSecurity],
      body: zodToSchema(detranPersonBodySchema),
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            dados: {},
          },
        },
        401: { $ref: 'ErrorAuth#' },
        404: {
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
        birthday,
      } = detranPersonBodySchema.parse(request.body);

      const detran = await DetranService.findDetran({
        document_user,
        document_secondary,
        document,
        name,
        mather,
        birthday,
      });

        const parser = new XMLParser();
        const dataaa = await parser.parse(detran.data, {});

        const dados = dataaa['soap:Envelope']
        ['soap:Body']
        .BuscarProcessadosResponse
        .BuscarProcessadosResult
        .dadosCivil;

        return reply.status(200).send({
          success: true,
          dados
        });

    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        message: error.message || 'Usuário não encontrado'
      });
    }
  });
}
