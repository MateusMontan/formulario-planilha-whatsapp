import { primeiroNome, protegerCelula, validarContato } from "./validacao.ts";
import { adicionarLinha, atualizarStatus, obterToken, type ConfigSheets } from "./sheets.ts";
import { enviarConfirmacao, type ConfigWhatsApp } from "./whatsapp.ts";

export interface Env extends Partial<ConfigSheets>, Partial<ConfigWhatsApp> {
  ASSETS?: { fetch(req: Request): Promise<Response> };
}

const TAMANHO_MAXIMO = 10_000; // bytes

function json(dados: unknown, status = 200): Response {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function dataHoraBrasil(data = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(data);
}

function configurado(env: Env): boolean {
  return Boolean(
    env.GOOGLE_CLIENT_EMAIL && env.GOOGLE_PRIVATE_KEY && env.GOOGLE_SHEET_ID && env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID,
  );
}

async function lerCorpo(req: Request): Promise<unknown> {
  const tipo = req.headers.get("Content-Type") ?? "";
  if (tipo.includes("application/json")) return req.json();
  const form = await req.formData();
  return Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
}

export async function receberContato(req: Request, env: Env): Promise<Response> {
  if (Number(req.headers.get("Content-Length") ?? 0) > TAMANHO_MAXIMO) {
    return json({ ok: false, erro: "Envio muito grande." }, 413);
  }

  let corpo: unknown;
  try {
    corpo = await lerCorpo(req);
  } catch {
    return json({ ok: false, erro: "Dados inválidos." }, 400);
  }

  // Campo invisível para pessoas: se vier preenchido, é robô. Responde "ok" sem gravar nada.
  if ((corpo as Record<string, unknown>)?.site) return json({ ok: true });

  const validacao = validarContato(corpo);
  if (!validacao.ok) return json({ ok: false, erros: validacao.erros }, 422);
  const { contato } = validacao;

  const origem = req.headers.get("Referer") ?? "";
  const linha = [
    dataHoraBrasil(),
    protegerCelula(contato.nome),
    contato.telefone,
    protegerCelula(contato.email),
    protegerCelula(contato.mensagem),
    origem,
    "Pendente",
  ];

  if (!configurado(env)) {
    // Modo demonstração: mostra o que seria gravado e enviado, sem chamar Google nem Meta.
    return json({
      ok: true,
      demo: true,
      linha: [...linha.slice(0, 6), "Enviado (demonstração)"],
      whatsapp: { para: contato.telefone, nome: primeiroNome(contato.nome) },
    });
  }

  const sheets = env as ConfigSheets;
  const token = await obterToken(sheets);
  // Grava primeiro: mesmo se o WhatsApp falhar, o contato não se perde.
  const numeroLinha = await adicionarLinha(sheets, token, linha);

  const envio = await enviarConfirmacao(env as ConfigWhatsApp, contato.telefone, primeiroNome(contato.nome));
  const status = envio.ok ? `Enviado (${envio.id})` : `Erro: ${envio.erro}`;
  await atualizarStatus(sheets, token, numeroLinha, status);

  return json({ ok: true, whatsapp: envio.ok });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === "/api/contatos") {
      if (req.method !== "POST") return json({ ok: false, erro: "Use POST." }, 405);
      try {
        return await receberContato(req, env);
      } catch (erro) {
        console.error("Falha ao processar contato:", erro);
        return json({ ok: false, erro: "Não foi possível registrar agora. Tente de novo em instantes." }, 502);
      }
    }

    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Não encontrado", { status: 404 });
  },
};
