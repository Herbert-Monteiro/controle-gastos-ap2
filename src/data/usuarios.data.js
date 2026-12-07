/**
 * usuarios.data.js — Camada de dados: SQL da tabela `usuarios`.
 *
 * SEGURANÇA: todas as consultas usam parâmetros (`?`). O valor viaja separado
 * do texto do SQL, então o banco nunca interpreta o que o usuário digitou como
 * comando (impede SQL injection). Nenhum SQL é montado por concatenação.
 */
const db = require('../db/conexao');

const inserir = db.prepare('INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)');
const porEmail = db.prepare('SELECT id, nome, email, senha_hash, papel FROM usuarios WHERE email = ?');

/**
 * Insere um usuário COMUM. O papel não é parâmetro de propósito: quem se
 * cadastra pela API nunca escolhe o papel (o padrão do banco é 'usuario').
 *
 * @param {{nome: string, email: string, senhaHash: string}} dados
 * @returns {{id: number, nome: string, email: string, papel: string}}
 * @throws {Error} com code 'SQLITE_CONSTRAINT_UNIQUE' se o e-mail já existir
 */
function criar({ nome, email, senhaHash }) {
  const { lastInsertRowid } = inserir.run(nome, email, senhaHash);
  return { id: Number(lastInsertRowid), nome, email, papel: 'usuario' };
}

/**
 * Busca por e-mail, incluindo o hash (necessário só para conferir o login).
 *
 * @param {string} email já normalizado em minúsculas
 * @returns {{id: number, nome: string, email: string, senha_hash: string, papel: string} | undefined}
 */
function buscarPorEmail(email) {
  return porEmail.get(email);
}

module.exports = { criar, buscarPorEmail };
