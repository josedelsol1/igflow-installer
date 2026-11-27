// src/main/ai/schema.ts
import { z } from 'zod';

export const aiReplySchema = z.object({
  reply: z.string().describe('La respuesta para enviar al usuario por DM'),
  handoff: z.boolean().describe('true si hay que derivar la conversación a un humano'),
  handoffReason: z.string().describe('Motivo breve de la derivación, o cadena vacía'),
  lead: z.enum(['cold', 'warm', 'hot', 'unknown']).describe('Calificación del interés de compra')
});
