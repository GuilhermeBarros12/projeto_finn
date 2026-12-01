import { z } from "zod";

export const MAX_AGENT_MESSAGES = 20;

export const MAX_MESSAGE_CHARS = 4000;

/**
 * A pergunta tem teto; a resposta do assistente volta no histórico do jeito que o modelo a
 * escreveu e pode passar dele. Recusá-la travaria a conversa na pergunta seguinte, então ela é
 * cortada (o limite do corpo da requisição continua valendo).
 */
const messageSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("user"),
    content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  }),
  z.object({
    role: z.literal("assistant"),
    content: z
      .string()
      .trim()
      .min(1)
      .transform((content) => content.slice(0, MAX_MESSAGE_CHARS)),
  }),
]);

export const agentChatSchema = z.object({
  messages: z
    .array(messageSchema)
    .min(1)
    .max(MAX_AGENT_MESSAGES)
    .refine((messages) => messages[0]?.role === "user", {
      message: "A conversa deve começar com uma mensagem da pessoa.",
    })
    .refine((messages) => messages.at(-1)?.role === "user", {
      message: "A última mensagem deve ser da pessoa.",
    }),
});

export type AgentChatInput = z.infer<typeof agentChatSchema>;
