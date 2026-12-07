/**
 * despesas.service.js — Camada de serviço: despesas e a REGRA PRINCIPAL do sistema.
 *
 * REGRA PRINCIPAL: uma despesa não pode fazer a categoria ultrapassar o limite do mês.
 * Ela é verificada aqui, no servidor, a cada criação e a cada edição. A tela
 * apenas mostra o resultado; mesmo chamando a API direto (sem a tela), a regra vale.
 */
const categoriasData = require('../data/categorias.data');
const despesasData = require('../data/despesas.data');
const limitesData = require('../data/limites.data');
const { emTransacao } = require('../data/transacao');
const v = require('../validation/validadores');
const { ErroDeRegra, ErroNaoEncontrado } = require('../errors/erros');
const { formatarReais, mesAtual } = require('./utilitarios');

/**
 * Valida o corpo de criação/edição e devolve os campos já normalizados.
 * Só lemos os campos esperados (o resto do corpo é ignorado) e `usuario_id`
 * nunca vem do corpo: vem do token.
 *
 * @param {object} corpo req.body
 * @returns {{categoriaId: number, descricao: string, valorCentavos: number, data: string}}
 * @throws {ErroValidacao}
 */
function validarCorpo(corpo) {
  v.exigirObjeto(corpo);
  return {
    categoriaId: v.id(corpo.categoria_id, 'categoria_id'),
    descricao: v.texto(corpo.descricao, 'descricao', { min: 2, max: 120 }),
    valorCentavos: v.centavos(corpo.valor_centavos),
    data: v.data(corpo.data),
  };
}

/**
 * REGRA DE NEGÓCIO 1 — despesa não ultrapassa o limite da categoria no mês.
 *
 * Soma o que a categoria já gastou no mês da despesa e recusa se (gasto + novo valor)
 * passar do limite. Precisa rodar DENTRO de `emTransacao`, junto com a gravação:
 * verificar num passo e gravar em outro deixaria passar duas requisições simultâneas
 * que, somadas, estourariam o limite (cada uma veria o saldo "ainda livre").
 *
 * Decisão de projeto: categoria SEM limite definido no mês não tem restrição.
 *
 * @param {{categoriaId: number, nomeCategoria: string, data: string, valorCentavos: number, ignorarDespesaId?: number}} p
 *   `ignorarDespesaId`: na edição, a própria despesa não conta como "gasto já feito".
 * @returns {void}
 * @throws {ErroDeRegra} 409 (LIMITE_EXCEDIDO) se a despesa estourar o limite
 */
function garantirLimite({ categoriaId, nomeCategoria, data, valorCentavos, ignorarDespesaId = 0 }) {
  const mes = data.slice(0, 7); // 'AAAA-MM' extraído da data (já validada)
  const limite = limitesData.buscarValor(categoriaId, mes);
  if (limite === null) return;

  const jaGasto = despesasData.somarGastoDoMes(categoriaId, mes, ignorarDespesaId);
  if (jaGasto + valorCentavos > limite) {
    const disponivel = Math.max(limite - jaGasto, 0);
    throw new ErroDeRegra(
      `Limite de "${nomeCategoria}" em ${mes} excedido: limite ${formatarReais(limite)}, ` +
        `já gasto ${formatarReais(jaGasto)}, disponível ${formatarReais(disponivel)}.`,
      'LIMITE_EXCEDIDO',
      { limite_centavos: limite, gasto_centavos: jaGasto, disponivel_centavos: disponivel }
    );
  }
}

/**
 * Busca a categoria exigindo que seja do usuário.
 * SEGURANÇA (IDOR): sem isso, alguém poderia lançar despesa na categoria de outra pessoa.
 *
 * @param {number} categoriaId
 * @param {number} usuarioId
 * @returns {{id: number, nome: string}}
 * @throws {ErroNaoEncontrado} 404
 */
function categoriaDoUsuario(categoriaId, usuarioId) {
  const categoria = categoriasData.buscarDoUsuario(categoriaId, usuarioId);
  if (!categoria) throw new ErroNaoEncontrado('Categoria não encontrada.');
  return categoria;
}

/**
 * Lista as despesas do usuário em um mês.
 *
 * @param {number} usuarioId id vindo do token
 * @param {unknown} mesBruto query `?mes=AAAA-MM`; se ausente, usa o mês atual
 * @returns {object[]}
 * @throws {ErroValidacao} 400 se o mês for inválido
 */
function listar(usuarioId, mesBruto) {
  const mes = mesBruto === undefined ? mesAtual() : v.mes(mesBruto);
  return despesasData.listarDoMes(usuarioId, mes);
}

/**
 * Registra uma despesa, respeitando o limite da categoria no mês.
 *
 * @param {number} usuarioId id vindo do token
 * @param {object} corpo req.body: { categoria_id, descricao, valor_centavos, data }
 * @returns {object} a despesa criada
 * @throws {ErroValidacao} 400 se algum campo for inválido
 * @throws {ErroNaoEncontrado} 404 se a categoria não existe ou é de outro usuário
 * @throws {ErroDeRegra} 409 se a despesa estourar o limite do mês
 */
function criar(usuarioId, corpo) {
  const dados = validarCorpo(corpo);
  return emTransacao(() => {
    const categoria = categoriaDoUsuario(dados.categoriaId, usuarioId);
    garantirLimite({ ...dados, nomeCategoria: categoria.nome });
    const id = despesasData.inserir({ usuarioId, ...dados });
    return despesasData.buscarDoUsuario(id, usuarioId);
  });
}

/**
 * Edita uma despesa. A regra do limite vale de novo: trocar valor, data ou
 * categoria poderia estourar o limite de destino, então é revalidada.
 *
 * @param {number} usuarioId id vindo do token
 * @param {string} idBruto id da URL
 * @param {object} corpo req.body (mesmos campos de `criar`)
 * @returns {object} a despesa atualizada
 * @throws {ErroValidacao} 400
 * @throws {ErroNaoEncontrado} 404 se a despesa ou a categoria não existem ou são de outro usuário
 * @throws {ErroDeRegra} 409 se a alteração estourar o limite
 */
function atualizar(usuarioId, idBruto, corpo) {
  const id = v.id(idBruto, 'id');
  const dados = validarCorpo(corpo);
  return emTransacao(() => {
    if (!despesasData.buscarDoUsuario(id, usuarioId)) throw new ErroNaoEncontrado('Despesa não encontrada.');
    const categoria = categoriaDoUsuario(dados.categoriaId, usuarioId);
    garantirLimite({ ...dados, nomeCategoria: categoria.nome, ignorarDespesaId: id });
    despesasData.atualizar(id, usuarioId, dados);
    return despesasData.buscarDoUsuario(id, usuarioId);
  });
}

/**
 * Exclui uma despesa do usuário (libera saldo no limite do mês).
 *
 * @param {number} usuarioId id vindo do token
 * @param {string} idBruto id da URL
 * @returns {void}
 * @throws {ErroValidacao} 400
 * @throws {ErroNaoEncontrado} 404 se não existe ou é de outro usuário
 */
function excluir(usuarioId, idBruto) {
  const id = v.id(idBruto, 'id');
  // O DELETE já filtra por usuario_id: despesa alheia resulta em 0 linhas afetadas => 404.
  if (!despesasData.excluir(id, usuarioId)) throw new ErroNaoEncontrado('Despesa não encontrada.');
}

module.exports = { listar, criar, atualizar, excluir };
