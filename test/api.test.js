/**
 * api.test.js — Testes automatizados da API (`npm test`).
 *
 * Usa só o que já vem no Node (node:test + fetch): sobe o app numa porta livre, com um banco
 * temporário populado pelo seed, e chama a API como um cliente real chamaria.
 * Os testes rodam em ordem e compartilham o mesmo banco (de propósito: cada um parte do que o
 * anterior deixou), então não reordene sem conferir.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// O ambiente precisa estar definido ANTES de importar o app (o config lê process.env ao carregar).
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-teste-'));
process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-16-caracteres';
process.env.DB_PATH = path.join(pasta, 'teste.db');
process.env.LOGIN_MAX_TENTATIVAS = '1000'; // o teste de login faz várias tentativas falhas de propósito

const { criarApp } = require('../src/app');
const { executarSeed } = require('../src/db/seed');
const { mesAtual } = require('../src/services/utilitarios');
const db = require('../src/db/conexao');

const MES = mesAtual();
let servidor;
let base;
let maria;
let joao;
let admin;

/** Chama a API e devolve { status, corpo } (corpo = JSON ou null). */
async function chamar(metodo, caminho, { token, corpo } = {}) {
  const resposta = await fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  return { status: resposta.status, corpo: texto ? JSON.parse(texto) : null, cabecalhos: resposta.headers };
}

async function login(email, senha) {
  const { status, corpo } = await chamar('POST', '/auth/login', { corpo: { email, senha } });
  assert.equal(status, 200);
  return corpo.token;
}

async function idDaCategoria(token, nome) {
  const { corpo } = await chamar('GET', '/categorias', { token });
  return corpo.find((c) => c.nome === nome).id;
}

before(async () => {
  executarSeed();
  servidor = criarApp().listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  base = `http://127.0.0.1:${servidor.address().port}`;
  maria = await login('maria@gastos.com', 'Maria@123');
  joao = await login('joao@gastos.com', 'Joao@1234');
  admin = await login('admin@gastos.com', 'Admin@123');
});

after(() => {
  servidor.close();
  db.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ autenticação */

test('login: credenciais erradas dão 401 com a mesma mensagem para e-mail inexistente e senha errada', async () => {
  const senhaErrada = await chamar('POST', '/auth/login', { corpo: { email: 'maria@gastos.com', senha: 'Errada@123' } });
  const emailInexistente = await chamar('POST', '/auth/login', { corpo: { email: 'ninguem@gastos.com', senha: 'Errada@123' } });
  assert.equal(senhaErrada.status, 401);
  assert.equal(emailInexistente.status, 401);
  assert.equal(senhaErrada.corpo.erro, emailInexistente.corpo.erro);
});

test('cadastro: cria usuário comum, ignora "papel" do corpo, guarda hash bcrypt e recusa e-mail repetido', async () => {
  const dados = { nome: 'Ana Teste', email: 'Ana@Teste.com', senha: 'Senha@123', papel: 'admin' };
  const criado = await chamar('POST', '/auth/cadastro', { corpo: dados });
  assert.equal(criado.status, 201);
  assert.equal(criado.corpo.papel, 'usuario', 'quem se cadastra nunca escolhe o papel');
  assert.equal(criado.corpo.email, 'ana@teste.com');
  assert.equal(criado.corpo.senha_hash, undefined);

  const linha = db.prepare('SELECT senha_hash FROM usuarios WHERE email = ?').get('ana@teste.com');
  assert.match(linha.senha_hash, /^\$2[aby]\$/, 'a senha deve estar em hash bcrypt');
  assert.notEqual(linha.senha_hash, dados.senha);

  assert.equal((await chamar('POST', '/auth/cadastro', { corpo: dados })).status, 409);
  assert.equal((await chamar('POST', '/auth/cadastro', { corpo: { ...dados, email: 'b@teste.com', senha: 'curta1' } })).status, 400);
  assert.equal((await chamar('POST', '/auth/cadastro', { corpo: { ...dados, email: 'c@teste.com', senha: 'semnumeroaqui' } })).status, 400);
});

test('rotas protegidas: sem token 401, papel errado 403, token forjado 401', async () => {
  assert.equal((await chamar('GET', '/despesas')).status, 401);
  assert.equal((await chamar('GET', '/admin/usuarios', { token: maria })).status, 403);
  assert.equal((await chamar('GET', '/despesas', { token: admin })).status, 403, 'admin não acessa dados pessoais');
  assert.equal((await chamar('GET', '/admin/usuarios', { token: admin })).status, 200);

  // Token sem assinatura ("alg: none") dizendo que é admin: a verificação com algoritmo fixo deve recusar.
  const parte = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const forjado = `${parte({ alg: 'none', typ: 'JWT' })}.${parte({ sub: '1', papel: 'admin' })}.`;
  assert.equal((await chamar('GET', '/admin/usuarios', { token: forjado })).status, 401);
  assert.equal((await chamar('GET', '/admin/usuarios', { token: `${maria}x` })).status, 401);
});

/* ------------------------------------------------------------------ regra principal */

test('REGRA 1: despesa que ultrapassa o limite da categoria no mês é recusada (409) e não é gravada', async () => {
  const lazer = await idDaCategoria(maria, 'Lazer'); // seed: limite R$ 200,00, gasto R$ 185,00
  const antes = (await chamar('GET', `/despesas?mes=${MES}`, { token: maria })).corpo.length;

  const recusada = await chamar('POST', '/despesas', {
    token: maria,
    corpo: { categoria_id: lazer, descricao: 'Boliche', valor_centavos: 2000, data: `${MES}-10` },
  });
  assert.equal(recusada.status, 409);
  assert.equal(recusada.corpo.codigo, 'LIMITE_EXCEDIDO');
  assert.equal(recusada.corpo.detalhes.disponivel_centavos, 1500);

  const depois = (await chamar('GET', `/despesas?mes=${MES}`, { token: maria })).corpo.length;
  assert.equal(depois, antes, 'a despesa recusada não pode ter sido gravada');
});

test('REGRA 1: gastar exatamente o que resta é permitido; um centavo a mais não', async () => {
  const lazer = await idDaCategoria(maria, 'Lazer');
  const nova = (valor) => chamar('POST', '/despesas', {
    token: maria,
    corpo: { categoria_id: lazer, descricao: 'Boliche', valor_centavos: valor, data: `${MES}-10` },
  });
  assert.equal((await nova(1500)).status, 201);
  assert.equal((await nova(1)).status, 409);
});

test('REGRA 1 também vale ao editar (e a própria despesa não conta duas vezes)', async () => {
  const lista = (await chamar('GET', `/despesas?mes=${MES}`, { token: maria })).corpo;
  const cinema = lista.find((d) => d.descricao === 'Cinema');
  const corpo = { categoria_id: cinema.categoria_id, descricao: 'Cinema', valor_centavos: cinema.valor_centavos, data: cinema.data };

  assert.equal((await chamar('PUT', `/despesas/${cinema.id}`, { token: maria, corpo })).status, 200, 'mesmo valor passa');
  assert.equal((await chamar('PUT', `/despesas/${cinema.id}`, { token: maria, corpo: { ...corpo, valor_centavos: 6001 } })).status, 409);
});

test('REGRA 1 sob concorrência: requisições simultâneas nunca somam mais que o limite', async () => {
  const criada = await chamar('POST', '/categorias', { token: maria, corpo: { nome: 'Concorrência' } });
  assert.equal(criada.status, 201);
  assert.equal((await chamar('PUT', `/categorias/${criada.corpo.id}/limites/${MES}`, { token: maria, corpo: { valor_centavos: 1000 } })).status, 200);

  const tentativas = await Promise.all(Array.from({ length: 6 }, () => chamar('POST', '/despesas', {
    token: maria,
    corpo: { categoria_id: criada.corpo.id, descricao: 'Simultânea', valor_centavos: 300, data: `${MES}-11` },
  })));
  const aceitas = tentativas.filter((t) => t.status === 201).length;
  assert.equal(aceitas, 3, '3 x R$ 3,00 cabem em R$ 10,00; a quarta já não');
  assert.equal(tentativas.filter((t) => t.status === 409).length, 3);
});

test('categoria sem limite no mês não tem restrição', async () => {
  const saude = await idDaCategoria(maria, 'Saúde');
  const r = await chamar('POST', '/despesas', {
    token: maria,
    corpo: { categoria_id: saude, descricao: 'Exame', valor_centavos: 50000, data: `${MES}-12` },
  });
  assert.equal(r.status, 201);
});

test('REGRA 2: o limite não pode ser reduzido abaixo do que já foi gasto no mês', async () => {
  const alimentacao = await idDaCategoria(maria, 'Alimentação'); // gasto R$ 520,00
  const caminho = `/categorias/${alimentacao}/limites/${MES}`;
  const abaixo = await chamar('PUT', caminho, { token: maria, corpo: { valor_centavos: 51999 } });
  assert.equal(abaixo.status, 409);
  assert.equal(abaixo.corpo.codigo, 'LIMITE_ABAIXO_DO_GASTO');
  assert.equal((await chamar('PUT', caminho, { token: maria, corpo: { valor_centavos: 52000 } })).status, 200);
  assert.equal((await chamar('PUT', caminho, { token: maria, corpo: { valor_centavos: 90000 } })).status, 200);
});

test('REGRA 3: categoria com despesas não pode ser excluída; vazia pode', async () => {
  const transporte = await idDaCategoria(maria, 'Transporte');
  assert.equal((await chamar('DELETE', `/categorias/${transporte}`, { token: maria })).status, 409);

  const vazia = await chamar('POST', '/categorias', { token: maria, corpo: { nome: 'Temporária' } });
  assert.equal((await chamar('DELETE', `/categorias/${vazia.corpo.id}`, { token: maria })).status, 204);
  assert.equal((await chamar('POST', '/categorias', { token: maria, corpo: { nome: 'transporte' } })).status, 409, 'nome repetido (sem diferenciar maiúsculas)');
});

/* ------------------------------------------------------------------ IDOR */

test('IDOR: um usuário não lê nem altera dados de outro trocando o id', async () => {
  const deMaria = (await chamar('GET', `/despesas?mes=${MES}`, { token: maria })).corpo[0];
  const categoriaMaria = deMaria.categoria_id;
  const corpo = { categoria_id: categoriaMaria, descricao: 'Invasão', valor_centavos: 100, data: `${MES}-10` };

  const listaJoao = (await chamar('GET', `/despesas?mes=${MES}`, { token: joao })).corpo;
  assert.ok(listaJoao.length > 0 && listaJoao.every((d) => d.id !== deMaria.id), 'a lista de João só tem despesas dele');

  assert.equal((await chamar('PUT', `/despesas/${deMaria.id}`, { token: joao, corpo })).status, 404);
  assert.equal((await chamar('DELETE', `/despesas/${deMaria.id}`, { token: joao })).status, 404);
  assert.equal((await chamar('POST', '/despesas', { token: joao, corpo })).status, 404, 'não lança despesa na categoria alheia');
  assert.equal((await chamar('DELETE', `/categorias/${categoriaMaria}`, { token: joao })).status, 404);
  assert.equal((await chamar('PUT', `/categorias/${categoriaMaria}/limites/${MES}`, { token: joao, corpo: { valor_centavos: 999999 } })).status, 404);

  assert.equal((await chamar('GET', `/despesas?mes=${MES}`, { token: maria })).corpo.some((d) => d.id === deMaria.id), true, 'a despesa de Maria continua lá');
});

/* ------------------------------------------------------------------ validação e injeção */

test('validação: entradas fora de tipo, formato ou faixa recebem 400', async () => {
  const lazer = await idDaCategoria(maria, 'Lazer');
  const valida = { categoria_id: lazer, descricao: 'Teste', valor_centavos: 100, data: `${MES}-10` };
  const enviar = (parcial) => chamar('POST', '/despesas', { token: maria, corpo: { ...valida, ...parcial } });

  for (const parcial of [
    { valor_centavos: -5 }, { valor_centavos: 0 }, { valor_centavos: 10.5 }, { valor_centavos: '100' },
    { valor_centavos: 1e12 }, { data: '2026-02-31' }, { data: '10/12/2026' }, { descricao: '' },
    { descricao: 123 }, { categoria_id: 'abc' }, { categoria_id: '1; DROP TABLE despesas' }, { categoria_id: null },
  ]) {
    assert.equal((await enviar(parcial)).status, 400, `deveria recusar ${JSON.stringify(parcial)}`);
  }
  assert.equal((await chamar('GET', '/despesas?mes=2026-13', { token: maria })).status, 400);
  assert.equal((await chamar('GET', `/despesas?mes=${MES}&mes=2026-01`, { token: maria })).status, 400);
  assert.equal((await chamar('PUT', `/categorias/1/limites/abc`, { token: maria, corpo: { valor_centavos: 100 } })).status, 400);
  assert.equal((await chamar('POST', '/despesas', { token: maria, corpo: [] })).status, 400);

  const malformado = await fetch(`${base}/despesas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${maria}` },
    body: '{"descricao": ',
  });
  assert.equal(malformado.status, 400);
});

test('SQL injection: texto malicioso é gravado como texto e nada é executado', async () => {
  const saude = await idDaCategoria(maria, 'Saúde');
  const ataque = "x'); DROP TABLE despesas; --";
  const r = await chamar('POST', '/despesas', {
    token: maria,
    corpo: { categoria_id: saude, descricao: ataque, valor_centavos: 100, data: `${MES}-13` },
  });
  assert.equal(r.status, 201);
  assert.equal(r.corpo.descricao, ataque);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM despesas').get().n > 0, true, 'a tabela continua existindo');

  // E-mail com espaços já é barrado pela validação (400); um e-mail "válido" com aspas passa na
  // validação e chega ao banco como parâmetro, onde não encontra ninguém (401), sem efeito colateral.
  const comEspacos = await chamar('POST', '/auth/login', { corpo: { email: "' OR '1'='1@x.com", senha: "' OR '1'='1" } });
  assert.equal(comEspacos.status, 400);
  const comAspas = await chamar('POST', '/auth/login', { corpo: { email: "a'--@x.com", senha: "' OR '1'='1" } });
  assert.equal(comAspas.status, 401);
});

/* ------------------------------------------------------------------ leitura, admin e infraestrutura */

test('resumo e área do admin usam JOIN/agregação e não vazam dados sensíveis', async () => {
  const resumo = (await chamar('GET', `/resumo?mes=${MES}`, { token: maria })).corpo;
  const lazer = resumo.categorias.find((c) => c.categoria === 'Lazer');
  assert.equal(lazer.gasto_centavos, 20000);
  assert.equal(lazer.situacao, 'esgotado');
  assert.equal(resumo.categorias.find((c) => c.categoria === 'Saúde').situacao, 'sem_limite');
  assert.equal(resumo.total_gasto_centavos, resumo.categorias.reduce((s, c) => s + c.gasto_centavos, 0));

  const usuarios = (await chamar('GET', '/admin/usuarios', { token: admin })).corpo;
  assert.ok(usuarios.length >= 4);
  assert.ok(usuarios.every((u) => u.senha_hash === undefined && u.total_despesas !== undefined));
  const estatisticas = (await chamar('GET', '/admin/estatisticas', { token: admin })).corpo;
  assert.ok(estatisticas.total_despesas > 0 && Array.isArray(estatisticas.por_categoria));
});

test('infraestrutura: front servido com cabeçalhos do helmet; rota inexistente devolve 404 em JSON', async () => {
  const pagina = await fetch(`${base}/`);
  assert.equal(pagina.status, 200);
  assert.match(pagina.headers.get('content-type'), /text\/html/);
  assert.ok(pagina.headers.get('content-security-policy'));
  assert.equal(pagina.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(pagina.headers.get('x-powered-by'), null);

  const inexistente = await chamar('GET', '/nao-existe');
  assert.equal(inexistente.status, 404);
  assert.equal(inexistente.corpo.codigo, 'NAO_ENCONTRADO');
});
