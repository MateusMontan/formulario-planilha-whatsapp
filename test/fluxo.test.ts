import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker, { type Env } from "../src/index.ts";

// Gera uma chave RSA de teste no formato da conta de serviço do Google.
async function chavePemDeTeste(): Promise<string> {
  const par = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", par.privateKey));
  const b64 = btoa(String.fromCharCode(...der));
  return `-----BEGIN PRIVATE KEY-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END PRIVATE KEY-----\n`;
}

type Chamada = { url: string; metodo: string; corpo: string };
let chamadas: Chamada[] = [];
const fetchOriginal = globalThis.fetch;
let respostaWhatsApp: () => Response;

beforeEach(() => {
  chamadas = [];
  respostaWhatsApp = () => Response.json({ messages: [{ id: "wamid.TESTE" }] });
  globalThis.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = String(entrada);
    chamadas.push({ url, metodo: init?.method ?? "GET", corpo: String(init?.body ?? "") });
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "token-google" });
    if (url.includes(":append")) return Response.json({ updates: { updatedRange: "Contatos!A7:G7" } });
    if (url.startsWith("https://sheets.googleapis.com")) return Response.json({});
    if (url.startsWith("https://graph.facebook.com")) return respostaWhatsApp();
    throw new Error("URL inesperada: " + url);
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

function pedido(corpo: unknown): Request {
  return new Request("https://exemplo.com/api/contatos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://exemplo.com/contato" },
    body: JSON.stringify(corpo),
  });
}

const contatoValido = { nome: "Ana Souza", telefone: "(31) 99999-8888", email: "ana@exemplo.com", aceite: true };

async function envCompleto(): Promise<Env> {
  return {
    GOOGLE_CLIENT_EMAIL: "robo@projeto.iam.gserviceaccount.com",
    GOOGLE_PRIVATE_KEY: await chavePemDeTeste(),
    GOOGLE_SHEET_ID: "PLANILHA123",
    WHATSAPP_TOKEN: "token-meta",
    WHATSAPP_PHONE_ID: "10203040",
  };
}

test("grava na planilha, envia o WhatsApp e atualiza o status", async () => {
  const resposta = await worker.fetch(pedido(contatoValido), await envCompleto());
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { ok: true, whatsapp: true });

  const [token, append, zap, status] = chamadas;
  assert.match(token.url, /oauth2\.googleapis\.com\/token/);
  assert.match(token.corpo, /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer/);

  assert.match(append.url, /PLANILHA123\/values\/Contatos!A%3AG:append/);
  const linha = JSON.parse(append.corpo).values[0];
  assert.deepEqual(linha.slice(1), ["Ana Souza", "5531999998888", "ana@exemplo.com", "", "https://exemplo.com/contato", "Pendente"]);

  assert.match(zap.url, /graph\.facebook\.com\/v\d+\.\d+\/10203040\/messages/);
  const mensagem = JSON.parse(zap.corpo);
  assert.equal(mensagem.to, "5531999998888");
  assert.equal(mensagem.template.components[0].parameters[0].text, "Ana");

  assert.equal(status.metodo, "PUT");
  assert.match(status.url, /Contatos!G7/);
  assert.deepEqual(JSON.parse(status.corpo).values, [["Enviado (wamid.TESTE)"]]);
});

test("se o WhatsApp falhar, o contato continua salvo com o erro no status", async () => {
  respostaWhatsApp = () => Response.json({ error: { code: 131026, message: "Message undeliverable" } }, { status: 400 });
  const resposta = await worker.fetch(pedido(contatoValido), await envCompleto());
  assert.deepEqual(await resposta.json(), { ok: true, whatsapp: false });
  const status = chamadas.at(-1)!;
  assert.deepEqual(JSON.parse(status.corpo).values, [["Erro: 131026: Message undeliverable"]]);
});

test("sem as chaves configuradas, responde em modo demonstração sem chamar serviços", async () => {
  const resposta = await worker.fetch(pedido(contatoValido), {});
  const dados = (await resposta.json()) as { demo: boolean; linha: string[] };
  assert.equal(dados.demo, true);
  assert.equal(dados.linha[6], "Enviado (demonstração)");
  assert.equal(chamadas.length, 0);
});

test("devolve os erros de validação com status 422", async () => {
  const resposta = await worker.fetch(pedido({ nome: "", telefone: "1" }), {});
  assert.equal(resposta.status, 422);
  const dados = (await resposta.json()) as { erros: Record<string, string> };
  assert.ok(dados.erros.nome && dados.erros.telefone && dados.erros.aceite);
});

test("ignora envios de robôs (campo armadilha preenchido)", async () => {
  const resposta = await worker.fetch(pedido({ ...contatoValido, site: "http://spam" }), await envCompleto());
  assert.deepEqual(await resposta.json(), { ok: true });
  assert.equal(chamadas.length, 0);
});

test("aceita só POST na API", async () => {
  const resposta = await worker.fetch(new Request("https://exemplo.com/api/contatos"), {});
  assert.equal(resposta.status, 405);
});
