import React, { useRef, useEffect, useState } from 'react';
import { Subtitle } from '../types';
import { AudioIcon } from './Icons';

interface VideoPlayerProps {
  url: string;
  mimeType: string;
  subtitles: Subtitle[];
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  onLoadedMetadata: (duration: number) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  url, 
  mimeType,
  subtitles, 
  currentTime,
  onTimeUpdate,
  onLoadedMetadata 
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentSubtitle, setCurrentSubtitle] = useState<Subtitle | null>(null);

  const isAudio = mimeType.startsWith('audio/');

  useEffect(() => {
    // Find subtitle matching current time
    const match = subtitles.find(
      (sub) => currentTime >= sub.startTime && currentTime <= sub.endTime
    );
    setCurrentSubtitle(match || null);
  }, [currentTime, subtitles]);

  // Sync video time to parent state when video plays
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      onTimeUpdate(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      onLoadedMetadata(videoRef.current.duration);
    }
  };

  // Expose function to seek
  useEffect(() => {
    (window as any).seekVideoTo = (time: number) => {
      if (videoRef.current) {
        videoRef.current.currentTime = time;
        videoRef.current.play();
      }
    };
    return () => {
      delete (window as any).seekVideoTo;
    };
  }, []);

  return (
    <div className="relative w-full bg-black rounded-xl overflow-hidden shadow-2xl group flex flex-col justify-center min-h-[300px]">
      {isAudio && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30">
          <AudioIcon className="w-32 h-32 text-slate-500" />
        </div>
      )}
      
      <video
        ref={videoRef}
        className={`w-full ${isAudio ? 'h-16 mt-auto mb-4 px-4' : 'h-auto max-h-[70vh] object-contain'}`}
        src={url}
        controls
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
      />
      
      {/* Subtitle Overlay (Only for video, or centered for audio?) */}
      {/* For audio, we might still want to see the active text clearly, let's keep it but adjust position if needed */}
      {currentSubtitle && (
        <div className={`absolute left-0 right-0 px-8 text-center pointer-events-none transition-opacity duration-200 ${isAudio ? 'bottom-24' : 'bottom-16'}`}>
          <span className="inline-block bg-black/60 backdrop-blur-sm text-white text-lg md:text-xl px-4 py-2 rounded-lg shadow-lg">
            {currentSubtitle.text}
          </span>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;