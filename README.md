# Controle de gastos pessoais

Aplicação web completa (front end em HTML/CSS/JS + API REST em Node.js/Express + banco SQLite) para controlar gastos pessoais por categoria. Cada pessoa cria suas categorias, define um **limite em reais por categoria para cada mês** e registra suas despesas. O sistema mostra, por categoria, quanto já foi gasto, quanto resta e quão perto do limite está.

> **Regra principal (garantida no servidor):** uma despesa não pode ultrapassar o limite da categoria no mês. Se a soma do que a categoria já gastou naquele mês com a nova despesa passar do limite, a API recusa com **409** e nada é gravado. A tela apenas mostra o resultado: chamando a API direto, a regra continua valendo.

Projeto individual da AP2 (disciplina de desenvolvimento web, UniCatólica Quixadá).

## Atores e casos de uso

| Ator (papel) | Casos de uso |
|---|---|
| **Visitante** | Criar conta; entrar (login). |
| **usuario** | Criar e excluir categorias; definir/alterar o limite de uma categoria em um mês; registrar, editar, listar e excluir despesas; ver o resumo do mês (gasto x limite por categoria). Enxerga **apenas os próprios dados**. |
| **admin** | Ver a lista de usuários com quantidade de despesas e total gasto; ver estatísticas gerais e as categorias com maior gasto. Recebe só **totais**: nunca vê a descrição de uma despesa individual. Não acessa as rotas pessoais (recebe 403). |

## Como instalar e rodar

Requisitos: **Node.js 20 ou superior** e npm.

```bash
npm install
cp .env.example .env        # no Windows (PowerShell): copy .env.example .env
# edite o .env e preencha pelo menos JWT_SECRET (veja abaixo como gerar)
npm run seed                # cria o banco e os usuários/dados de demonstração
npm start                   # sobe em http://localhost:3000
```

Para gerar um `JWT_SECRET` forte:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Depois abra <http://localhost:3000> e entre com um dos usuários de teste abaixo.

Testes automatizados (15 testes, usam banco temporário e não mexem no seu `.env` nem no seu banco):

```bash
npm test
```

## Variáveis de ambiente

As mesmas chaves de `.env.example` (versionado, sem valores). O `.env` real **não** é versionado.

| Variável | Obrigatória | Padrão | Para quê |
|---|---|---|---|
| `JWT_SECRET` | **sim** (mín. 16 caracteres) | — | Segredo que assina os tokens. O servidor se recusa a subir sem ele. |
| `PORT` | não | `3000` | Porta HTTP. |
| `JWT_EXPIRES_IN` | não | `2h` | Validade do token (ex.: `30m`, `2h`). |
| `DB_PATH` | não | `./data/gastos.db` | Caminho do arquivo SQLite. |
| `CORS_ORIGIN` | não | `http://localhost:3000` | Única origem autorizada pelo CORS. |
| `LOGIN_MAX_TENTATIVAS` | não | `10` | Tentativas de login **falhas** por IP a cada 15 minutos. |

## Usuários de teste (criados por `npm run seed`)

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@gastos.com` | `Admin@123` |
| usuario | `maria@gastos.com` | `Maria@123` |
| usuario | `joao@gastos.com` | `Joao@1234` |

**Roteiro de demonstração da regra:** entre como Maria. A categoria *Lazer* tem limite de R$ 200,00 e já gastou R$ 185,00 no mês atual. Registre uma despesa de **R$ 20,00** em *Lazer*: a API responde 409 e a tela mostra a mensagem. Registre **R$ 15,00**: passa, e a categoria fica com limite esgotado. Entre como João para conferir que ele não enxerga nada da Maria.

`npm run seed` apaga e recria os dados, então pode ser repetido para voltar ao estado inicial.

## Contrato da API

Formato de erro de toda a API: `{ "erro": "mensagem", "codigo": "CODIGO_ESTAVEL", "detalhes": { ... } }` (`detalhes` só quando útil). Valores em dinheiro trafegam em **centavos inteiros** (`valor_centavos`). Rotas autenticadas exigem `Authorization: Bearer <token>`.

| Método | Rota | Status possíveis | Papel exigido |
|---|---|---|---|
| POST | `/auth/cadastro` | 201, 400, 409 | público |
| POST | `/auth/login` | 200, 400, 401, 429 | público |
| GET | `/categorias` | 200, 401, 403 | usuario |
| POST | `/categorias` | 201, 400, 401, 403, 409 | usuario |
| DELETE | `/categorias/:id` | 204, 400, 401, 403, 404, 409 | usuario |
| PUT | `/categorias/:categoriaId/limites/:mes` | 200, 400, 401, 403, 404, 409 | usuario |
| GET | `/despesas?mes=AAAA-MM` | 200, 400, 401, 403 | usuario |
| POST | `/despesas` | 201, 400, 401, 403, 404, 409 | usuario |
| PUT | `/despesas/:id` | 200, 400, 401, 403, 404, 409 | usuario |
| DELETE | `/despesas/:id` | 204, 400, 401, 403, 404 | usuario |
| GET | `/resumo?mes=AAAA-MM` | 200, 400, 401, 403 | usuario |
| GET | `/admin/usuarios` | 200, 401, 403 | admin |
| GET | `/admin/estatisticas` | 200, 401, 403 | admin |

Significado dos status: **400** dado inválido (tipo, formato ou faixa); **401** sem token, token inválido/expirado ou login errado; **403** papel sem permissão; **404** recurso inexistente *ou de outro usuário*; **409** violação de regra de negócio ou duplicidade; **429** muitas tentativas de login. Erros inesperados devolvem 500 com mensagem genérica.

Exemplo da regra principal:

```http
POST /despesas
{ "categoria_id": 3, "descricao": "Boliche", "valor_centavos": 2000, "data": "2026-12-10" }

409 Conflict
{
  "erro": "Limite de \"Lazer\" em 2026-12 excedido: limite R$ 200,00, já gasto R$ 185,00, disponível R$ 15,00.",
  "codigo": "LIMITE_EXCEDIDO",
  "detalhes": { "limite_centavos": 20000, "gasto_centavos": 18500, "disponivel_centavos": 1500 }
}
```

## Modelo de dados

Quatro tabelas em `src/db/schema.sql`. Relações: `usuarios 1—N categorias`, `categorias 1—N limites` (um por mês), `categorias 1—N despesas`, `usuarios 1—N despesas`.

| Tabela | Colunas principais |
|---|---|
| `usuarios` | `id` (PK), `nome`, `email` (UNIQUE), `senha_hash`, `papel` |
| `categorias` | `id` (PK), `usuario_id` (FK → usuarios), `nome` |
| `limites` | `id` (PK), `categoria_id` (FK → categorias), `mes` ('AAAA-MM'), `valor_centavos` |
| `despesas` | `id` (PK), `usuario_id` (FK → usuarios), `categoria_id` (FK → categorias), `descricao`, `valor_centavos`, `data` |

Dinheiro é guardado em **centavos inteiros**: somar inteiros é exato, enquanto decimais de ponto flutuante acumulam erro (0,1 + 0,2 ≠ 0,3).

**Qual restrição protege qual regra:**

| Restrição | Regra que garante |
|---|---|
| `UNIQUE (categoria_id, mes)` em `limites` | Um único limite por categoria por mês (também garante o *upsert* sem corrida). |
| `CHECK (valor_centavos > 0)` em `limites` e `despesas` | Não existe limite nem despesa de valor zero ou negativo. |
| `UNIQUE (usuario_id, nome)` em `categorias` (sem diferenciar maiúsculas) | Sem categorias repetidas por pessoa. |
| `UNIQUE` em `usuarios.email` | Um cadastro por e-mail, mesmo com requisições simultâneas. |
| `CHECK (papel IN ('usuario','admin'))` | Só existem os dois papéis do sistema. |
| `FOREIGN KEY ... ON DELETE RESTRICT` em `despesas.categoria_id` | O banco recusa apagar categoria que ainda tem despesas (rede de segurança da regra 3). |
| `ON DELETE CASCADE` em `limites.categoria_id` | Ao excluir a categoria, seus limites vão junto (não fazem sentido sozinhos). |
| `CHECK` de formato em `limites.mes` e `despesas.data` | Mês e data sempre no formato ISO. |

A regra principal (limite x soma das despesas) **não cabe em um `CHECK`**, porque depende da soma de várias linhas. Por isso ela vive na camada de serviço, dentro de uma transação.

## Regras de negócio implementadas

| # | Regra | Onde está |
|---|---|---|
| 1 | **Principal:** a despesa não pode fazer a categoria ultrapassar o limite do mês (vale ao criar *e* ao editar; a própria despesa editada não conta em dobro). Leitura da soma e gravação ficam na **mesma transação** (`BEGIN IMMEDIATE`). | `src/services/despesas.service.js` (`garantirLimite`, `criar`, `atualizar`); soma em `src/data/despesas.data.js` (`somarGastoDoMes`); transação em `src/data/transacao.js` |
| 2 | O limite de uma categoria não pode ser definido abaixo do que ela já gastou no mês (sem isso, reduzir o limite estouraria a regra 1 retroativamente). | `src/services/limites.service.js` (`definir`) |
| 3 | Categoria que tem despesas não pode ser excluída. | `src/services/categorias.service.js` (`excluir`) |
| 4 | Unicidades: e-mail, nome de categoria por usuário e limite por categoria/mês (traduzidas em 409). | `src/db/schema.sql`; tradução em `auth.service.js` e `categorias.service.js` |

Com as regras 1 e 2 juntas, vale sempre o invariante: **se existe limite no mês, gasto ≤ limite**.

Decisão de projeto: categoria **sem limite definido** naquele mês não tem restrição (o resumo mostra "Sem limite definido").

## Medidas de segurança

| Medida | Arquivo |
|---|---|
| Senha guardada em hash **bcrypt** (nunca em texto puro) | `src/services/auth.service.js` |
| Autenticação com **JWT** (HS256, expiração configurável, algoritmo fixo na verificação contra o ataque `alg: none`) | `src/services/auth.service.js`, `src/middleware/autenticar.js` |
| Segredo do JWT só no ambiente; sem valor padrão, o servidor não sobe sem ele | `src/config.js` |
| **Dois papéis** (`usuario`, `admin`) e rotas protegidas por papel (401 sem token, 403 com papel errado) | `src/middleware/exigirPapel.js`, `src/routes/*.routes.js` |
| **IDOR**: o id do usuário vem do token, nunca da URL/corpo; toda consulta de dado pessoal filtra por `usuario_id`; recurso alheio responde 404 | `src/data/*.data.js`, `src/services/*.service.js` |
| Papel nunca é aceito no cadastro (evita *mass assignment*); campos extras do corpo são ignorados | `src/services/auth.service.js`, `src/validation/validadores.js` |
| **Validação de toda entrada** no servidor (tipo, formato e faixa) | `src/validation/validadores.js` |
| **SQL 100% parametrizado**, nenhum SQL por concatenação, nenhum SQL fora de `src/data` e `src/db` | `src/data/*.data.js`, `src/db/seed.js` |
| **Limite de tentativas** no `/login` (só tentativas falhas contam; 429) | `src/middleware/limitarLogin.js` |
| **helmet** (CSP restritiva, `nosniff`, sem `X-Powered-By`, etc.) | `src/app.js` |
| **CORS restrito** a uma origem configurada | `src/app.js` |
| Corpo da requisição limitado a 10 kb | `src/app.js` |
| Login com mensagem única e tempo de resposta parecido para "e-mail inexistente" e "senha errada" | `src/services/auth.service.js` |
| Erros inesperados não vazam detalhes (stack, mensagem do banco) | `src/middleware/tratarErros.js` |
| Dados da API exibidos com `textContent`/nós de texto, **nunca `innerHTML`** | `public/app.js` (função `el`) |
| Proteção contra **clique duplo** em formulários | `public/app.js` (função `protegerEnvio`) |
| Token em `sessionStorage` (some ao fechar a aba) | `public/app.js` |
| `.env`, `node_modules/` e o arquivo do banco fora do Git; só `.env.example` é versionado | `.gitignore` |

## Arquitetura

```
src/
  server.js          ponto de entrada (abre a porta)
  app.js             monta o Express: helmet, CORS, rotas, tratamento de erros
  config.js          lê o .env num único lugar
  routes/            camada HTTP: um Router por recurso, rotas finas, sem regra e sem SQL
  middleware/        autenticar, exigirPapel, limitarLogin, tratarErros
  services/          camada de regras de negócio (validam, decidem, lançam erros de regra)
  data/              camada de dados: todo o SQL parametrizado
  validation/        validadores de entrada
  errors/            erros da aplicação já com status HTTP (ErroDeRegra = 409, etc.)
  db/                schema.sql, conexão SQLite e seed
public/              front end (index.html, style.css, app.js) servido pelo Express
test/                testes automatizados (node:test)
```

Fluxo de uma requisição: **rota (HTTP) → serviço (regras) → dados (SQL)**. Os erros sobem como exceções tipadas e o `tratarErros` os converte em resposta HTTP num único lugar.

## Front end

HTML, CSS e JavaScript puros (DOM, eventos e `fetch`), sem framework. Toda região que busca dados tem os **quatro estados**: carregando, vazio, erro e sucesso. A tela de acesso permite criar conta e entrar; depois mostra o painel do usuário ou a visão do admin, conforme o papel.

## Limitações conhecidas e o que ficou de fora

- Não há recuperação de senha, confirmação de e-mail nem logout no servidor: o token continua válido até expirar (por padrão, 2 horas).
- O cadastro responde 409 para e-mail já usado, o que permite descobrir se um e-mail está cadastrado (o login, ao contrário, não revela isso).
- Administradores só são criados pelo seed (ou direto no banco); a API não cria admins de propósito.
- Não é possível *remover* um limite, só alterá-lo; categorias não podem ser renomeadas.
- As listas não têm paginação (ok para uso pessoal; para muito volume, seria necessário).
- O limite de tentativas de login fica em memória, por IP e por processo: com várias instâncias do servidor, cada uma contaria separado.
- Sem HTTPS: em produção, o servidor deve ficar atrás de um proxy com TLS. Sem receitas, despesas recorrentes, anexos ou outras moedas.
- Usa `bcryptjs` (bcrypt em JavaScript puro) para evitar compilação nativa; é mais lento que o bcrypt nativo, o que é aceitável aqui.
- O mês "padrão" (quando `?mes=` não é enviado) usa o horário do servidor; o front sempre envia o mês explicitamente.
- O front foi verificado por testes automatizados em DOM simulado; não foi testado em todos os navegadores (em Firefox desktop o campo de mês aparece como texto `AAAA-MM`).
