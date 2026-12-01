import crypto from 'node:crypto';
import cors from 'cors';
import helmet from 'helmet';
import { env } from '../config/env.js';

export function buildHelmetMiddleware() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'blob:', 'data:'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        workerSrc: ["'self'", 'blob:'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

export function buildCorsMiddleware() {
  return cors((req, callback) => {
    const origin = req.headers.origin;
    const baseOpts = {
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      maxAge: 600,
    };

    if (!origin) {
      return callback(null, { ...baseOpts, origin: true });
    }

    // Always permit true same-origin requests (covers any port, localhost, 127.0.0.1, Render, custom domain)
    try {
      const parsed = new URL(origin);
      const reqHost = req.get('host');
      if (reqHost && parsed.host === reqHost) {
        return callback(null, { ...baseOpts, origin: true });
      }
      if (parsed.hostname.endsWith('.onrender.com') && parsed.hostname.includes('nylarion')) {
        return callback(null, { ...baseOpts, origin: true });
      }
    } catch {
      // malformed origin falls through
    }

    if (env.corsOrigins.includes(origin)) {
      return callback(null, { ...baseOpts, origin: true });
    }

    return callback(new Error('Origin not allowed by CORS policy'));
  });
}

export function getClientIp(req) {
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 128);
}

export function hashIp(ip) {
  return crypto
    .createHmac('sha256', env.sessionSecret)
    .update(String(ip || 'unknown'))
    .digest('hex')
    .slice(0, 24);
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length <= 160;
}

export function cleanText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function slugify(text) {
  return cleanText(text, 100)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function detectUploadFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  // GLB: glTF
  if (buffer.subarray(0, 4).toString('ascii') === 'glTF') {
    return { ext: '.glb', mime: 'model/gltf-binary' };
  }
  return null;
}
