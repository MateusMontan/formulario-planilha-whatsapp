const form = document.getElementById("form");
const botao = document.getElementById("enviar");
const resultado = document.getElementById("resultado");

const MODELO_WHATSAPP = (nome) =>
  `Olá, ${nome}! Recebemos seu contato e nossa equipe vai responder por aqui em breve.\n\nEmpresa Exemplo`;

function mostrarErros(erros = {}) {
  form.querySelectorAll("[data-erro]").forEach((el) => {
    el.textContent = erros[el.dataset.erro] || "";
    const campo = form.elements[el.dataset.erro];
    if (campo && campo.setAttribute) campo.setAttribute("aria-invalid", erros[el.dataset.erro] ? "true" : "false");
  });
}

// Mesma regra do servidor (src/validacao.ts), usada só quando não há servidor (demo estática).
function normalizarCelular(valor) {
  let d = valor.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 11 || Number(d.slice(0, 2)) < 11 || d[2] !== "9") return null;
  return "55" + d;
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

  const agora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" }).format(new Date());
  return {
    ok: true,
    demo: true,
    linha: [agora, nome, telefone, email, (dados.mensagem || "").trim(), location.href, "Enviado (demonstração)"],
    whatsapp: { para: telefone, nome: nome.split(" ")[0] },
  };
}

function formatarTelefone(t) {
  const m = t.match(/^55(\d{2})(\d{5})(\d{4})$/);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : t;
}

function mostrarResultado(resposta) {
  const [data, nome, telefone, email, mensagem, , status] = resposta.linha;
  const colunas = [
    ["A · Data/hora", data],
    ["B · Nome", nome],
    ["C · Telefone", formatarTelefone(telefone)],
    ["D · E-mail", email || "—"],
    ["E · Mensagem", mensagem || "—"],
    ["G · Status WhatsApp", status],
  ];
  document.getElementById("linha").replaceChildren(
    ...colunas.map(([coluna, valor], i) => {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      const td = document.createElement("td");
      th.textContent = coluna;
      td.textContent = valor;
      if (i === colunas.length - 1) td.className = "status";
      tr.append(th, td);
      return tr;
    }),
  );
  document.getElementById("bolha").textContent = MODELO_WHATSAPP(resposta.whatsapp.nome);
  document.getElementById("nota").textContent = resposta.demo
    ? "Modo demonstração: nada foi enviado de verdade. Com as chaves configuradas, a linha vai para o Google Sheets e a mensagem sai pela API oficial do WhatsApp."
    : "Seus dados foram registrados e a confirmação foi enviada para o seu WhatsApp.";
  resultado.hidden = false;
  resultado.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  mostrarErros();
  document.getElementById("geral").textContent = "";
  const dados = Object.fromEntries(new FormData(form));
  dados.aceite = form.elements.aceite.checked;

  botao.disabled = true;
  botao.textContent = "Enviando...";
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

    if (resposta.ok && resposta.linha) {
      mostrarResultado(resposta); // na demonstração, os dados ficam no formulário para comparar
    } else if (resposta.ok) {
      document.getElementById("geral").textContent = "Recebido! Em instantes você recebe a confirmação no WhatsApp.";
      form.reset();
    } else if (resposta.erros) {
      mostrarErros(resposta.erros);
    } else {
      document.getElementById("geral").textContent = resposta.erro || "Não foi possível enviar. Tente de novo.";
    }
  } finally {
    botao.disabled = false;
    botao.textContent = "Enviar";
  }
});

document.getElementById("novo").addEventListener("click", () => {
  resultado.hidden = true;
  form.reset();
  form.elements.nome.focus();
});
