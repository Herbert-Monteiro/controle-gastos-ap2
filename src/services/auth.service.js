/**
 * auth.service.js — Camada de serviço: cadastro e login.
 *
 * Regras daqui: senha só existe em hash (bcrypt); o papel de quem se cadastra
 * é sempre 'usuario'; o login responde igual para "e-mail inexistente" e
 * "senha errada".
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const usuariosData = require('../data/usuarios.data');
const v = require('../validation/validadores');
const { ErroDeRegra, ErroNaoAutenticado } = require('../errors/erros');

// Custo do bcrypt: cada +1 dobra o tempo de cálculo. 10 é um equilíbrio razoável para a bcryptjs
// (versão em JavaScript puro, mais lenta que a nativa); em produção real use 12 ou mais.
const CUSTO_BCRYPT = 10;

// Hash de uma senha qualquer, calculado uma vez. Usado no login quando o e-mail não existe
// (ver comentário em `entrar`).
const HASH_FALSO = bcrypt.hashSync('senha-que-ninguem-usa-1', CUSTO_BCRYPT);

/**
 * Cadastra um usuário comum.
 *
 * SEGURANÇA: o papel NÃO é lido do corpo. Se fosse, qualquer pessoa enviaria
 * { "papel": "admin" } e viraria administradora (mass assignment).
 * SEGURANÇA: a senha vira hash bcrypt (com salt embutido) antes de tocar o banco.
 *
 * @param {object} corpo req.body: { nome, email, senha }
 * @returns {Promise<{id: number, nome: string, email: string, papel: string}>}
 * @throws {ErroValidacao} 400 se algum campo for inválido
 * @throws {ErroDeRegra} 409 se o e-mail já estiver cadastrado
 */
async function cadastrar(corpo) {
  v.exigirObjeto(corpo);
  const nome = v.texto(corpo.nome, 'nome', { min: 2, max: 80 });
  const email = v.email(corpo.email);
  const senha = v.senhaNova(corpo.senha);

  const emailEmUso = new ErroDeRegra('Este e-mail já está cadastrado.', 'EMAIL_JA_CADASTRADO');
  if (usuariosData.buscarPorEmail(email)) throw emailEmUso;

  const senhaHash = await bcrypt.hash(senha, CUSTO_BCRYPT);
  try {
    return usuariosData.criar({ nome, email, senhaHash });
  } catch (erro) {
    // O "SELECT antes" acima não protege contra dois cadastros simultâneos com o mesmo e-mail.
    // Quem garante é o UNIQUE do banco; aqui só traduzimos a violação em 409.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') throw emailEmUso;
    throw erro;
  }
}

/**
 * Confere credenciais e emite um JWT.
 *
 * SEGURANÇA: mensagem única ("E-mail ou senha inválidos") para os dois casos de falha,
 * para não revelar quais e-mails existem. Também comparamos contra HASH_FALSO quando
 * o e-mail não existe, para gastar o mesmo tempo e não vazar a diferença pelo tempo
 * de resposta.
 * SEGURANÇA: o token carrega só id (subject) e papel, nunca senha nem e-mail.
 *
 * @param {object} corpo req.body: { email, senha }
 * @returns {Promise<{token: string, usuario: {id: number, nome: string, email: string, papel: string}}>}
 * @throws {ErroValidacao} 400 se faltar campo
 * @throws {ErroNaoAutenticado} 401 se as credenciais não conferirem
 */
async function entrar(corpo) {
  v.exigirObjeto(corpo);
  const email = v.email(corpo.email);
  const senha = v.senhaDeLogin(corpo.senha);

  const usuario = usuariosData.buscarPorEmail(email);
  const senhaConfere = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_FALSO);
  if (!usuario || !senhaConfere) throw new ErroNaoAutenticado('E-mail ou senha inválidos.');

  const token = jwt.sign({ papel: usuario.papel }, config.jwtSecret, {
    algorithm: 'HS256', // algoritmo fixo na emissão e na verificação (ver middleware/autenticar.js)
    subject: String(usuario.id),
    expiresIn: config.jwtExpiraEm,
  });
  return { token, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel } };
}

module.exports = { cadastrar, entrar };
