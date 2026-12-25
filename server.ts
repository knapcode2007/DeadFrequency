import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/director', async (req, res) => {
  try {
    const { telemetry, nextWave } = req.body ?? {};
    if (!telemetry || typeof nextWave !== 'number') {
      res.status(400).json({ error: 'Missing telemetry or nextWave.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `Analyze the survivor's performance from Wave ${telemetry.waveCompleted} and design Wave ${nextWave}.`,
      `Telemetry JSON: ${JSON.stringify(telemetry)}`,
      `Scaling rules for Wave ${nextWave}:`,
      `- Base walkerCount around ${6 + nextWave * 3}, runnerCount around ${Math.max(1, Math.floor(nextWave * 1.6))}, bruteCount around ${nextWave >= 2 ? Math.floor(nextWave / 2) : 0}.`,
      `- Adapt composition to counter the player: if campingRatio > 0.45, add more runners or heavy_fog/blackout_flicker; if accuracyPercent > 65, increase runners; if damageTaken > 40 or healthRemaining < 40, ease speedMultiplier slightly toward 0.95-1.05.`,
      `- speedMultiplier must be between 0.9 and 1.45.`,
      `- waveTitle must be a gritty 2 to 4 word codename.`,
      `- directorNote must be 1 concise tactical sentence referencing how the player fought and how the horde counters.`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-2.5-flash',
      input: prompt,
      system_instruction:
        'You are the Adaptive Horde Director for Dead Frequency, a noir-apocalypse top-down survival shooter. Output strictly valid JSON matching the schema.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            waveTitle: { type: 'string' },
            directorNote: { type: 'string' },
            walkerCount: { type: 'integer' },
            runnerCount: { type: 'integer' },
            bruteCount: { type: 'integer' },
            speedMultiplier: { type: 'number' },
            hazard: {
              type: 'string',
              enum: ['none', 'blackout_flicker', 'heavy_fog', 'blood_moon'],
            },
          },
          required: [
            'waveTitle',
            'directorNote',
            'walkerCount',
            'runnerCount',
            'bruteCount',
            'speedMultiplier',
            'hazard',
          ],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Empty response from Gemini Director.' });
      return;
    }

    const parsed = JSON.parse(text);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Director request failed.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/forge', async (req, res) => {
  try {
    const { components, modIdea, wave } = req.body ?? {};
    if (!Array.isArray(components) || components.length !== 2) {
      res.status(400).json({ error: 'Exactly 2 scrap components are required.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `Forge an improvised survival weapon from these 2 scavenged scrap components:`,
      `Component A: ${String(components[0])}`,
      `Component B: ${String(components[1])}`,
      modIdea ? `Survivor mod idea: "${String(modIdea).slice(0, 60)}"` : 'No custom mod note provided.',
      `Current wave: ${Number(wave) || 1}.`,
      `Guidelines:`,
      `- Give it a gritty, improvised industrial/noir name (2-4 words).`,
      `- Write 1 punchy sentence description.`,
      `- Balance stats creatively (e.g., high-damage slow cannon, rapid-fire arc carbine, tight cryo-slug rifle, or wide incendiary scattergun).`,
      `- projectileColor should be a vivid hex color matching the specialEffect (amber/red for incendiary, electric cyan for chain_lightning or cryo_slow, emerald/amber for piercing/knockback).`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-2.5-flash',
      input: prompt,
      system_instruction:
        'You are the Improvised Weapon Forge engineer in Dead Frequency. Output strictly valid JSON matching the schema.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            damage: { type: 'integer' },
            fireRateMs: { type: 'integer' },
            spreadDegrees: { type: 'number' },
            projectilesPerShot: { type: 'integer' },
            magSize: { type: 'integer' },
            reloadTimeMs: { type: 'integer' },
            projectileColor: { type: 'string' },
            specialEffect: {
              type: 'string',
              enum: ['chain_lightning', 'incendiary', 'piercing', 'knockback', 'cryo_slow'],
            },
          },
          required: [
            'name',
            'description',
            'damage',
            'fireRateMs',
            'spreadDegrees',
            'projectilesPerShot',
            'magSize',
            'reloadTimeMs',
            'projectileColor',
            'specialEffect',
          ],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Empty response from Gemini Forge.' });
      return;
    }

    const parsed = JSON.parse(text);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Weapon forge request failed.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/radio', async (req, res) => {
  try {
    const { event, wave, healthPercent, weaponName, killStreak, hazard } = req.body ?? {};
    const ai = getGeminiClient();

    const contextLines = [
      `Event: ${String(event || 'wave_start')}`,
      `Wave: ${Number(wave) || 1}`,
      `Survivor HP: ${Math.round(Number(healthPercent) || 100)}%`,
    ];
    if (weaponName) contextLines.push(`Weapon: ${String(weaponName)}`);
    if (typeof killStreak === 'number') contextLines.push(`Kill streak: ${killStreak}`);
    if (hazard && hazard !== 'none') contextLines.push(`Active hazard: ${String(hazard)}`);

    const interaction = await ai.interactions.create({
      model: 'gemini-2.5-flash',
      input: `Generate one terse, tense tactical radio callout from Watchtower-4 for this moment:\n${contextLines.join('\n')}`,
      system_instruction:
        'You are Watchtower-4, a gritty, calm-under-pressure rooftop spotter speaking over shortwave radio during a city-wide zombie blackout. Reply with exactly ONE punchy sentence under 18 words. No quotes, no prefix like "Watchtower-4:", no markdown.',
      store: false,
    });

    const callout = interaction.output_text?.trim();
    if (!callout) {
      res.status(502).json({ error: 'Empty radio response.' });
      return;
    }
    res.json({ callout });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Radio request failed.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Dead Frequency server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
