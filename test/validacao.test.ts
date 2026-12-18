import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarCelular, protegerCelula, validarContato } from "../src/validacao.ts";

test("normaliza celulares em vários formatos", () => {
  assert.equal(normalizarCelular("(31) 99999-8888"), "5531999998888");
  assert.equal(normalizarCelular("031 99999 8888"), "5531999998888");
  assert.equal(normalizarCelular("+55 11 98765-4321"), "5511987654321");
  assert.equal(normalizarCelular("5521912345678"), "5521912345678");
});

test("recusa números que não são celular válido", () => {
  assert.equal(normalizarCelular("(31) 3333-4444"), null); // fixo
  assert.equal(normalizarCelular("(31) 89999-8888"), null); // não começa com 9
  assert.equal(normalizarCelular("(05) 99999-8888"), null); // DDD inválido
  assert.equal(normalizarCelular("abc"), null);
});

test("valida um contato completo", () => {
  const r = validarContato({ nome: "  Ana   Souza ", telefone: "(31) 99999-8888", email: "ANA@EXEMPLO.COM", aceite: true });
  assert.deepEqual(r, {
    ok: true,
    contato: { nome: "Ana Souza", telefone: "5531999998888", email: "ana@exemplo.com", mensagem: "" },
  });
});

test("aponta os campos com erro", () => {
  const r = validarContato({ nome: "A", telefone: "123", email: "x@", mensagem: "a".repeat(1001) });
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(Object.keys(r.erros).sort(), ["aceite", "email", "mensagem", "nome", "telefone"]);
});

test("aceita o checkbox enviado por formulário HTML", () => {
  const r = validarContato({ nome: "Ana", telefone: "31999998888", aceite: "on" });
  assert.equal(r.ok, true);
});

test("impede fórmulas na planilha", () => {
  assert.equal(protegerCelula("=IMPORTXML(\"x\")"), "'=IMPORTXML(\"x\")");
  assert.equal(protegerCelula("+5531"), "'+5531");
  assert.equal(protegerCelula("Olá"), "Olá");
});
