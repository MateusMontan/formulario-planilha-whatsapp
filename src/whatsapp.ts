// Envio pela API oficial do WhatsApp (WhatsApp Cloud API, da Meta).
// Mensagens iniciadas pela empresa precisam usar um modelo (template) aprovado pela Meta.

export interface ConfigWhatsApp {
  WHATSAPP_TOKEN: string;
  WHATSAPP_PHONE_ID: string;
  WHATSAPP_TEMPLATE?: string; // padrão: "confirmacao_contato"
  WHATSAPP_IDIOMA?: string; // padrão: "pt_BR"
}

const VERSAO_API = "v21.0";

export type ResultadoEnvio = { ok: true; id: string } | { ok: false; erro: string };

export async function enviarConfirmacao(
  config: ConfigWhatsApp,
  telefone: string,
  primeiroNome: string,
): Promise<ResultadoEnvio> {
  const resposta = await fetch(`https://graph.facebook.com/${VERSAO_API}/${config.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: telefone,
      type: "template",
      template: {
        name: config.WHATSAPP_TEMPLATE || "confirmacao_contato",
        language: { code: config.WHATSAPP_IDIOMA || "pt_BR" },
        components: [{ type: "body", parameters: [{ type: "text", text: primeiroNome }] }],
      },
    }),
  });

  const dados = (await resposta.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number };
  };
  if (resposta.ok && dados.messages?.[0]?.id) return { ok: true, id: dados.messages[0].id };
  const detalhe = dados.error?.message ?? `HTTP ${resposta.status}`;
  return { ok: false, erro: dados.error?.code ? `${dados.error.code}: ${detalhe}` : detalhe };
}
