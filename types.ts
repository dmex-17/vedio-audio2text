export interface Subtitle {
  startTime: number;
  endTime: number;
  text: string;
  translation?: string; // Optional translation field
}

export enum ProcessingState {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING', // Processing file locally
  GENERATING = 'GENERATING', // Calling Gemini
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR'
}

export interface VideoMetadata {
  name: string;
  size: number;
  type: string;
  url: string;
}