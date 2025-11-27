import React, { useState } from 'react';
import VideoPlayer from './components/VideoPlayer';
import Transcript from './components/Transcript';
import { UploadIcon, CopyIcon, CheckIcon, SparklesIcon, DownloadIcon } from './components/Icons';
import { generateSubtitles } from './services/geminiService';
import { Subtitle, ProcessingState, VideoMetadata } from './types';
import { jsPDF } from 'jspdf';

const App: React.FC = () => {
  const [processingState, setProcessingState] = useState<ProcessingState>(ProcessingState.IDLE);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoMeta, setVideoMeta] = useState<VideoMetadata | null>(null);
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Handle file selection
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (videoMeta && videoMeta.url) {
        URL.revokeObjectURL(videoMeta.url);
      }
      const url = URL.createObjectURL(file);
      setVideoFile(file);
      setVideoMeta({
        name: file.name,
        size: file.size,
        type: file.type,
        url: url
      });
      setSubtitles([]);
      setProcessingState(ProcessingState.IDLE);
      setErrorMsg(null);
    }
  };

  // Trigger Gemini processing
  const handleGenerate = async () => {
    if (!videoFile) return;

    // Warning for large files due to browser limitations
    if (videoFile.size > 25 * 1024 * 1024) {
      setErrorMsg("Warning: File is large (>25MB). Browser processing may be slow or fail depending on memory.");
    }

    try {
      setProcessingState(ProcessingState.GENERATING);
      setErrorMsg(null);
      
      const generatedSubtitles = await generateSubtitles(videoFile);
      setSubtitles(generatedSubtitles);
      setProcessingState(ProcessingState.COMPLETE);
    } catch (err: any) {
      console.error(err);
      setProcessingState(ProcessingState.ERROR);
      setErrorMsg(err.message || "Failed to generate subtitles. Please check your API key and try again.");
    }
  };

  // Video seeking via Transcript
  const handleSeek = (time: number) => {
    if ((window as any).seekVideoTo) {
      (window as any).seekVideoTo(time);
    }
  };

  // Copy all text
  const handleCopyText = () => {
    const fullText = subtitles.map(s => s.text).join('\n');
    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Export as TXT
  const handleExportTxt = () => {
    const fullText = subtitles.map(s => `[${formatTime(s.startTime)} - ${formatTime(s.endTime)}] ${s.text}`).join('\n');
    const blob = new Blob([fullText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoMeta?.name.split('.')[0]}_transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Export as PDF
  const handleExportPdf = () => {
    const doc = new jsPDF();
    const margin = 15;
    const lineHeight = 7;
    let cursorY = 20;
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const maxWidth = pageWidth - (margin * 2);

    // Title
    doc.setFontSize(16);
    doc.text("Transcript", margin, cursorY);
    cursorY += 10;
    
    // Metadata
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`File: ${videoMeta?.name}`, margin, cursorY);
    cursorY += 15;

    // Content
    doc.setFontSize(11);
    doc.setTextColor(0);

    subtitles.forEach((sub) => {
      const timestamp = `[${formatTime(sub.startTime)} - ${formatTime(sub.endTime)}]`;
      const text = `${timestamp}  ${sub.text}`;
      
      const lines = doc.splitTextToSize(text, maxWidth);
      
      // Check for page break
      if (cursorY + (lines.length * lineHeight) > pageHeight - margin) {
        doc.addPage();
        cursorY = margin;
      }
      
      doc.text(lines, margin, cursorY);
      cursorY += (lines.length * lineHeight) + 2; // +2 for paragraph spacing
    });

    doc.save(`${videoMeta?.name.split('.')[0]}_transcript.pdf`);
  };

  const hasSubtitles = subtitles.length > 0;
  const isAudio = videoMeta?.type.startsWith('audio/');

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-blue-500/30">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
              <SparklesIcon className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">
              AutoSub
            </h1>
          </div>
          <div className="text-xs font-mono text-slate-500 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Gemini 2.5 Flash Ready
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 flex flex-col gap-6">
        
        {/* Upload Section (visible if no file) */}
        {!videoFile && (
          <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-700 rounded-2xl bg-slate-800/30 hover:bg-slate-800/50 transition-colors group p-12 text-center">
            <div className="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center mb-6 shadow-xl group-hover:scale-110 transition-transform duration-300">
              <UploadIcon className="w-10 h-10 text-blue-400" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Upload File to Start</h2>
            <p className="text-slate-400 max-w-md mx-auto mb-8">
              Select a video or audio file to automatically transcribe and generate subtitles using AI.
            </p>
            <label className="relative cursor-pointer">
              <span className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 px-8 rounded-full shadow-lg shadow-blue-500/20 transition-all active:scale-95 inline-flex items-center gap-2">
                <UploadIcon className="w-5 h-5" />
                Select File
              </span>
              <input 
                type="file" 
                accept="video/*,audio/*" 
                onChange={handleFileChange} 
                className="hidden" 
              />
            </label>
          </div>
        )}

        {/* Editor Interface */}
        {videoFile && videoMeta && (
          <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-140px)] min-h-[600px]">
            
            {/* Left Column: Video & Controls */}
            <div className="flex-1 flex flex-col gap-4">
              <div className="bg-slate-800 rounded-xl p-4 flex items-center justify-between border border-slate-700">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="w-10 h-10 bg-slate-700 rounded-lg flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-slate-400 uppercase">
                      {isAudio ? 'AUD' : 'VID'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium truncate text-white">{videoMeta.name}</p>
                    <p className="text-xs text-slate-400">{(videoMeta.size / (1024 * 1024)).toFixed(2)} MB</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer text-xs text-blue-400 hover:text-blue-300 font-medium px-3 py-1.5 rounded-md hover:bg-blue-500/10 transition-colors">
                    Change File
                    <input type="file" accept="video/*,audio/*" onChange={handleFileChange} className="hidden" />
                  </label>
                  
                  {!hasSubtitles && (
                    <button
                      onClick={handleGenerate}
                      disabled={processingState === ProcessingState.GENERATING}
                      className={`
                        flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-all
                        ${processingState === ProcessingState.GENERATING 
                          ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                          : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20'}
                      `}
                    >
                      {processingState === ProcessingState.GENERATING ? (
                        <>
                          <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Processing...
                        </>
                      ) : (
                        <>
                          <SparklesIcon className="w-4 h-4" />
                          Generate Subtitles
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <VideoPlayer 
                url={videoMeta.url}
                mimeType={videoMeta.type}
                subtitles={subtitles} 
                currentTime={currentTime}
                onTimeUpdate={setCurrentTime}
                onLoadedMetadata={() => {}}
              />
              
              {errorMsg && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-200 p-4 rounded-lg text-sm">
                  {errorMsg}
                </div>
              )}
              
              {hasSubtitles && (
                <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 flex-1 overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Full Text</h3>
                    
                    <div className="flex items-center gap-2">
                       <div className="flex gap-1 mr-2 border-r border-slate-700 pr-2">
                          <button 
                            onClick={handleExportTxt}
                            className="text-xs flex items-center gap-1 text-slate-400 hover:text-white transition-colors px-2 py-1 rounded hover:bg-slate-700"
                            title="Download TXT"
                          >
                            <DownloadIcon className="w-3 h-3" /> TXT
                          </button>
                          <button 
                            onClick={handleExportPdf}
                            className="text-xs flex items-center gap-1 text-slate-400 hover:text-white transition-colors px-2 py-1 rounded hover:bg-slate-700"
                            title="Download PDF"
                          >
                            <DownloadIcon className="w-3 h-3" /> PDF
                          </button>
                       </div>

                      <button 
                        onClick={handleCopyText}
                        className="text-xs flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors px-2 py-1 rounded hover:bg-slate-700"
                      >
                        {copied ? <CheckIcon className="w-3 h-3 text-emerald-400" /> : <CopyIcon className="w-3 h-3" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <textarea 
                    readOnly
                    className="w-full h-full bg-slate-900/50 border border-slate-700 rounded-lg p-3 text-sm text-slate-300 resize-none focus:outline-none focus:border-blue-500/50"
                    value={subtitles.map(s => s.text).join(' ')}
                  />
                </div>
              )}
            </div>

            {/* Right Column: Interactive Transcript */}
            <div className="w-full lg:w-96 shrink-0 h-full flex flex-col">
              <Transcript 
                subtitles={subtitles} 
                currentTime={currentTime} 
                onSubtitleClick={handleSeek}
              />
            </div>

          </div>
        )}
      </main>
    </div>
  );
};

export default App;