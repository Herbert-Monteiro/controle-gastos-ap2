/**
 * app.js — Camada HTTP: monta o aplicativo Express (middlewares, rotas, erros).
 * Separado de server.js para que os testes subam o app sem abrir a porta fixa.
 */
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const { rotaNaoEncontrada, tratarErros } = require('./middleware/tratarErros');

const authRoutes = require('./routes/auth.routes');
const categoriasRoutes = require('./routes/categorias.routes');
const limitesRoutes = require('./routes/limites.routes');
const despesasRoutes = require('./routes/despesas.routes');
const resumoRoutes = require('./routes/resumo.routes');
const adminRoutes = require('./routes/admin.routes');

/**
 * @returns {import('express').Express} aplicativo configurado
 * @throws {Error} se JWT_SECRET não estiver configurado
 */
function criarApp() {
  config.validar();
  const app = express();

  // SEGURANÇA: helmet define cabeçalhos de proteção (CSP, X-Content-Type-Options, etc.).
  // A CSP padrão só aceita scripts do próprio site: se alguém conseguisse injetar um <script>
  // inline, o navegador se recusaria a executá-lo. Desligamos apenas `upgrade-insecure-requests`
  // porque em desenvolvimento usamos http://localhost (sem HTTPS).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { ...helmet.contentSecurityPolicy.getDefaultDirectives(), 'upgrade-insecure-requests': null },
      },
    })
  );

  // SEGURANÇA: CORS restrito a UMA origem configurada (CORS_ORIGIN), em vez de "*".
  // O front servido por este próprio Express é same-origin e nem passa pelo CORS.
  app.use(cors({ origin: config.corsOrigem }));

  // Limite de 10 kb no corpo: nenhuma rota precisa de mais, e isso barra envio de lixo gigante.
  app.use(express.json({ limit: '10kb' }));

  // Front end (HTML/CSS/JS puros) servido pelo próprio Express.
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/auth', authRoutes);
  app.use('/categorias/:categoriaId/limites', limitesRoutes); // antes de /categorias: caminho mais específico
  app.use('/categorias', categoriasRoutes);
  app.use('/despesas', despesasRoutes);
  app.use('/resumo', resumoRoutes);
  app.use('/admin', adminRoutes);

  // Sempre por último: primeiro "rota inexistente", depois o tratador central de erros.
  app.use(rotaNaoEncontrada);
  app.use(tratarErros);
  return app;
}

module.exports = { criarApp };
