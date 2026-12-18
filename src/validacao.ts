export interface Contato {
  nome: string;
  telefone: string; // formato internacional, só dígitos: 55 + DDD + número
  email: string;
  mensagem: string;
}

export type ResultadoValidacao =
  | { ok: true; contato: Contato }
  | { ok: false; erros: Record<string, string> };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Normaliza um celular brasileiro para o formato aceito pela API do WhatsApp.
 * Aceita "(31) 99999-8888", "031999998888", "+55 31 99999-8888" etc.
 * Retorna null se não for um celular válido (DDD + 9 dígitos começando com 9).
 */
export function normalizarCelular(entrada: string): string | null {
  let digitos = entrada.replace(/\D/g, "");
  if (digitos.startsWith("0")) digitos = digitos.replace(/^0+/, "");
  if (digitos.length === 13 && digitos.startsWith("55")) digitos = digitos.slice(2);
  if (digitos.length !== 11) return null;

  const ddd = Number(digitos.slice(0, 2));
  if (ddd < 11 || ddd > 99 || digitos[2] !== "9") return null;
  return "55" + digitos;
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

export function validarContato(corpo: unknown): ResultadoValidacao {
  const dados = (corpo ?? {}) as Record<string, unknown>;
  const erros: Record<string, string> = {};

  const nome = texto(dados.nome).replace(/\s+/g, " ");
  if (nome.length < 2) erros.nome = "Informe seu nome.";
  else if (nome.length > 100) erros.nome = "Nome muito longo.";

  const telefone = normalizarCelular(texto(dados.telefone));
  if (!telefone) erros.telefone = "Informe um celular com DDD, por exemplo (31) 99999-8888.";

  const email = texto(dados.email).toLowerCase();
  if (email && (!EMAIL.test(email) || email.length > 150)) erros.email = "E-mail inválido.";

  const mensagem = texto(dados.mensagem);
  if (mensagem.length > 1000) erros.mensagem = "Mensagem muito longa (máximo de 1000 caracteres).";

  if (dados.aceite !== true && dados.aceite !== "on") {
    erros.aceite = "É preciso autorizar o contato pelo WhatsApp.";
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return { ok: true, contato: { nome, telefone: telefone!, email, mensagem } };
}

/** Evita que um texto vire fórmula ao ser gravado na planilha (ex.: "=IMPORTXML(...)"). */
export function protegerCelula(valor: string): string {
  return /^[=+\-@]/.test(valor) ? "'" + valor : valor;
}

export function primeiroNome(nome: string): string {
  return nome.split(" ")[0];
}
