import { GoogleGenAI } from "@google/genai";

let model: any = null;

if (process.env.GEMINI_API_KEY) {
  try {
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    model = (genAI as any).getGenerativeModel({ model: "gemini-2.0-flash" });
  } catch (e) {
    console.warn("Failed to initialize AI model:", e);
  }
}

export async function analyzeStats(stats: string) {
  if (!model) {
    return "AI analysis disabled. (No GEMINI_API_KEY detected)";
  }
  const prompt = `Analyze these server stats and provide a friendly status summary: ${stats}`;
  const result = await model.generateContent(prompt);
  return result.response.text();
}
