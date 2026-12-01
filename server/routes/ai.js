import express from 'express';
import { aiDailyQuota, createRateLimiter } from '../middleware/rateLimit.js';
import { cleanText, getClientIp } from '../middleware/security.js';
import {
  generateChatReply,
  generateForgeConcept,
  isAiConfigured,
  streamGuideReply,
} from '../services/aiService.js';
import { getAiSettings } from '../services/knowledgeService.js';

const router = express.Router();

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 24,
  keyPrefix: 'ai',
  message: 'AI rate limit reached. Please pause briefly before sending another request.',
});

// Backward-compatible endpoint preserved from baseline server.js
router.post('/chat', aiLimiter, async (req, res) => {
  const { message, history = [] } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Message is required.' });
  }

  const settings = getAiSettings();
  const quota = aiDailyQuota.checkAndConsume('chat', getClientIp(req), settings?.daily_chat_limit || 60);
  if (!quota.allowed) {
    return res.status(429).json({ error: 'Daily AI conversation quota reached for this address.' });
  }

  try {
    const reply = await generateChatReply({ message, history, plainTextVoice: true });
    return res.json({ reply, providerConfigured: true });
  } catch (error) {
    const status = error?.status && Number.isInteger(error.status) ? error.status : 502;
    const safeMsg =
      status === 503
        ? error.message
        : 'Nylarion AI could not reach the upstream AI service right now.';
    return res.status(status >= 400 && status < 600 ? status : 502).json({ error: safeMsg });
  }
});

// Streaming Server-Sent Events endpoint for Studio Guide
router.post('/ai/guide/stream', aiLimiter, async (req, res) => {
  const { message, history = [] } = req.body ?? {};
  const cleanMsg = cleanText(message, 2000);
  if (!cleanMsg) {
    return res.status(400).json({ error: 'Please enter a question for Nylarion AI.' });
  }

  const settings = getAiSettings();
  const quota = aiDailyQuota.checkAndConsume('guide', getClientIp(req), settings?.daily_chat_limit || 60);
  if (!quota.allowed) {
    return res.status(429).json({ error: 'Daily Studio Guide request limit reached.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('meta', { providerConfigured: isAiConfigured() });

  try {
    await streamGuideReply({
      message: cleanMsg,
      history,
      onDelta: (delta) => sendEvent('delta', { delta }),
      onDone: ({ usedFallback, fullText }) => {
        sendEvent('done', { usedFallback, fullText });
        res.end();
      },
    });
  } catch (error) {
    sendEvent('error', {
      error:
        error?.status === 503
          ? error.message
          : 'Nylarion AI encountered a temporary provider issue. Please try again shortly.',
    });
    res.end();
  }
});

// Idea Forge Creative AI endpoint
router.post('/ai/forge', aiLimiter, async (req, res) => {
  const { category = 'Game Concept', genre = 'Fantasy Action', tone = 'Atmospheric', prompt = '' } =
    req.body ?? {};

  const cleanPrompt = cleanText(prompt, 500);
  if (cleanPrompt.length < 4) {
    return res.status(400).json({ error: 'Please enter a brief creative spark (at least 4 characters).' });
  }

  const settings = getAiSettings();
  const quota = aiDailyQuota.checkAndConsume('forge', getClientIp(req), settings?.daily_forge_limit || 30);
  if (!quota.allowed) {
    return res.status(429).json({ error: 'Daily Idea Forge generation limit reached.' });
  }

  try {
    const result = await generateForgeConcept({
      category: cleanText(category, 60) || 'Game Concept',
      genre: cleanText(genre, 60) || 'Fantasy',
      tone: cleanText(tone, 60) || 'Atmospheric',
      prompt: cleanPrompt,
    });
    return res.json({ ...result, providerConfigured: isAiConfigured() });
  } catch (error) {
    const status = error?.status === 503 ? 503 : 502;
    return res.status(status).json({
      error:
        status === 503
          ? error.message
          : 'Idea Forge could not generate a concept right now.',
    });
  }
});

export default router;

