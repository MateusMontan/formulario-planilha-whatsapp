# Formulário → Google Sheets → WhatsApp

Automação de contatos para sites: o visitante preenche o formulário, os dados vão para uma **planilha do Google** e ele recebe na hora uma **confirmação pelo WhatsApp**, pela API oficial da Meta. Roda no **Cloudflare Workers**, no plano gratuito.

Projeto de demonstração: a empresa e os dados são fictícios.

![Demonstração: formulário, linha gravada na planilha e mensagem no WhatsApp](prints/demo.png)

## Proposta e documentação

- [Slide de proposta (PDF)](propostas/slide-proposta.pdf): resumo de uma página para apresentar ao cliente.
- [Documento "como funciona" (PDF)](propostas/documento-como-funciona.pdf): explicação detalhada do que o projeto faz, como funciona e o que o cliente precisa fornecer.

## Como funciona

```
Formulário (public/)  ──POST /api/contatos──▶  Worker (src/index.ts)
                                                 │ 1. valida e normaliza os dados
                                                 │ 2. grava a linha no Google Sheets (status "Pendente")
                                                 │ 3. envia o modelo de mensagem pela WhatsApp Cloud API
                                                 └ 4. atualiza o status na planilha ("Enviado" ou o erro)
```

- **O contato nunca se perde:** a linha é gravada antes do envio. Se o WhatsApp falhar (número inválido, modelo pausado etc.), o erro fica registrado na coluna de status para a equipe ligar ou tentar de novo.
- **Sem bibliotecas no servidor:** a autenticação no Google (JWT de conta de serviço, RS256) é feita com a Web Crypto API.
- **Validação dos dois lados:** celular brasileiro normalizado para o formato da API (`(31) 99999-8888` → `5531999998888`), e-mail, tamanho dos campos e autorização de contato (LGPD).
- **Proteções:** campo armadilha contra robôs, limite de tamanho do envio e bloqueio de fórmulas na planilha (`=IMPORTXML(...)` é gravado como texto).
- **Prévia ao vivo:** ao lado do formulário, uma planilha (colunas A a G, com a linha 4 destacada ao enviar) e um celular com a conversa do WhatsApp se preenchem enquanto a pessoa digita. Antes do envio fica claro que é só prévia e o status não diz "enviado". Um caminho Formulário → Planilha → WhatsApp acende a cada etapa, com texto de status para leitores de tela.
- **Modo demonstração:** sem as chaves configuradas, a API responde mostrando o que seria gravado e enviado, sem chamar Google nem Meta. A página estática também funciona sozinha (GitHub Pages).

## Planilha

| A | B | C | D | E | F | G |
|---|---|---|---|---|---|---|
| Data/hora | Nome | Telefone | E-mail | Mensagem | Página de origem | Status WhatsApp |

## Rodar e publicar

Requer Node 22.18 ou mais novo.

```bash
npm install
npm test          # 12 testes (validação e fluxo completo com Google e Meta simulados)
npm run dev       # http://localhost:8787 (em modo demonstração, sem .dev.vars)
npm run deploy    # publica no Cloudflare Workers
```

Para usar com serviços reais:

1. **Google:** crie uma conta de serviço no Google Cloud, ative a API do Sheets e compartilhe a planilha com o e-mail da conta de serviço (permissão de editor). Crie a aba `Contatos`.
2. **Meta:** no WhatsApp Business (Cloud API), crie o modelo `confirmacao_contato` (categoria utilidade, idioma pt_BR) com uma variável para o nome, por exemplo: *"Olá, {{1}}! Recebemos seu contato e nossa equipe vai responder por aqui em breve."*
3. Configure os segredos: `npx wrangler secret put GOOGLE_CLIENT_EMAIL` (e também `GOOGLE_PRIVATE_KEY`, `GOOGLE_SHEET_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`). Para testar localmente, copie `.dev.vars.example` para `.dev.vars`.

## Estrutura

```
src/index.ts       rota /api/contatos e orquestração do fluxo
src/validacao.ts   validação, normalização do celular e proteção da planilha
src/sheets.ts      token da conta de serviço e gravação no Google Sheets
src/whatsapp.ts    envio do modelo pela WhatsApp Cloud API
public/            formulário (HTML, CSS e JavaScript puros)
test/              testes com o executor nativo do Node (node --test)
```
