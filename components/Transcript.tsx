import React, { useRef, useEffect } from 'react';
import { Subtitle } from '../types';
import { PlayIcon } from './Icons';

interface TranscriptProps {
  subtitles: Subtitle[];
  currentTime: number;
  onSubtitleClick: (startTime: number) => void;
}

const Transcript: React.FC<TranscriptProps> = ({ subtitles, currentTime, onSubtitleClick }) => {
  const activeItemRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to active item
  useEffect(() => {
    if (activeItemRef.current && containerRef.current) {
      const container = containerRef.current;
      const element = activeItemRef.current;
      
      const elementTop = element.offsetTop;
      const elementHeight = element.offsetHeight;
      const containerHeight = container.clientHeight;
      const containerScrollTop = container.scrollTop;
      
      // If element is out of view, scroll to it
      if (elementTop < containerScrollTop || elementTop + elementHeight > containerScrollTop + containerHeight) {
        container.scrollTo({
          top: elementTop - containerHeight / 2 + elementHeight / 2,
          behavior: 'smooth'
        });
      }
    }
  }, [currentTime]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (subtitles.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500 p-8 text-center border-2 border-dashed border-slate-700 rounded-xl">
        <p>No subtitles generated yet.</p>
        <p className="text-sm mt-2">Upload a file and click "Generate Subtitles".</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden">
      <div className="p-4 border-b border-slate-700 bg-slate-800/80 backdrop-blur">
        <h2 className="text-lg font-semibold text-white">Transcript</h2>
        <p className="text-xs text-slate-400">{subtitles.length} segments found</p>
      </div>
      
      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto scrollbar-thin p-2 space-y-1"
      >
        {subtitles.map((sub, index) => {
          const isActive = currentTime >= sub.startTime && currentTime <= sub.endTime;
          return (
            <div
              key={index}
              ref={isActive ? activeItemRef : null}
              onClick={() => onSubtitleClick(sub.startTime)}
              className={`
                group flex items-start p-3 rounded-lg cursor-pointer transition-all duration-200
                ${isActive 
                  ? 'bg-blue-600/20 border-l-4 border-blue-500 shadow-md' 
                  : 'hover:bg-slate-700/50 border-l-4 border-transparent'}
              `}
            >
              <div className="flex-shrink-0 mr-3 mt-1">
                <span className={`text-xs font-mono px-1.5 py-0.5 rounded ${isActive ? 'bg-blue-500/20 text-blue-300' : 'bg-slate-700 text-slate-400'}`}>
                  {formatTime(sub.startTime)}
                </span>
              </div>
              <div className="flex-1">
                <p className={`text-sm leading-relaxed ${isActive ? 'text-white font-medium' : 'text-slate-300 group-hover:text-slate-200'}`}>
                  {sub.text}
                </p>
                {sub.translation && (
                  <p className={`text-sm leading-relaxed mt-1 ${isActive ? 'text-blue-200' : 'text-slate-400 group-hover:text-slate-300'}`}>
                    {sub.translation}
                  </p>
                )}
              </div>
              <div className={`opacity-0 group-hover:opacity-100 transition-opacity ${isActive ? 'opacity-100' : ''}`}>
                 <PlayIcon className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Transcript;