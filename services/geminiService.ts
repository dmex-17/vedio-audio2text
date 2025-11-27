import { GoogleGenAI, Type, Schema } from "@google/genai";
import { Subtitle } from "../types";

// Helper to convert File to Base64 (for small files)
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

export const generateSubtitles = async (file: File, targetLanguage?: string): Promise<Subtitle[]> => {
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
        translation: {
          type: Type.STRING,
          description: "The translated text for this segment (if a target language was requested).",
        }
      },
      required: ["startTime", "endTime", "text"],
    },
  };

  let uploadedFileName: string | null = null;

  try {
    let mediaPart;

    // Smart Upload Strategy:
    // For small files (< 20MB), use inline Base64 which is faster and doesn't require quota management.
    // For large files (up to 10GB+), use the Files API.
    if (file.size < 20 * 1024 * 1024) {
      mediaPart = await fileToGenerativePart(file);
    } else {
      console.log("Large file detected, uploading via Files API...");
      
      const uploadResponse = await ai.files.upload({
        file: file,
        config: { 
          displayName: file.name, 
          mimeType: file.type 
        }
      });

      uploadedFileName = uploadResponse.file.name;
      let fileState = uploadResponse.file.state;

      // Poll until the file is active
      while (fileState === 'PROCESSING') {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const freshFile = await ai.files.get({ name: uploadedFileName });
        fileState = freshFile.file.state;
        if (fileState === 'FAILED') {
          throw new Error("File processing failed on Gemini servers.");
        }
      }

      mediaPart = {
        fileData: {
          fileUri: uploadResponse.file.uri,
          mimeType: uploadResponse.file.mimeType,
        },
      };
    }

    let prompt = `
      Analyze the audio in this file (video or audio) and generate accurate subtitles. 
      Transcribe the spoken words faithfully. 
      Detect the language automatically.
      Break the subtitles into natural phrasing segments.
      Ensure the timestamps are precise.
    `;

    if (targetLanguage && targetLanguage !== 'Original') {
      prompt += `
        Additionally, translate the transcribed text into ${targetLanguage}.
        Populate the 'translation' field in the JSON response with this translation.
      `;
    }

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
      // Check for safety blocks or other finish reasons if available in the error context
      const finishReason = response.candidates?.[0]?.finishReason;
      if (finishReason && finishReason !== 'STOP') {
         throw new Error(`Generation blocked. Reason: ${finishReason}`);
      }
      throw new Error("The model returned an empty response.");
    }

    // Sanitize: Sometimes models wrap JSON in markdown blocks despite configuration
    const cleanedJson = jsonText.replace(/```json\n?|```/g, '').trim();

    try {
      const subtitles: Subtitle[] = JSON.parse(cleanedJson);
      return subtitles;
    } catch (parseError) {
      console.error("JSON Parse Error:", parseError);
      console.log("Raw Response:", jsonText);
      throw new Error("Failed to parse the subtitle data. The model response was malformed.");
    }

  } catch (error: any) {
    console.error("Gemini Service Error:", error);

    // Provide more specific user feedback based on common API errors
    let userMessage = "An unexpected error occurred while generating subtitles.";

    if (error.message) {
      const msg = error.message.toLowerCase();
      
      if (msg.includes('401') || msg.includes('api key')) {
        userMessage = "Authentication failed. Please check if your API Key is valid.";
      } else if (msg.includes('403') || msg.includes('permission')) {
        userMessage = "Access denied. Your API Key might not have permissions for this model.";
      } else if (msg.includes('429') || msg.includes('quota') || msg.includes('resource exhausted')) {
        userMessage = "Rate limit exceeded. Please wait a moment before trying again.";
      } else if (msg.includes('503') || msg.includes('overloaded')) {
        userMessage = "The AI service is currently overloaded. Please try again in a few seconds.";
      } else if (msg.includes('safety') || msg.includes('blocked')) {
        userMessage = "The content was blocked by safety filters.";
      } else if (msg.includes('fetch') || msg.includes('network')) {
        userMessage = "Network error. Please check your internet connection.";
      } else {
        // Fallback: pass through the original error message if it's somewhat readable
        userMessage = `Generation failed: ${error.message}`;
      }
    }

    throw new Error(userMessage);
  } finally {
    // Cleanup: Delete the file from Gemini storage if it was uploaded
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
        console.log(`Cleaned up file: ${uploadedFileName}`);
      } catch (cleanupError) {
        console.error("Failed to delete remote file:", cleanupError);
      }
    }
  }
};