/**
 * seed.js — Camada de dados: popula o banco com dados de demonstração.
 * Uso: `npm run seed`. APAGA os dados existentes e recria os usuários de teste,
 * então pode ser executado quantas vezes quiser para voltar ao estado inicial.
 *
 * Todos os INSERTs usam parâmetros (`?`), como no resto da camada de dados.
 */
const bcrypt = require('bcryptjs');
const db = require('./conexao');
const { mesAtual } = require('../services/utilitarios');

/** Usuários de teste: um por papel (e um segundo 'usuario' para demonstrar o isolamento/IDOR). */
const USUARIOS = [
  { nome: 'Administrador', email: 'admin@gastos.com', senha: 'Admin@123', papel: 'admin' },
  { nome: 'Maria Souza', email: 'maria@gastos.com', senha: 'Maria@123', papel: 'usuario' },
  { nome: 'João Lima', email: 'joao@gastos.com', senha: 'Joao@1234', papel: 'usuario' },
];

/** @returns {string} mês anterior ao atual em AAAA-MM */
function mesAnterior() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Recria os dados de demonstração.
 *
 * Os valores do mês atual deixam "Lazer" quase no limite (R$ 185 de R$ 200):
 * lançar uma despesa de R$ 20 nessa categoria é recusado com 409, e uma de R$ 15 passa.
 *
 * @returns {void}
 */
function executarSeed() {
  const hoje = mesAtual();
  const passado = mesAnterior();

  const apagarTudo = ['despesas', 'limites', 'categorias', 'usuarios'];
  const novoUsuario = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)');
  const novaCategoria = db.prepare('INSERT INTO categorias (usuario_id, nome) VALUES (?, ?)');
  const novoLimite = db.prepare('INSERT INTO limites (categoria_id, mes, valor_centavos) VALUES (?, ?, ?)');
  const novaDespesa = db.prepare(
    'INSERT INTO despesas (usuario_id, categoria_id, descricao, valor_centavos, data) VALUES (?, ?, ?, ?, ?)'
  );

  db.transaction(() => {
    // Ordem importa por causa das chaves estrangeiras: filhos antes dos pais.
    for (const tabela of apagarTudo) db.exec(`DELETE FROM ${tabela}`); // nomes fixos do código, sem entrada do usuário
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('despesas','limites','categorias','usuarios')");

    const ids = {};
    for (const u of USUARIOS) {
      ids[u.email] = Number(novoUsuario.run(u.nome, u.email, bcrypt.hashSync(u.senha, 10), u.papel).lastInsertRowid);
    }
    const maria = ids['maria@gastos.com'];
    const joao = ids['joao@gastos.com'];

    const categoria = (usuarioId, nome) => Number(novaCategoria.run(usuarioId, nome).lastInsertRowid);
    const alimentacao = categoria(maria, 'Alimentação');
    const transporte = categoria(maria, 'Transporte');
    const lazer = categoria(maria, 'Lazer');
    const saude = categoria(maria, 'Saúde'); // sem limite: demonstra "sem restrição"
    const mercado = categoria(joao, 'Mercado');

    // Mês atual
    novoLimite.run(alimentacao, hoje, 80000);
    novoLimite.run(transporte, hoje, 30000);
    novoLimite.run(lazer, hoje, 20000);
    novoLimite.run(mercado, hoje, 60000);
    novaDespesa.run(maria, alimentacao, 'Supermercado', 35000, `${hoje}-02`);
    novaDespesa.run(maria, alimentacao, 'Feira', 8500, `${hoje}-05`);
    novaDespesa.run(maria, alimentacao, 'Restaurante', 8500, `${hoje}-09`);
    novaDespesa.run(maria, transporte, 'Combustível', 11000, `${hoje}-03`);
    novaDespesa.run(maria, lazer, 'Cinema', 6000, `${hoje}-04`);
    novaDespesa.run(maria, lazer, 'Show', 12500, `${hoje}-08`);
    novaDespesa.run(maria, saude, 'Farmácia', 4590, `${hoje}-06`);
    novaDespesa.run(joao, mercado, 'Compras do mês', 15000, `${hoje}-04`);

    // Mês anterior (para navegar no histórico)
    novoLimite.run(alimentacao, passado, 70000);
    novoLimite.run(lazer, passado, 15000);
    novaDespesa.run(maria, alimentacao, 'Supermercado', 40000, `${passado}-05`);
    novaDespesa.run(maria, alimentacao, 'Padaria', 24000, `${passado}-18`);
    novaDespesa.run(maria, lazer, 'Teatro', 15000, `${passado}-20`);
  })();
}

if (require.main === module) {
  executarSeed();
  console.log('Banco populado. Usuários de teste:');
  for (const u of USUARIOS) console.log(`  ${u.papel.padEnd(7)} ${u.email}  senha: ${u.senha}`);
}

module.exports = { executarSeed, USUARIOS };
