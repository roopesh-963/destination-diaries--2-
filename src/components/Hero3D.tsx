import React, { useEffect, useRef, useState } from 'react';

const PRIMARY_VIDEO = '/videos/e4905a29808a919e39c1c0d3e3e0cf3a.mp4';
const FALLBACK_VIDEO = '/travel.mp4';

export const Hero3D = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoSrc, setVideoSrc] = useState(PRIMARY_VIDEO);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const playAttempt = video.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        // Ignore autoplay rejection in restrictive browser modes.
      });
    }
  }, [videoSrc]);

  return (
    <div className="absolute inset-0 -z-10 overflow-hidden">
      <video
        ref={videoRef}
        key={videoSrc}
        className="h-full w-full object-cover"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        onError={() => {
          if (videoSrc !== FALLBACK_VIDEO) {
            setVideoSrc(FALLBACK_VIDEO);
          }
        }}
      >
        <source src={videoSrc} type="video/mp4" />
      </video>
      <div className="pointer-events-none absolute inset-0 bg-slate-950/55" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/30 via-slate-950/45 to-slate-950/80" />
    </div>
  );
};
