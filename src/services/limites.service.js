/**
 * limites.service.js — Camada de serviço: limite mensal de cada categoria.
 */
const categoriasData = require('../data/categorias.data');
const despesasData = require('../data/despesas.data');
const limitesData = require('../data/limites.data');
const { emTransacao } = require('../data/transacao');
const v = require('../validation/validadores');
const { ErroDeRegra, ErroNaoEncontrado } = require('../errors/erros');
const { formatarReais } = require('./utilitarios');

/**
 * Define (ou altera) o limite de uma categoria em um mês.
 *
 * REGRA DE NEGÓCIO 2: o limite não pode ficar abaixo do que a categoria já gastou no mês.
 * Sem isso, reduzir o limite deixaria a categoria "estourada" de forma retroativa e a
 * regra principal (despesa não ultrapassa o limite) deixaria de valer. Manter essa regra
 * garante que, sempre que existe limite, gasto <= limite.
 * A leitura do gasto e a gravação do limite ficam na mesma transação.
 *
 * @param {number} usuarioId id vindo do token
 * @param {string} categoriaIdBruto id da URL
 * @param {string} mesBruto mês da URL (AAAA-MM)
 * @param {object} corpo req.body: { valor_centavos }
 * @returns {{categoria_id: number, categoria: string, mes: string, valor_centavos: number}}
 * @throws {ErroValidacao} 400 se id, mês ou valor forem inválidos
 * @throws {ErroNaoEncontrado} 404 se a categoria não existe ou é de outro usuário
 * @throws {ErroDeRegra} 409 se o novo limite for menor que o já gasto no mês
 */
function definir(usuarioId, categoriaIdBruto, mesBruto, corpo) {
  const categoriaId = v.id(categoriaIdBruto, 'categoriaId');
  const mes = v.mes(mesBruto);
  v.exigirObjeto(corpo);
  const valorCentavos = v.centavos(corpo.valor_centavos);

  return emTransacao(() => {
    // SEGURANÇA (IDOR): só mexe no limite de categoria que pertence a quem fez a requisição.
    const categoria = categoriasData.buscarDoUsuario(categoriaId, usuarioId);
    if (!categoria) throw new ErroNaoEncontrado('Categoria não encontrada.');

    const jaGasto = despesasData.somarGastoDoMes(categoriaId, mes);
    if (valorCentavos < jaGasto) {
      throw new ErroDeRegra(
        `Em ${mes}, "${categoria.nome}" já gastou ${formatarReais(jaGasto)}; o limite não pode ser menor que isso.`,
        'LIMITE_ABAIXO_DO_GASTO',
        { gasto_centavos: jaGasto, limite_pedido_centavos: valorCentavos }
      );
    }

    limitesData.gravar(categoriaId, mes, valorCentavos);
    return { categoria_id: categoriaId, categoria: categoria.nome, mes, valor_centavos: valorCentavos };
  });
}

module.exports = { definir };
