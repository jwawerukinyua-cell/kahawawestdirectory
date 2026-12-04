import React, { useState, useEffect } from 'react';
import { Youtube, ExternalLink, X, Tv } from 'lucide-react';

export const FloatingKwestTvWidget: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    // Check if user previously dismissed during this session
    const dismissed = sessionStorage.getItem('kwest_tv_widget_dismissed');
    if (dismissed) {
      setIsDismissed(true);
      return;
    }

    // Trigger appearance after user interacts (scrolls > 150px or clicks anywhere in the document)
    const handleInteraction = () => {
      if (!hasInteracted && !isDismissed) {
        setHasInteracted(true);
        // Delay slightly for smooth entrance after interaction
        setTimeout(() => {
          setIsVisible(true);
        }, 1200);
      }
    };

    const handleScroll = () => {
      if (window.scrollY > 150 && !hasInteracted && !isDismissed) {
        setHasInteracted(true);
        setTimeout(() => {
          setIsVisible(true);
        }, 800);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('click', handleInteraction, { once: true });
    window.addEventListener('keydown', handleInteraction, { once: true });

    // Fallback timer: if no interaction after 12 seconds, gently show it
    const timer = setTimeout(() => {
      if (!hasInteracted && !isDismissed) {
        setIsVisible(true);
      }
    }, 12000);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      clearTimeout(timer);
    };
  }, [hasInteracted, isDismissed]);

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsVisible(false);
    setIsDismissed(true);
    sessionStorage.setItem('kwest_tv_widget_dismissed', 'true');
  };

  const handleWatchClick = () => {
    window.open('https://www.youtube.com/@kwest_tv', '_blank', 'noopener,noreferrer');
  };

  if (isDismissed || !isVisible) return null;

  return (
    <div
      id="floating-kwest-tv-widget"
      className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 max-w-[320px] bg-[#1A0101] text-stone-100 rounded-2xl shadow-[0_10px_35px_rgba(0,0,0,0.6)] border border-red-500/50 p-3.5 animate-in fade-in slide-in-from-bottom-4 duration-300 backdrop-blur-xl font-sans"
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-red-950/60">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-red-950 border border-red-500/60 flex items-center justify-center text-amber-300 shadow-xs overflow-hidden">
            <img
              src="/assets/aistudio/kwest_tv_0037b163.png"
              alt="KWEST TV"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h4 className="text-xs font-black text-white tracking-wide uppercase">KWEST TV</h4>
              <span className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-red-700 text-white animate-pulse">
                NEW
              </span>
            </div>
            <span className="text-[10px] text-amber-300 font-mono">@kwest_tv</span>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          className="w-6 h-6 rounded-lg bg-black/40 hover:bg-red-900/50 text-stone-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          title="Dismiss"
          aria-label="Dismiss KWEST TV Nudge"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body Message */}
      <p className="text-[11px] text-stone-300 mb-3 leading-relaxed">
        🎬 Catch local stories, neighborhood highlights &amp; business features on our official YouTube channel! Subscribe for 2027 content.
      </p>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={handleWatchClick}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer"
        >
          <Youtube className="w-3.5 h-3.5 text-white" />
          <span>Subscribe @kwest_tv</span>
          <ExternalLink className="w-3 h-3 text-red-200" />
        </button>
        <button
          onClick={handleDismiss}
          className="px-2.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-300 text-[11px] font-medium border border-red-900/40 transition cursor-pointer"
        >
          Later
        </button>
      </div>
    </div>
  );
};
