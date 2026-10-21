import { GoogleGenAI } from '@google/genai';

export const defaultModel = 'gemini-3.8-flash';

// Gemini client returning parsed JSON that follows `schema`. Rate limits and
// temporary server errors are retried with a growing delay.
export function createGeminiClient({ apiKey = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || defaultModel,
  attempts = 4, retryDelayMs = 10_000 } = {}) {
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY. Add GEMINI_API_KEY=... to backend/.env.');
  const ai = new GoogleGenAI({ apiKey });
  return {
    model,
    async generateJson(prompt, schema) {
      for (let attempt = 1; ; attempt += 1) {
        try {
          const response = await ai.models.generateContent({ model, contents: prompt,
            config: { responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0 } });
          return JSON.parse(response.text);
        } catch (error) {
          if (attempt >= attempts || ![429, 500, 503].includes(error.status)) throw error;
          const delay = retryDelayMs * attempt;
          console.error(`Gemini returned ${error.status}, retrying in ${delay / 1000}s...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    },
  };
}
