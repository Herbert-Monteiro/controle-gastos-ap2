/**
 * app.js — Front end (JavaScript: DOM, eventos e fetch).
 *
 * Fluxo: login -> token na sessionStorage -> toda chamada à API leva
 * "Authorization: Bearer <token>". A tela mostrada depende do papel (usuario/admin).
 *
 * Regras de segurança deste arquivo:
 *  - Dado vindo da API SÓ entra na página por textContent / nós de texto, NUNCA por innerHTML.
 *    Uma descrição como <img onerror=...> aparece como texto, sem executar.
 *  - Formulários são protegidos contra clique duplo (protegerEnvio).
 *  - A validação daqui é conforto; quem garante os dados e a regra do limite é o servidor.
 */
'use strict';

/* ------------------------------------------------------------------ estado */

const CHAVE_SESSAO = 'controleGastos.sessao';
const sessao = { token: null, usuario: null };
const estado = { mes: mesAtualLocal(), editandoId: null };

const $ = (seletor) => document.querySelector(seletor);

/* ------------------------------------------------------------------ utilitários */

/** @returns {string} mês atual do navegador, AAAA-MM */
function mesAtualLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** @returns {string} data de hoje do navegador, AAAA-MM-DD */
function hojeLocal() {
  const d = new Date();
  return `${mesAtualLocal()}-${String(d.getDate()).padStart(2, '0')}`;
}

const formatadorMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** @param {number} centavos @returns {string} ex.: 'R$ 25,90' */
const reais = (centavos) => formatadorMoeda.format(centavos / 100);

/** @param {string} iso 'AAAA-MM-DD' @returns {string} 'DD/MM/AAAA' (sem Date: evita erro de fuso horário) */
function formatarData(iso) {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/**
 * Converte o texto digitado ("25,90", "1.234,5", "25.9") em centavos inteiros.
 * Trabalha com o TEXTO, sem multiplicar números decimais, para não herdar erros de ponto flutuante.
 *
 * @param {string} texto
 * @returns {number} centavos
 * @throws {Error} se não for um valor válido maior que zero
 */
function reaisParaCentavos(texto) {
  let limpo = texto.trim().replace(/^R\$\s*/, '').replace(/\s/g, '');
  limpo = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const partes = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(limpo);
  if (!partes) throw new Error('Informe um valor válido, como 25,90.');
  const centavos = Number(partes[1]) * 100 + Number((partes[2] || '').padEnd(2, '0'));
  if (centavos <= 0) throw new Error('O valor deve ser maior que zero.');
  return centavos;
}

/** @param {number} centavos @returns {string} '25,90' (para preencher o campo ao editar) */
function centavosParaTexto(centavos) {
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, '0')}`;
}

/**
 * Cria um elemento. Um único filho de texto vai por `textContent`; vários filhos
 * (nós ou textos) são anexados como nós de texto, que também nunca interpretam HTML.
 *
 * @param {string} tag
 * @param {Object<string, string|Function>} [atributos] 'classe' vira className; 'onclick' etc. viram eventos
 * @param {...(Node|string|number)} filhos
 * @returns {HTMLElement}
 */
function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos)) {
    if (chave === 'classe') no.className = valor;
    else if (chave.startsWith('on')) no.addEventListener(chave.slice(2), valor);
    else no.setAttribute(chave, valor);
  }
  if (filhos.length === 1 && !(filhos[0] instanceof Node)) {
    no.textContent = String(filhos[0]); // SEGURANÇA: textContent, nunca innerHTML com dado externo
  } else {
    for (const f of filhos) no.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return no;
}

/* ------------------------------------------------------------------ avisos e estados de tela */

let temporizadorAviso = null;

/**
 * Mostra uma mensagem rápida no topo.
 * @param {string} mensagem
 * @param {'ok'|'erro'} [tipo]
 */
function mostrarAviso(mensagem, tipo = 'ok') {
  const aviso = $('#aviso');
  aviso.textContent = mensagem;
  aviso.className = tipo === 'erro' ? 'aviso erro' : 'aviso';
  aviso.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, 8000);
}

/** Mostra a mensagem de uma falha, a menos que ela já tenha sido tratada (ex.: sessão expirada). */
function mostrarFalha(erro) {
  if (!erro.silencioso) mostrarAviso(erro.message, 'erro');
}

/**
 * Os QUATRO ESTADOS de toda região que busca dados: carregando, vazio, erro e sucesso.
 * Cada região tem os quatro elementos no HTML; aqui só alternamos qual aparece.
 *
 * @param {HTMLElement} regiao
 * @param {'carregando'|'vazio'|'erro'|'sucesso'} nome
 * @param {string} [mensagem] texto do estado de erro
 */
function definirEstado(regiao, nome, mensagem = '') {
  regiao.querySelector('.estado-carregando').hidden = nome !== 'carregando';
  regiao.querySelector('.estado-vazio').hidden = nome !== 'vazio';
  const erro = regiao.querySelector('.estado-erro');
  erro.hidden = nome !== 'erro';
  erro.textContent = nome === 'erro' ? mensagem : '';
  regiao.querySelector('.conteudo').hidden = nome !== 'sucesso';
}

/**
 * Proteção contra clique duplo: enquanto a requisição está em andamento, o botão
 * fica desabilitado e novos envios (clique, Enter) são ignorados. Sem isso, dois cliques
 * rápidos criariam duas despesas iguais.
 *
 * @param {HTMLFormElement} formulario
 * @param {() => Promise<void>} aoEnviar
 */
function protegerEnvio(formulario, aoEnviar) {
  let enviando = false;
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (enviando) return;
    enviando = true;
    const botao = formulario.querySelector('button[type="submit"]');
    botao.disabled = true;
    try {
      await aoEnviar();
    } catch (erro) {
      mostrarFalha(erro);
    } finally {
      enviando = false;
      botao.disabled = false;
    }
  });
}

/* ------------------------------------------------------------------ acesso à API */

class ErroApi extends Error {
  constructor(mensagem, status, codigo, detalhes, silencioso = false) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
    this.silencioso = silencioso;
  }
}

/**
 * Chama a API com fetch, anexando o token, e devolve o JSON.
 * Erros da API (400, 401, 403, 404, 409, 429...) viram ErroApi com a mensagem enviada pelo servidor,
 * que as telas exibem ao usuário.
 *
 * @param {'GET'|'POST'|'PUT'|'DELETE'} metodo
 * @param {string} caminho ex.: '/despesas?mes=2026-12'
 * @param {object} [corpo]
 * @returns {Promise<any>} JSON da resposta (null em 204)
 * @throws {ErroApi}
 */
async function api(metodo, caminho, corpo) {
  const opcoes = { method: metodo, headers: {} };
  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }
  if (sessao.token) opcoes.headers.Authorization = `Bearer ${sessao.token}`;

  let resposta;
  try {
    resposta = await fetch(caminho, opcoes);
  } catch {
    throw new ErroApi('Não foi possível falar com o servidor. Confira se ele está rodando.', 0);
  }
  if (resposta.status === 204) return null;

  let dados = null;
  try { dados = await resposta.json(); } catch { /* resposta sem JSON */ }

  if (!resposta.ok) {
    const mensagem = (dados && dados.erro) || `Erro ${resposta.status} ao falar com o servidor.`;
    if (resposta.status === 401 && sessao.token) {
      // Token expirado/inválido: volta para o login em vez de deixar a tela quebrada.
      encerrarSessao('Sua sessão expirou. Entre novamente.');
      throw new ErroApi(mensagem, 401, dados && dados.codigo, undefined, true);
    }
    throw new ErroApi(mensagem, resposta.status, dados && dados.codigo, dados && dados.detalhes);
  }
  return dados;
}

/* ------------------------------------------------------------------ sessão */

/**
 * sessionStorage (e não localStorage): o token some ao fechar a aba, reduzindo o estrago se o
 * computador for compartilhado. Cada acesso ao storage vai em try/catch porque ele pode estar bloqueado.
 */
function guardarSessao() {
  try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao)); } catch { /* sem storage: segue só em memória */ }
}

function recuperarSessao() {
  try {
    const salva = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || 'null');
    if (salva && salva.token && salva.usuario) {
      sessao.token = salva.token;
      sessao.usuario = salva.usuario;
    }
  } catch { /* storage indisponível ou conteúdo inválido: começa deslogado */ }
}

/** Limpa a sessão e volta para a tela de acesso. @param {string} [mensagem] */
function encerrarSessao(mensagem) {
  sessao.token = null;
  sessao.usuario = null;
  try { sessionStorage.removeItem(CHAVE_SESSAO); } catch { /* ignorado */ }
  estado.editandoId = null;
  mostrarTela();
  if (mensagem) mostrarAviso(mensagem, 'erro');
}

/** Mostra a tela certa para o estado atual (acesso, usuário ou admin). */
function mostrarTela() {
  const logado = Boolean(sessao.token);
  const papel = logado ? sessao.usuario.papel : null;
  $('#tela-acesso').hidden = logado;
  $('#tela-usuario').hidden = papel !== 'usuario';
  $('#tela-admin').hidden = papel !== 'admin';
  $('#sessao').hidden = !logado;
  $('#sessao-nome').textContent = logado ? `${sessao.usuario.nome} (${papel})` : '';

  if (papel === 'usuario') {
    $('#filtro-mes').value = estado.mes;
    reiniciarFormularioDespesa();
    atualizarPainel();
  } else if (papel === 'admin') {
    carregarAdmin();
  }
}

/** Faz login, guarda o token e abre a tela correspondente ao papel. */
async function entrar(email, senha) {
  const resposta = await api('POST', '/auth/login', { email, senha });
  sessao.token = resposta.token;
  sessao.usuario = resposta.usuario;
  guardarSessao();
  mostrarTela();
}

/* ------------------------------------------------------------------ tela do usuário: resumo */

function atualizarPainel() {
  carregarResumo();
  carregarDespesas();
}

/** Busca categorias + resumo do mês e desenha os medidores (estados: carregando/vazio/erro/sucesso). */
async function carregarResumo() {
  const regiao = $('#regiao-resumo');
  definirEstado(regiao, 'carregando');
  try {
    const [categorias, resumo] = await Promise.all([
      api('GET', '/categorias'),
      api('GET', `/resumo?mes=${encodeURIComponent(estado.mes)}`),
    ]);
    preencherSelects(categorias);
    if (categorias.length === 0) return definirEstado(regiao, 'vazio');
    desenharResumo(regiao.querySelector('.conteudo'), resumo);
    definirEstado(regiao, 'sucesso');
  } catch (erro) {
    if (!erro.silencioso) definirEstado(regiao, 'erro', erro.message);
  }
}

/** Mantém os dois <select> de categoria iguais, preservando a escolha atual quando possível. */
function preencherSelects(categorias) {
  for (const select of [$('#despesa-categoria'), $('#limite-categoria')]) {
    const anterior = select.value;
    select.replaceChildren(...categorias.map((c) => el('option', { value: String(c.id) }, c.nome)));
    if (categorias.some((c) => String(c.id) === anterior)) select.value = anterior;
  }
}

/**
 * @param {HTMLElement} destino
 * @param {{total_gasto_centavos: number, total_limites_centavos: number, categorias: object[]}} resumo
 */
function desenharResumo(destino, resumo) {
  const rotulos = { sem_limite: 'Sem limite definido neste mês', ok: '', atencao: 'Perto do limite', esgotado: 'Limite esgotado' };
  const lista = el('ul', { classe: 'categorias' });

  for (const c of resumo.categorias) {
    const valores = c.limite_centavos === null
      ? `${reais(c.gasto_centavos)} gastos`
      : `${reais(c.gasto_centavos)} de ${reais(c.limite_centavos)}`;

    const itemFilhos = [el('div', { classe: 'cat-linha' }, el('span', { classe: 'cat-nome' }, c.categoria), el('span', { classe: 'cat-valores' }, valores))];

    if (c.limite_centavos !== null) {
      const preenchimento = el('div', { classe: 'preenchimento' });
      preenchimento.style.width = `${c.percentual_usado}%`;
      itemFilhos.push(el('div', {
        classe: 'medidor', role: 'progressbar', 'aria-label': `Uso do limite de ${c.categoria}`,
        'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(c.percentual_usado),
      }, preenchimento));
    }

    const detalhe = c.limite_centavos === null
      ? rotulos.sem_limite
      : [`Disponível ${reais(c.disponivel_centavos)}`, rotulos[c.situacao]].filter(Boolean).join(' — ');
    const excluir = el('button', { type: 'button', classe: 'perigo', onclick: (ev) => excluirCategoria(c, ev.currentTarget) }, 'Excluir categoria');
    itemFilhos.push(el('div', { classe: 'cat-rodape' }, el('span', {}, detalhe), excluir));

    lista.append(el('li', { classe: `situacao-${c.situacao}` }, ...itemFilhos));
  }

  const total = el('p', { classe: 'total' }, reais(resumo.total_gasto_centavos),
    el('small', {}, `gasto em ${resumo.mes}; soma dos limites definidos: ${reais(resumo.total_limites_centavos)}`));
  destino.replaceChildren(total, lista);
}

async function excluirCategoria(categoria, botao) {
  if (!window.confirm(`Excluir a categoria "${categoria.categoria}"?`)) return;
  botao.disabled = true; // evita clique duplo
  try {
    await api('DELETE', `/categorias/${categoria.categoria_id}`);
    mostrarAviso('Categoria excluída.');
    atualizarPainel();
  } catch (erro) {
    mostrarFalha(erro); // ex.: 409 "categoria tem despesas"
    botao.disabled = false;
  }
}

/* ------------------------------------------------------------------ tela do usuário: despesas */

async function carregarDespesas() {
  const regiao = $('#regiao-despesas');
  definirEstado(regiao, 'carregando');
  try {
    const despesas = await api('GET', `/despesas?mes=${encodeURIComponent(estado.mes)}`);
    if (despesas.length === 0) return definirEstado(regiao, 'vazio');
    desenharDespesas(regiao.querySelector('.conteudo'), despesas);
    definirEstado(regiao, 'sucesso');
  } catch (erro) {
    if (!erro.silencioso) definirEstado(regiao, 'erro', erro.message);
  }
}

/** @param {HTMLElement} destino @param {object[]} despesas */
function desenharDespesas(destino, despesas) {
  const cabecalho = el('tr', {}, ...['Data', 'Descrição', 'Categoria'].map((t) => el('th', {}, t)),
    el('th', { classe: 'num' }, 'Valor'), el('th', {}, 'Ações'));
  const linhas = despesas.map((d) => el('tr', {},
    el('td', {}, formatarData(d.data)),
    el('td', {}, d.descricao),
    el('td', {}, d.categoria),
    el('td', { classe: 'num' }, reais(d.valor_centavos)),
    el('td', {}, el('div', { classe: 'acoes-linha' },
      el('button', { type: 'button', classe: 'secundario', onclick: () => iniciarEdicao(d) }, 'Editar'),
      el('button', { type: 'button', classe: 'perigo', onclick: (ev) => excluirDespesa(d, ev.currentTarget) }, 'Excluir')))));
  destino.replaceChildren(el('table', {}, el('thead', {}, cabecalho), el('tbody', {}, ...linhas)));
}

async function excluirDespesa(despesa, botao) {
  if (!window.confirm(`Excluir "${despesa.descricao}"?`)) return;
  botao.disabled = true;
  try {
    await api('DELETE', `/despesas/${despesa.id}`);
    mostrarAviso('Despesa excluída.');
    if (estado.editandoId === despesa.id) reiniciarFormularioDespesa();
    atualizarPainel();
  } catch (erro) {
    mostrarFalha(erro);
    botao.disabled = false;
  }
}

/** Volta o formulário de despesa ao modo "nova despesa". */
function reiniciarFormularioDespesa() {
  estado.editandoId = null;
  $('#form-despesa').reset();
  $('#despesa-data').value = hojeLocal().startsWith(estado.mes) ? hojeLocal() : `${estado.mes}-01`;
  $('#titulo-form-despesa').textContent = 'Nova despesa';
  $('#btn-despesa').textContent = 'Registrar despesa';
  $('#btn-cancelar-edicao').hidden = true;
}

/** Carrega uma despesa no formulário para edição (o envio faz PUT). */
function iniciarEdicao(despesa) {
  estado.editandoId = despesa.id;
  $('#despesa-categoria').value = String(despesa.categoria_id);
  $('#despesa-descricao').value = despesa.descricao;
  $('#despesa-valor').value = centavosParaTexto(despesa.valor_centavos);
  $('#despesa-data').value = despesa.data;
  $('#titulo-form-despesa').textContent = 'Editar despesa';
  $('#btn-despesa').textContent = 'Salvar alteração';
  $('#btn-cancelar-edicao').hidden = false;
  $('#form-despesa').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ------------------------------------------------------------------ tela do admin */

async function carregarAdmin() {
  const regiaoEstat = $('#regiao-admin-estatisticas');
  const regiaoUsuarios = $('#regiao-admin-usuarios');
  definirEstado(regiaoEstat, 'carregando');
  definirEstado(regiaoUsuarios, 'carregando');

  try {
    const e = await api('GET', '/admin/estatisticas');
    if (e.total_usuarios === 0) {
      definirEstado(regiaoEstat, 'vazio');
    } else {
      const resumo = el('p', { classe: 'resumo-admin' },
        `${e.total_usuarios} usuários, ${e.total_despesas} despesas, ${reais(e.total_gasto_centavos)} no total.`);
      const tabela = tabelaSimples(['Categoria', 'Despesas', 'Total gasto'],
        e.por_categoria.map((c) => [c.categoria, c.total_despesas, reais(c.total_gasto_centavos)]), [1, 2]);
      regiaoEstat.querySelector('.conteudo').replaceChildren(resumo, tabela);
      definirEstado(regiaoEstat, 'sucesso');
    }
  } catch (erro) {
    if (!erro.silencioso) definirEstado(regiaoEstat, 'erro', erro.message);
  }

  try {
    const usuarios = await api('GET', '/admin/usuarios');
    if (usuarios.length === 0) return definirEstado(regiaoUsuarios, 'vazio');
    regiaoUsuarios.querySelector('.conteudo').replaceChildren(tabelaSimples(
      ['Nome', 'E-mail', 'Papel', 'Despesas', 'Total gasto'],
      usuarios.map((u) => [u.nome, u.email, u.papel, u.total_despesas, reais(u.total_gasto_centavos)]), [3, 4]));
    definirEstado(regiaoUsuarios, 'sucesso');
  } catch (erro) {
    if (!erro.silencioso) definirEstado(regiaoUsuarios, 'erro', erro.message);
  }
}

/**
 * @param {string[]} colunas
 * @param {Array<Array<string|number>>} linhas
 * @param {number[]} colunasNumericas índices alinhados à direita
 * @returns {HTMLTableElement}
 */
function tabelaSimples(colunas, linhas, colunasNumericas = []) {
  const classe = (i) => (colunasNumericas.includes(i) ? 'num' : '');
  return el('table', {},
    el('thead', {}, el('tr', {}, ...colunas.map((t, i) => el('th', { classe: classe(i) }, t)))),
    el('tbody', {}, ...linhas.map((l) => el('tr', {}, ...l.map((v, i) => el('td', { classe: classe(i) }, v))))));
}

/* ------------------------------------------------------------------ eventos */

protegerEnvio($('#form-login'), async () => {
  const email = $('#login-email').value.trim();
  const senha = $('#login-senha').value;
  if (!email || !senha) throw new Error('Informe e-mail e senha.');
  await entrar(email, senha);
  $('#form-login').reset();
});

protegerEnvio($('#form-cadastro'), async () => {
  const nome = $('#cad-nome').value.trim();
  const email = $('#cad-email').value.trim();
  const senha = $('#cad-senha').value;
  if (!nome || !email || !senha) throw new Error('Preencha nome, e-mail e senha.');
  await api('POST', '/auth/cadastro', { nome, email, senha });
  await entrar(email, senha);
  $('#form-cadastro').reset();
  mostrarAviso('Conta criada. Comece criando uma categoria.');
});

protegerEnvio($('#form-categoria'), async () => {
  const nome = $('#categoria-nome').value.trim();
  if (nome.length < 2) throw new Error('O nome da categoria precisa de ao menos 2 caracteres.');
  await api('POST', '/categorias', { nome });
  $('#form-categoria').reset();
  mostrarAviso('Categoria criada.');
  atualizarPainel();
});

protegerEnvio($('#form-limite'), async () => {
  const categoriaId = $('#limite-categoria').value;
  if (!categoriaId) throw new Error('Crie uma categoria antes de definir o limite.');
  const valor_centavos = reaisParaCentavos($('#limite-valor').value);
  await api('PUT', `/categorias/${categoriaId}/limites/${encodeURIComponent(estado.mes)}`, { valor_centavos });
  $('#form-limite').reset();
  mostrarAviso(`Limite de ${estado.mes} salvo.`);
  atualizarPainel();
});

protegerEnvio($('#form-despesa'), async () => {
  const categoriaId = $('#despesa-categoria').value;
  if (!categoriaId) throw new Error('Crie uma categoria antes de registrar despesas.');
  const corpo = {
    categoria_id: Number(categoriaId),
    descricao: $('#despesa-descricao').value.trim(),
    valor_centavos: reaisParaCentavos($('#despesa-valor').value),
    data: $('#despesa-data').value,
  };
  if (!corpo.descricao || !corpo.data) throw new Error('Preencha a descrição e a data.');

  // O servidor decide: se a despesa estourar o limite do mês, ele responde 409 e a mensagem aparece no aviso.
  const editando = estado.editandoId;
  await (editando ? api('PUT', `/despesas/${editando}`, corpo) : api('POST', '/despesas', corpo));
  mostrarAviso(editando ? 'Despesa atualizada.' : 'Despesa registrada.');

  // Se a data caiu em outro mês, acompanha o mês da despesa para ela aparecer na lista.
  estado.mes = corpo.data.slice(0, 7);
  $('#filtro-mes').value = estado.mes;
  reiniciarFormularioDespesa();
  atualizarPainel();
});

$('#btn-cancelar-edicao').addEventListener('click', reiniciarFormularioDespesa);

$('#filtro-mes').addEventListener('change', (ev) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ev.target.value)) {
    mostrarAviso('Informe o mês no formato AAAA-MM.', 'erro');
    return;
  }
  estado.mes = ev.target.value;
  reiniciarFormularioDespesa();
  atualizarPainel();
});

$('#btn-sair').addEventListener('click', () => encerrarSessao());

/* ------------------------------------------------------------------ início */

recuperarSessao();
mostrarTela();
