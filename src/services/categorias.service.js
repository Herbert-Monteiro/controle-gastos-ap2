/**
 * categorias.service.js — Camada de serviço: categorias de gasto do usuário.
 */
const categoriasData = require('../data/categorias.data');
const { emTransacao } = require('../data/transacao');
const v = require('../validation/validadores');
const { ErroDeRegra, ErroNaoEncontrado } = require('../errors/erros');

/**
 * @param {number} usuarioId id vindo do token
 * @returns {{id: number, nome: string}[]}
 */
function listar(usuarioId) {
  return categoriasData.listarDoUsuario(usuarioId);
}

/**
 * Cria uma categoria para o usuário autenticado.
 *
 * @param {number} usuarioId id vindo do token (nunca do corpo)
 * @param {object} corpo req.body: { nome }
 * @returns {{id: number, nome: string}}
 * @throws {ErroValidacao} 400 se o nome for inválido
 * @throws {ErroDeRegra} 409 se o usuário já tem categoria com esse nome
 */
function criar(usuarioId, corpo) {
  v.exigirObjeto(corpo);
  const nome = v.texto(corpo.nome, 'nome', { min: 2, max: 40 });
  try {
    return categoriasData.criar(usuarioId, nome);
  } catch (erro) {
    // UNIQUE (usuario_id, nome) no banco é quem garante, mesmo com requisições simultâneas.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroDeRegra('Você já tem uma categoria com esse nome.', 'CATEGORIA_DUPLICADA');
    }
    throw erro;
  }
}

/**
 * Exclui uma categoria do usuário.
 *
 * REGRA DE NEGÓCIO 3: categoria que ainda tem despesas não pode ser excluída,
 * senão as despesas ficariam sem categoria (e sem limite que as controle).
 * O banco também recusa (FOREIGN KEY ... ON DELETE RESTRICT) como rede de segurança.
 *
 * @param {number} usuarioId id vindo do token
 * @param {string} idBruto id da URL (ainda não validado)
 * @returns {void}
 * @throws {ErroValidacao} 400 se o id for inválido
 * @throws {ErroNaoEncontrado} 404 se não existe ou pertence a outro usuário
 * @throws {ErroDeRegra} 409 se a categoria ainda tem despesas
 */
function excluir(usuarioId, idBruto) {
  const id = v.id(idBruto, 'id');
  emTransacao(() => {
    // Checar o dono aqui impede apagar categoria alheia só trocando o id na URL (IDOR).
    if (!categoriasData.buscarDoUsuario(id, usuarioId)) throw new ErroNaoEncontrado('Categoria não encontrada.');
    if (categoriasData.contarDespesas(id) > 0) {
      throw new ErroDeRegra('Esta categoria tem despesas e não pode ser excluída.', 'CATEGORIA_EM_USO');
    }
    categoriasData.excluir(id, usuarioId);
  });
}

module.exports = { listar, criar, excluir };
