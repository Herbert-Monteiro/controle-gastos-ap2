-- schema.sql — Camada de dados: definição das tabelas.
-- Executado a cada partida (CREATE ... IF NOT EXISTS), então é seguro repetir.
-- Valores em dinheiro ficam em CENTAVOS (INTEGER): somar inteiros é exato,
-- ao contrário de números decimais de ponto flutuante (0.1 + 0.2 != 0.3).

CREATE TABLE IF NOT EXISTS usuarios (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nome       TEXT    NOT NULL CHECK (length(trim(nome)) > 0),
  email      TEXT    NOT NULL UNIQUE COLLATE NOCASE,       -- UNIQUE: um cadastro por e-mail, mesmo em requisições simultâneas
  senha_hash TEXT    NOT NULL,                             -- hash bcrypt; a senha em texto puro nunca é gravada
  papel      TEXT    NOT NULL DEFAULT 'usuario'
             CHECK (papel IN ('usuario', 'admin'))         -- CHECK: só existem os dois papéis do sistema
);

CREATE TABLE IF NOT EXISTS categorias (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  nome       TEXT    NOT NULL COLLATE NOCASE CHECK (length(trim(nome)) > 0),
  UNIQUE (usuario_id, nome)                                -- sem categorias repetidas por pessoa ("Lazer" = "lazer")
);

CREATE TABLE IF NOT EXISTS limites (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria_id   INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE, -- limite não faz sentido sem a categoria
  mes            TEXT    NOT NULL CHECK (mes GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'), -- 'AAAA-MM'
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  UNIQUE (categoria_id, mes)   -- UNIQUE protege a regra "um limite por categoria por mês" (também no upsert)
);

CREATE TABLE IF NOT EXISTS despesas (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  -- usuario_id é redundante (já dá para chegar nele via categoria), mas deixa a
  -- checagem de dono (IDOR) numa só cláusula: WHERE id = ? AND usuario_id = ?
  usuario_id     INTEGER NOT NULL REFERENCES usuarios(id),
  -- RESTRICT: o banco recusa apagar categoria que ainda tem despesas (rede de segurança da regra 3)
  categoria_id   INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  descricao      TEXT    NOT NULL CHECK (length(trim(descricao)) > 0),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  data           TEXT    NOT NULL CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]') -- 'AAAA-MM-DD'
);

-- Índice para somar/listar despesas de uma categoria/usuário em um mês sem varrer a tabela toda.
CREATE INDEX IF NOT EXISTS idx_despesas_categoria_data ON despesas (categoria_id, data);
CREATE INDEX IF NOT EXISTS idx_despesas_usuario_data   ON despesas (usuario_id, data);
