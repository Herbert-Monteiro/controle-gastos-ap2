/**
 * config.js — Infraestrutura (fora das camadas de negócio).
 *
 * Lê as variáveis de ambiente (.env) em um único lugar. O resto do código
 * importa daqui e nunca toca em `process.env` diretamente: assim sabemos
 * exatamente quais configurações o sistema precisa (as mesmas do .env.example).
 */
const path = require('node:path');
require('dotenv').config({ quiet: true });

const config = {
  porta: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiraEm: process.env.JWT_EXPIRES_IN || '2h',
  caminhoBanco: path.resolve(process.env.DB_PATH || path.join(__dirname, '..', 'data', 'gastos.db')),
  corsOrigem: process.env.CORS_ORIGIN || 'http://localhost:3000',
  // Limite de tentativas de login FALHAS por IP a cada 15 minutos.
  loginMaxTentativas: Number(process.env.LOGIN_MAX_TENTATIVAS) || 10,

  /**
   * Garante que o segredo do JWT existe antes de o servidor subir.
   *
   * SEGURANÇA: o segredo vem só do ambiente. Sem valor padrão no código,
   * porque um padrão público ("secret", "123") permitiria a qualquer pessoa
   * forjar tokens. Falhar na partida é melhor que rodar inseguro.
   *
   * Fica fora do carregamento do módulo para que `npm run seed` funcione
   * mesmo antes de o .env ser preenchido (o seed não assina tokens).
   *
   * @throws {Error} se JWT_SECRET estiver ausente ou curto demais (< 16 caracteres)
   */
  validar() {
    if (!this.jwtSecret || this.jwtSecret.length < 16) {
      throw new Error(
        'JWT_SECRET ausente ou curto demais. Copie .env.example para .env e preencha com um valor longo. ' +
          'Para gerar um: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
      );
    }
  },
};

module.exports = config;
