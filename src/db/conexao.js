/**
 * conexao.js — Camada de dados: abre o banco SQLite e garante o esquema.
 *
 * Exporta uma única conexão compartilhada. O resto da camada de dados
 * (src/data/*.js) usa `db.prepare(...)` com parâmetros `?`.
 */
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const config = require('../config');

fs.mkdirSync(path.dirname(config.caminhoBanco), { recursive: true });

const db = new Database(config.caminhoBanco);

// WAL permite leituras enquanto há uma escrita em andamento.
db.pragma('journal_mode = WAL');
// SQLite NÃO aplica chaves estrangeiras por padrão, e a opção vale por conexão.
// Sem esta linha, as FOREIGN KEY do schema seriam apenas decoração.
db.pragma('foreign_keys = ON');

db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

module.exports = db;
