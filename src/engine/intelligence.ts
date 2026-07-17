import { GoogleGenAI } from '@google/genai';
import { Trail } from '../schema/trail.js';

export interface Anomaly {
  severity: 'warning' | 'error';
  message: string;
  related_ids: string[];
}

export interface CompressionOperation {
  target_ids: string[];
  summary_breadcrumb: {
    type: 'fact' | 'decision';
    content: string;
  };
}

export async function checkTrail(trail: Trail, apiKey?: string): Promise<Anomaly[]> {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set. Intelligence features require an API key from Google AI Studio. Set it via `export GEMINI_API_KEY='your_key'`.");
  }

  if (trail.breadcrumbs.length > 50) {
    console.warn("Warning: Large trail detected (>50 items). AI analysis may be truncated, slow, or costly.");
  }

  const ai = new GoogleGenAI({ apiKey: key });

  const prompt = `
You are an expert AI reviewing a task ledger called "Breadcrumbs".
Your job is to identify anomalies such as:
1. Contradictions between facts.
2. Assumptions that are highly confident but lack any source or reference.
3. Dead ends that are being ignored or retried.
4. Dangling questions that should have been answered before decisions were made.

Here is the current trail in JSON format:
${JSON.stringify(trail, null, 2)}

Return your analysis as a JSON array of objects, where each object has:
- "severity": "warning" or "error"
- "message": A concise description of the anomaly
- "related_ids": An array of breadcrumb IDs involved

Return ONLY valid JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const text = response.text;
    if (!text) return [];

    const cleanText = text.replace(/^```(?:json)?\n?|\n?```$/g, '').trim();
    const anomalies = JSON.parse(cleanText) as Anomaly[];
    return anomalies;
  } catch (err: unknown) {
    throw new Error(`Failed to check trail: ${(err as Error).message}`);
  }
}

export async function compressTrail(trail: Trail, apiKey?: string): Promise<CompressionOperation[]> {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set. Intelligence features require an API key from Google AI Studio. Set it via `export GEMINI_API_KEY='your_key'`.");
  }

  const ai = new GoogleGenAI({ apiKey: key });

  const prompt = `
You are an AI memory manager for a task ledger called "Breadcrumbs".
Your job is to compress older, related breadcrumbs into fewer, high-density summary breadcrumbs to save context window space.

Here is the current trail:
${JSON.stringify(trail, null, 2)}

Identify groups of breadcrumbs that share a common theme, especially those with status "resolved", "falsified", or "superseded", or older "fact"s.
Create a summary for each group. 

Return your response as a JSON array of compression operations:
[
  {
    "target_ids": ["id1", "id2"],
    "summary_breadcrumb": {
      "type": "fact", // or "decision"
      "content": "A dense summary of what was learned or resolved."
    }
  }
]
Only compress breadcrumbs if it saves space and reduces clutter. Do not compress "active" next_actions or highly critical open questions.
Return ONLY valid JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const text = response.text;
    if (!text) return [];

    const cleanText = text.replace(/^```(?:json)?\n?|\n?```$/g, '').trim();
    const ops = JSON.parse(cleanText) as CompressionOperation[];
    return ops;
  } catch (err: unknown) {
    throw new Error(`Failed to compress trail: ${(err as Error).message}`);
  }
}
