// Integração com o Google Sheets usando uma conta de serviço (sem bibliotecas externas:
// o JWT é assinado com a Web Crypto API, disponível no Cloudflare Workers e no Node).

export interface ConfigSheets {
  GOOGLE_CLIENT_EMAIL: string;
  GOOGLE_PRIVATE_KEY: string; // chave PEM da conta de serviço
  GOOGLE_SHEET_ID: string;
  GOOGLE_SHEET_ABA?: string; // padrão: "Contatos"
}

const ESCOPO = "https://www.googleapis.com/auth/spreadsheets";
const URL_TOKEN = "https://oauth2.googleapis.com/token";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

function base64url(dados: ArrayBuffer | string): string {
  const bytes = typeof dados === "string" ? new TextEncoder().encode(dados) : new Uint8Array(dados);
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function importarChave(pem: string): Promise<CryptoKey> {
  const corpo = pem
    .replace(/\\n/g, "\n")
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const der = Uint8Array.from(atob(corpo), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function obterToken(config: ConfigSheets): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const conteudo = base64url(
    JSON.stringify({ iss: config.GOOGLE_CLIENT_EMAIL, scope: ESCOPO, aud: URL_TOKEN, iat: agora, exp: agora + 3600 }),
  );
  const chave = await importarChave(config.GOOGLE_PRIVATE_KEY);
  const assinatura = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    chave,
    new TextEncoder().encode(`${cabecalho}.${conteudo}`),
  );
  const jwt = `${cabecalho}.${conteudo}.${base64url(assinatura)}`;

  const resposta = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!resposta.ok) throw new Error(`Google recusou o token (${resposta.status})`);
  const { access_token } = (await resposta.json()) as { access_token: string };
  return access_token;
}

function aba(config: ConfigSheets): string {
  return config.GOOGLE_SHEET_ABA || "Contatos";
}

/** Acrescenta uma linha no fim da aba e devolve o número da linha gravada. */
export async function adicionarLinha(config: ConfigSheets, token: string, valores: string[]): Promise<number> {
  const intervalo = encodeURIComponent(`${aba(config)}!A:G`);
  const resposta = await fetch(
    `${API}/${config.GOOGLE_SHEET_ID}/values/${intervalo}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ values: [valores] }),
    },
  );
  if (!resposta.ok) throw new Error(`Falha ao gravar na planilha (${resposta.status})`);
  const dados = (await resposta.json()) as { updates?: { updatedRange?: string } };
  const linha = dados.updates?.updatedRange?.match(/![A-Z]+(\d+)/)?.[1];
  if (!linha) throw new Error("A planilha não informou a linha gravada");
  return Number(linha);
}

/** Atualiza a coluna de status (G) de uma linha já gravada. */
export async function atualizarStatus(config: ConfigSheets, token: string, linha: number, status: string): Promise<void> {
  const intervalo = encodeURIComponent(`${aba(config)}!G${linha}`);
  const resposta = await fetch(`${API}/${config.GOOGLE_SHEET_ID}/values/${intervalo}?valueInputOption=RAW`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ values: [[status]] }),
  });
  if (!resposta.ok) throw new Error(`Falha ao atualizar o status (${resposta.status})`);
}
