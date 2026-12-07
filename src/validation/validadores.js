/**
 * validadores.js — Validação de entrada (usada pela camada de serviço).
 *
 * Toda informação que chega do usuário (corpo, parâmetros de rota, query)
 * passa por uma destas funções ANTES de ser usada. Cada uma confere tipo,
 * formato e faixa; devolve o valor já normalizado ou lança ErroValidacao (400).
 *
 * SEGURANÇA: a validação no servidor é a que vale. A validação do front
 * é só conforto: qualquer pessoa pode chamar a API sem passar pela tela.
 */
const { ErroValidacao } = require('../errors/erros');

/** Maior valor aceito por despesa/limite: R$ 10 milhões, bem abaixo do limite seguro de inteiros do JS. */
const MAX_CENTAVOS = 1_000_000_000;

/**
 * Garante que o corpo da requisição é um objeto JSON simples.
 * Só os campos esperados são lidos depois disso; campos extras são
 * ignorados (evita "mass assignment", ex.: alguém enviar { papel: 'admin' }).
 *
 * @param {unknown} corpo valor de req.body
 * @returns {object} o próprio corpo
 * @throws {ErroValidacao} se não for um objeto
 */
function exigirObjeto(corpo) {
  if (corpo === null || typeof corpo !== 'object' || Array.isArray(corpo)) {
    throw new ErroValidacao('Envie um objeto JSON no corpo da requisição.');
  }
  return corpo;
}

/**
 * Valida um texto livre (nome, descrição) e remove espaços das pontas.
 *
 * @param {unknown} valor
 * @param {string} campo nome do campo, usado na mensagem de erro
 * @param {{min?: number, max?: number}} [faixa]
 * @returns {string}
 * @throws {ErroValidacao}
 */
function texto(valor, campo, { min = 1, max = 100 } = {}) {
  if (typeof valor !== 'string') throw new ErroValidacao(`O campo "${campo}" deve ser um texto.`);
  const limpo = valor.trim();
  if (limpo.length < min || limpo.length > max) {
    throw new ErroValidacao(`O campo "${campo}" deve ter entre ${min} e ${max} caracteres.`);
  }
  return limpo;
}

/**
 * Valida e normaliza um e-mail (minúsculas, sem espaços).
 *
 * @param {unknown} valor
 * @returns {string}
 * @throws {ErroValidacao}
 */
function email(valor) {
  const limpo = texto(valor, 'email', { min: 5, max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) throw new ErroValidacao('Informe um e-mail válido.');
  return limpo;
}

/**
 * Valida a força mínima da senha no CADASTRO: 8+ caracteres, com letra e número.
 * O limite de 72 bytes existe porque o bcrypt ignora tudo que passa disso;
 * sem o limite, duas senhas longas diferentes poderiam gerar o mesmo hash.
 *
 * @param {unknown} valor
 * @returns {string} a senha, sem alterações (não se faz trim em senha)
 * @throws {ErroValidacao}
 */
function senhaNova(valor) {
  if (typeof valor !== 'string') throw new ErroValidacao('O campo "senha" deve ser um texto.');
  if (valor.length < 8 || Buffer.byteLength(valor, 'utf8') > 72) {
    throw new ErroValidacao('A senha deve ter de 8 a 72 caracteres.');
  }
  if (!/[A-Za-z]/.test(valor) || !/\d/.test(valor)) {
    throw new ErroValidacao('A senha deve ter ao menos uma letra e um número.');
  }
  return valor;
}

/**
 * Valida a senha digitada no LOGIN. Só confere o tipo e um teto de tamanho
 * (evita enviar megabytes ao bcrypt); a regra de força vale só no cadastro.
 *
 * @param {unknown} valor
 * @returns {string}
 * @throws {ErroValidacao}
 */
function senhaDeLogin(valor) {
  if (typeof valor !== 'string' || valor.length === 0 || valor.length > 200) {
    throw new ErroValidacao('Informe a senha.');
  }
  return valor;
}

/**
 * Converte um id vindo da URL ou do corpo em número inteiro positivo.
 * Aceita só dígitos: "1; DROP TABLE" ou "1.5" são recusados aqui, antes de qualquer SQL.
 *
 * @param {unknown} valor
 * @param {string} campo
 * @returns {number}
 * @throws {ErroValidacao}
 */
function id(valor, campo = 'id') {
  const bruto = typeof valor === 'number' ? String(valor) : valor;
  if (typeof bruto !== 'string' || !/^[1-9]\d{0,9}$/.test(bruto)) {
    throw new ErroValidacao(`O campo "${campo}" deve ser um número inteiro positivo.`);
  }
  return Number(bruto);
}

/**
 * Valida um mês no formato AAAA-MM (ex.: 2026-12).
 *
 * @param {unknown} valor
 * @returns {string}
 * @throws {ErroValidacao}
 */
function mes(valor) {
  if (typeof valor !== 'string' || !/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(valor)) {
    throw new ErroValidacao('O mês deve estar no formato AAAA-MM (ex.: 2026-12).');
  }
  return valor;
}

/**
 * Valida uma data real no formato AAAA-MM-DD. O regex sozinho aceitaria
 * 2026-02-31; por isso a data é reconstruída e comparada.
 *
 * @param {unknown} valor
 * @returns {string}
 * @throws {ErroValidacao}
 */
function data(valor) {
  const m = typeof valor === 'string' ? /^(20\d{2}|2100)-(\d{2})-(\d{2})$/.exec(valor) : null;
  if (m) {
    const [ano, mesNum, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(Date.UTC(ano, mesNum - 1, dia));
    if (d.getUTCFullYear() === ano && d.getUTCMonth() === mesNum - 1 && d.getUTCDate() === dia) return valor;
  }
  throw new ErroValidacao('A data deve ser real e estar no formato AAAA-MM-DD.');
}

/**
 * Valida um valor em centavos: inteiro, maior que zero, até MAX_CENTAVOS.
 * A API usa centavos inteiros para nunca somar números decimais.
 *
 * @param {unknown} valor
 * @param {string} [campo]
 * @returns {number}
 * @throws {ErroValidacao}
 */
function centavos(valor, campo = 'valor_centavos') {
  if (!Number.isInteger(valor) || valor <= 0 || valor > MAX_CENTAVOS) {
    throw new ErroValidacao(`O campo "${campo}" deve ser um inteiro de centavos entre 1 e ${MAX_CENTAVOS}.`);
  }
  return valor;
}

module.exports = { exigirObjeto, texto, email, senhaNova, senhaDeLogin, id, mes, data, centavos };
