import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Lazy server-side Gemini client — never exposed to the browser
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
});

app.post('/api/ai/chat', async (req, res) => {
  const client = getGeminiClient();
  if (!client) {
    res.status(503).json({
      error: 'AI_NOT_CONFIGURED',
      message: 'Le fournisseur LK AI distant n’est pas configuré. Le moteur local hors ligne reste disponible.',
    });
    return;
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const summaryContext = typeof req.body?.summaryContext === 'string' ? req.body.summaryContext.slice(0, 14000) : '';
  const language = req.body?.language === 'en' ? 'en' : 'fr';

  if (!question || question.length > 2000) {
    res.status(400).json({ error: 'INVALID_QUESTION', message: 'Question invalide ou trop longue.' });
    return;
  }

  const systemInstruction =
    language === 'en'
      ? [
          'You are LK AI, the integrated financial assistant of LK Manage.',
          'Rules:',
          '- ONLY use the real financial summary provided by the user. Never invent balances, operations, exchange rates, or totals.',
          '- When data is insufficient, explicitly reply: "I do not yet have enough data to answer this question."',
          '- Clearly distinguish recorded facts from estimates or simulations.',
          '- Keep currencies strictly separated (CDF and USD) unless an explicit manual rate is provided.',
          '- Never execute mutations automatically; present draft actions for explicit user validation.',
          '- Answer concisely and clearly in plain English with exact tabular numbers.',
        ].join('\n')
      : [
          'Tu es LK AI, l’assistant financier intégré à LK Manage.',
          'Règles impératives :',
          '- Utilise EXCLUSIVEMENT les données financières réelles fournies dans le contexte. N’invente jamais un solde, une opération, un taux ou un chiffre.',
          '- S’il manque des données, réponds clairement : « Je ne dispose pas encore de données suffisantes pour répondre à cette question. »',
          '- Distingue explicitement les faits enregistrés des estimations et simulations.',
          '- Garde les devises strictement séparées (CDF et USD) sauf si un taux manuel explicite est fourni.',
          '- Ne prétends jamais avoir enregistré une opération ; propose simplement un brouillon à valider par l’utilisateur.',
          '- Réponds de manière claire, structurée et concise en français avec les montants exacts.',
        ].join('\n');

  try {
    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        `Contexte financier réel (snapshot local anonymisé) :\n${summaryContext}`,
        `Question de l'utilisateur :\n${question}`,
      ].join('\n\n'),
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: 'EMPTY_RESPONSE',
        message: 'Réponse vide reçue du fournisseur IA.',
      });
      return;
    }

    res.json({
      reply: text,
      provider: 'gemini-helium',
    });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    const message = err instanceof Error ? err.message : 'Erreur fournisseur IA';
    console.error('[LK AI proxy error]', status, message);
    res.status(status === 429 ? 429 : 502).json({
      error: status === 429 ? 'RATE_LIMITED' : 'AI_PROVIDER_ERROR',
      message:
        status === 429
          ? 'Quota IA temporairement atteint. Utilisez le mode local hors ligne.'
          : 'Impossible de joindre le fournisseur IA distant. Utilisez le mode local hors ligne.',
    });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build dist/index.html introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LK Manage server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
