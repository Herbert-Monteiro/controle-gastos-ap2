/**
 * erros.js — Erros da aplicação, cada um já carregando o status HTTP.
 *
 * Por que existe: as camadas de serviço e de dados não conhecem `res`/`req`.
 * Elas só lançam um destes erros; o middleware `tratarErros` (middleware/
 * tratarErros.js) traduz em resposta HTTP em um único lugar. Assim nenhuma
 * rota precisa de try/catch nem de `res.status(...)` espalhado.
 */

/** Erro base: status HTTP + código estável para o front + detalhes opcionais. */
class ErroApp extends Error {
  /**
   * @param {number} status    código HTTP da resposta
   * @param {string} mensagem  texto legível, seguro para exibir ao usuário
   * @param {string} codigo    identificador estável (ex.: LIMITE_EXCEDIDO)
   * @param {object} [detalhes] dados extras úteis ao cliente (nunca segredos)
   */
  constructor(status, mensagem, codigo, detalhes) {
    super(mensagem);
    this.name = this.constructor.name;
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

/** 400 — entrada fora do formato esperado (tipo, formato ou faixa). */
class ErroValidacao extends ErroApp {
  constructor(mensagem, detalhes) {
    super(400, mensagem, 'DADOS_INVALIDOS', detalhes);
  }
}

/** 401 — sem token, token inválido/expirado ou credenciais erradas. */
class ErroNaoAutenticado extends ErroApp {
  constructor(mensagem = 'Autenticação necessária.') {
    super(401, mensagem, 'NAO_AUTENTICADO');
  }
}

/** 403 — autenticado, mas o papel não permite esta rota. */
class ErroProibido extends ErroApp {
  constructor(mensagem = 'Seu perfil não tem permissão para esta operação.') {
    super(403, mensagem, 'PROIBIDO');
  }
}

/** 404 — recurso inexistente OU que pertence a outro usuário (ver README, IDOR). */
class ErroNaoEncontrado extends ErroApp {
  constructor(mensagem = 'Recurso não encontrado.') {
    super(404, mensagem, 'NAO_ENCONTRADO');
  }
}

/** 409 — a operação é válida no formato, mas viola uma regra de negócio. */
class ErroDeRegra extends ErroApp {
  constructor(mensagem, codigo = 'REGRA_VIOLADA', detalhes) {
    super(409, mensagem, codigo, detalhes);
  }
}

module.exports = { ErroApp, ErroValidacao, ErroNaoAutenticado, ErroProibido, ErroNaoEncontrado, ErroDeRegra };
