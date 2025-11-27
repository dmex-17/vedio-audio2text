import { GoogleGenAI, Type, Schema } from "@google/genai";
import { Subtitle } from "../types";

// Helper to convert File to Base64
const fileToGenerativePart = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      // Remove data URL prefix (e.g., "data:video/mp4;base64,")
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  return {
    inlineData: {
      data: await base64EncodedDataPromise,
      mimeType: file.type,
    },
  };
};

export const generateSubtitles = async (file: File): Promise<Subtitle[]> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const model = "gemini-2.5-flash"; // Optimized for multimodal tasks

  // Define the output schema for strict JSON generation
  const responseSchema: Schema = {
    type: Type.ARRAY,
    description: "A list of subtitle segments synchronized with the audio.",
    items: {
      type: Type.OBJECT,
      properties: {
        startTime: {
          type: Type.NUMBER,
          description: "Start time of the subtitle segment in seconds (float).",
        },
        endTime: {
          type: Type.NUMBER,
          description: "End time of the subtitle segment in seconds (float).",
        },
        text: {
          type: Type.STRING,
          description: "The transcribed text for this segment.",
        },
      },
      required: ["startTime", "endTime", "text"],
    },
  };

  try {
    const mediaPart = await fileToGenerativePart(file);

    const prompt = `
      Analyze the audio in this file (video or audio) and generate accurate subtitles. 
      Transcribe the spoken words faithfully. 
      Detect the language automatically (e.g., Chinese, English).
      Break the subtitles into natural phrasing segments.
      Ensure the timestamps are precise.
    `;

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [mediaPart, { text: prompt }],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        temperature: 0.2, // Low temperature for more factual transcription
      },
    });

    const jsonText = response.text;
    if (!jsonText) {
      throw new Error("No response text generated from Gemini.");
    }

    const subtitles: Subtitle[] = JSON.parse(jsonText);
    return subtitles;

  } catch (error) {
    console.error("Error generating subtitles:", error);
    throw error;
  }
};