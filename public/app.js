const form = document.getElementById("form");
const botao = document.getElementById("enviar");
const reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const el = {
  selo: document.getElementById("selo"),
  nota: document.getElementById("nota"),
  linha: document.getElementById("nova-linha"),
  bolha: document.getElementById("bolha"),
  digitando: document.getElementById("digitando"),
  progresso: document.getElementById("progresso"),
  novo: document.getElementById("novo"),
  rodapeCel: document.getElementById("rodape-cel"),
  horaCel: document.getElementById("hora-cel"),
  geral: document.getElementById("geral"),
};
const passos = {
  form: document.querySelector('[data-passo="form"]'),
  planilha: document.querySelector('[data-passo="planilha"]'),
  zap: document.querySelector('[data-passo="zap"]'),
};
let modo = "previa"; // previa | enviando | enviado

const MODELO_WHATSAPP = (nome) =>
  `Olá, ${nome}! Recebemos seu contato e nossa equipe vai responder por aqui em breve.\n\nEmpresa Exemplo`;

const esperar = (ms) => new Promise((r) => setTimeout(r, reduzMovimento ? Math.min(ms, 300) : ms));

function mostrarErros(erros = {}) {
  form.querySelectorAll("[data-erro]").forEach((e) => {
    e.textContent = erros[e.dataset.erro] || "";
    const campo = form.elements[e.dataset.erro];
    if (campo && campo.setAttribute) campo.setAttribute("aria-invalid", erros[e.dataset.erro] ? "true" : "false");
  });
}

// Mesma regra do servidor (src/validacao.ts), usada só quando não há servidor (demo estática).
function normalizarCelular(valor) {
  let d = valor.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 11 || Number(d.slice(0, 2)) < 11 || d[2] !== "9") return null;
  return "55" + d;
}

function formatarTelefone(t) {
  const m = t.match(/^55(\d{2})(\d{5})(\d{4})$/);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : t;
}

function dataHoraBrasil() {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" }).format(new Date());
}
function horaBrasil() {
  return new Intl.DateTimeFormat("pt-BR", { hour: "numeric", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date());
}

function simularLocalmente(dados) {
  const erros = {};
  const nome = (dados.nome || "").trim().replace(/\s+/g, " ");
  if (nome.length < 2) erros.nome = "Informe seu nome.";
  const telefone = normalizarCelular(dados.telefone || "");
  if (!telefone) erros.telefone = "Informe um celular com DDD, por exemplo (31) 99999-8888.";
  const email = (dados.email || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) erros.email = "E-mail inválido.";
  if (!dados.aceite) erros.aceite = "É preciso autorizar o contato pelo WhatsApp.";
  if (Object.keys(erros).length) return { ok: false, erros };

  return {
    ok: true,
    demo: true,
    linha: [dataHoraBrasil(), nome, telefone, email, (dados.mensagem || "").trim(), location.href, "Enviado (demonstração)"],
    whatsapp: { para: telefone, nome: nome.split(" ")[0] },
  };
}

/* ---------- Caminho Formulário → Planilha → WhatsApp ---------- */
const TEXTO_ESTADO = { espera: "aguardando", ativo: "", feito: "concluído", erro: "falhou" };
function passo(nome, estado, detalhe = "") {
  const li = passos[nome];
  li.dataset.estado = estado;
  li.querySelector("small").textContent = detalhe || TEXTO_ESTADO[estado];
}
function progresso(texto) {
  if (el.progresso.textContent !== texto) el.progresso.textContent = texto;
}
function caminhoInicial() {
  passo("form", "ativo", "preenchendo");
  passo("planilha", "espera");
  passo("zap", "espera");
  progresso("Aguardando o envio do formulário.");
}

/* ---------- Prévia ao vivo ---------- */
function celula(coluna, texto) {
  const td = el.linha.querySelector(`[data-col="${coluna}"]`);
  td.replaceChildren();
  if (texto) {
    td.textContent = texto;
    td.title = texto;
  } else {
    const vazio = document.createElement("span");
    vazio.className = "vazio";
    vazio.textContent = { data: "no envio", nome: "nome", telefone: "telefone", email: "e-mail", mensagem: "mensagem", origem: "página", status: "aguardando envio" }[coluna];
    td.append(vazio);
    td.removeAttribute("title");
  }
}

function primeiroNome(nome) {
  return nome.trim().split(/\s+/)[0] || "";
}

function atualizarPrevia() {
  if (modo !== "previa") return;
  const nome = form.elements.nome.value.trim().replace(/\s+/g, " ");
  const bruto = form.elements.telefone.value.trim();
  const tel = normalizarCelular(bruto);
  celula("data", "");
  celula("nome", nome);
  celula("telefone", tel ? formatarTelefone(tel) : bruto);
  celula("email", form.elements.email.value.trim());
  celula("mensagem", form.elements.mensagem.value.trim());
  celula("origem", location.href);
  celula("status", "");
  el.bolha.textContent = MODELO_WHATSAPP(primeiroNome(nome) || "…");
  const preenchido = [...form.querySelectorAll("input[name=nome],input[name=telefone],input[name=email],textarea")].some((c) => c.value.trim());
  progresso(preenchido ? "Preenchendo o formulário. Nada foi enviado ainda." : "Aguardando o envio do formulário.");
}
form.addEventListener("input", (e) => {
  const campo = e.target;
  const aviso = campo.name && form.querySelector(`[data-erro="${campo.name}"]`);
  if (aviso) { aviso.textContent = ""; campo.setAttribute("aria-invalid", "false"); }
  atualizarPrevia();
});

function definirModo(novo) {
  modo = novo;
  el.linha.dataset.modo = novo === "previa" ? "previa" : novo === "enviado" ? "enviada" : "gravada";
  el.selo.dataset.modo = novo;
  el.selo.textContent = { previa: "Prévia · ainda não enviado", enviando: "Enviando…", enviado: "Concluído" }[novo];
}

function relogio() {
  el.horaCel.textContent = horaBrasil();
}
relogio();
setInterval(relogio, 30000);

/* ---------- Resultado ---------- */
async function mostrarResultado(resposta, dados) {
  const nomeLocal = (dados.nome || "").trim().replace(/\s+/g, " ");
  const telLocal = normalizarCelular(dados.telefone || "") || dados.telefone;
  let linha = resposta.linha;
  let zapEnviado = true;
  if (!linha) {
    // Worker real: a resposta traz só { ok, whatsapp }. Mostra o que o servidor gravou, a partir do que foi digitado.
    zapEnviado = resposta.whatsapp !== false;
    linha = [dataHoraBrasil(), nomeLocal, telLocal, (dados.email || "").trim(), (dados.mensagem || "").trim(), location.href, zapEnviado ? "Enviado" : "Erro no envio (contato registrado)"];
  }
  const [data, nome, telefone, email, mensagem, origem, statusFinal] = linha;

  // 2) Planilha: a linha aparece com status "Pendente"
  celula("data", data);
  celula("nome", nome);
  celula("telefone", formatarTelefone(telefone));
  celula("email", email);
  celula("mensagem", mensagem);
  celula("origem", origem);
  celula("status", "Pendente");
  if (!email) celula("email", "—");
  if (!mensagem) celula("mensagem", "—");
  el.linha.classList.add("recem");
  passo("planilha", "feito", resposta.demo ? "linha simulada" : "linha gravada");
  passo("zap", "ativo", "enviando");
  progresso("Linha na planilha. Agora, a mensagem no WhatsApp…");

  // 3) WhatsApp: "digitando…" e depois a mensagem
  await esperar(700);
  el.bolha.hidden = true;
  el.digitando.hidden = false;
  el.rodapeCel.textContent = "Empresa Exemplo está digitando…";
  await esperar(1400);
  el.digitando.hidden = true;

  if (zapEnviado) {
    el.bolha.hidden = false;
    el.bolha.classList.remove("fantasma");
    el.bolha.dataset.modo = "enviada";
    el.bolha.replaceChildren(document.createTextNode(MODELO_WHATSAPP(resposta.whatsapp?.nome || primeiroNome(nome))));
    const hora = document.createElement("span");
    hora.className = "hora";
    hora.textContent = horaBrasil();
    el.bolha.append(hora);
    passo("zap", "feito", resposta.demo ? "mensagem simulada" : "mensagem enviada");
    progresso(resposta.demo ? "Pronto! Simulação concluída: é assim que o contato chega à planilha e ao WhatsApp." : "Pronto! Contato gravado na planilha e confirmação enviada no WhatsApp.");
    el.rodapeCel.textContent = resposta.demo ? "Simulação: nenhuma mensagem real foi enviada." : "Mensagem enviada ao número informado.";
  } else {
    el.bolha.hidden = true;
    passo("zap", "erro", "não enviada");
    progresso("Contato gravado na planilha, mas o WhatsApp não aceitou a mensagem. A equipe verá o erro na planilha.");
    el.rodapeCel.textContent = "A mensagem não foi enviada.";
  }
  celula("status", statusFinal);
  definirModo("enviado");
  el.nota.textContent = resposta.demo
    ? "Modo demonstração: nada foi enviado de verdade. Com as chaves configuradas, a linha vai para o Google Sheets e a mensagem sai pela API oficial do WhatsApp."
    : "Seus dados foram registrados" + (zapEnviado ? " e a confirmação foi enviada para o seu WhatsApp." : ".");
  el.novo.hidden = false;
}

function voltarParaPrevia(mensagemProgresso) {
  definirModo("previa");
  caminhoInicial();
  atualizarPrevia();
  el.nota.textContent = "Isto é só uma prévia: nada foi gravado nem enviado.";
  if (mensagemProgresso) progresso(mensagemProgresso);
}

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (modo === "enviando" || modo === "enviado") return;
  mostrarErros();
  el.geral.textContent = "";
  const dados = Object.fromEntries(new FormData(form));
  dados.aceite = form.elements.aceite.checked;

  botao.disabled = true;
  botao.textContent = "Enviando...";
  definirModo("enviando");
  if (window.matchMedia("(max-width: 920px)").matches) {
    document.querySelector(".caminho-bloco").scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth", block: "start" });
  }
  passo("form", "feito", "enviado");
  passo("planilha", "ativo", "gravando");
  passo("zap", "espera");
  progresso("Enviando o formulário e gravando na planilha…");
  el.nota.textContent = "Enviando… a prévia vira o resultado real em instantes.";

  let continua = false;
  try {
    let resposta;
    try {
      const r = await fetch("/api/contatos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      if (r.status === 404 || r.status === 405 || !(r.headers.get("Content-Type") || "").includes("json")) {
        throw new Error("sem servidor");
      }
      resposta = await r.json();
    } catch {
      resposta = simularLocalmente(dados); // página estática (GitHub Pages), sem o Worker
    }
    await esperar(600);

    if (resposta.ok) {
      continua = true;
      await mostrarResultado(resposta, dados);
    } else if (resposta.erros) {
      mostrarErros(resposta.erros);
      voltarParaPrevia("Corrija os campos destacados e envie de novo. Nada foi gravado.");
      const primeiro = form.querySelector('[aria-invalid="true"]');
      if (primeiro) primeiro.focus();
    } else {
      el.geral.textContent = resposta.erro || "Não foi possível enviar. Tente de novo.";
      voltarParaPrevia("Não foi possível enviar agora. Nada foi gravado. Tente de novo.");
      passo("form", "erro", "falhou");
    }
  } finally {
    botao.disabled = continua; // depois de enviado, só "Enviar outro contato"
    botao.textContent = continua ? "Enviado" : "Enviar";
  }
});

el.novo.addEventListener("click", () => {
  form.reset();
  mostrarErros();
  el.geral.textContent = "";
  el.linha.classList.remove("recem");
  el.bolha.classList.add("fantasma");
  el.bolha.dataset.modo = "previa";
  el.bolha.hidden = false;
  el.novo.hidden = true;
  botao.disabled = false;
  botao.textContent = "Enviar";
  el.nota.textContent = "Isto é só uma prévia: nada foi gravado nem enviado. Ela se preenche enquanto você digita.";
  el.rodapeCel.textContent = "Prévia da mensagem automática que o cliente recebe.";
  definirModo("previa");
  caminhoInicial();
  atualizarPrevia();
  form.elements.nome.focus();
});

caminhoInicial();
atualizarPrevia();
