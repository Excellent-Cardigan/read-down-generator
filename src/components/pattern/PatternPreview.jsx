import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ImageIcon, ArrowLeft, ArrowRight, Loader2, Download, X, List, ChevronUp, ChevronDown } from 'lucide-react';
import PropTypes from 'prop-types';

const CHANNEL_BY_SIZE_KEY = {
  '2000x380': 'Web',
  '1200x628': 'Web',
  '1080x1080': 'Email',
  '1080x1350': 'Social',
  '1080x1920': 'Social',
};

const RAIL_CAPTION_HEIGHT = 44;

function greatestCommonDivisor(firstNumber, secondNumber) {
  return secondNumber === 0 ? firstNumber : greatestCommonDivisor(secondNumber, firstNumber % secondNumber);
}

function formatAspectRatio(width, height) {
  const divisor = greatestCommonDivisor(width, height);
  const reducedWidth = width / divisor;
  const reducedHeight = height / divisor;
  if (reducedWidth <= 20 && reducedHeight <= 20) {
    return `${reducedWidth}:${reducedHeight}`;
  }
  return `${(width / height).toFixed(2)}:1`;
}

function formatFileSize(byteCount) {
  if (byteCount >= 1024 * 1024) return `${(byteCount / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(byteCount / 1024)} KB`;
}

function downloadPreviewItem(previewItem) {
  const downloadLink = document.createElement('a');
  downloadLink.href = previewItem.src;
  downloadLink.download = `pattern-${previewItem.id}.png`;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
}

const PatternPreview = React.memo(function PatternPreview({ patterns, isRendering, selectedSizeKey, sizes, collections, onActiveSizeKeyChange, emailVariant, selectedGenre }) {
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [lightboxScale, setLightboxScale] = useState('fit');
  const [isSpecsDrawerOpen, setIsSpecsDrawerOpen] = useState(false);
  const [railViewportHeight, setRailViewportHeight] = useState(0);
  const [railScrollState, setRailScrollState] = useState({ thumbStart: 0, thumbSize: 1, isAtStart: true, isAtEnd: true });
  const [fileDetailsById, setFileDetailsById] = useState({});
  const [railViewportElement, setRailViewportElement] = useState(null);
  const railViewportRef = useRef(null);
  const requestedFileSourcesRef = useRef(new Set());

  const attachRailViewport = useCallback((element) => {
    railViewportRef.current = element;
    setRailViewportElement(element);
  }, []);

  const isCollection = !!collections[selectedSizeKey];
  const patternKeys = useMemo(() => isCollection ? (collections[selectedSizeKey]?.sizes || []).map(s => `${s.width}x${s.height}`) : [selectedSizeKey], [isCollection, collections, selectedSizeKey]);
  const selectionName = collections[selectedSizeKey]?.name || sizes[selectedSizeKey]?.name || selectedSizeKey;

  const previewItems = useMemo(() => {
    const sizeList = isCollection ? collections[selectedSizeKey].sizes : [sizes[selectedSizeKey]].filter(Boolean);
    return sizeList.flatMap((size) => {
      const sizeKey = `${size.width}x${size.height}`;
      const sharedDetails = {
        sizeKey,
        dimensions: `${size.width}×${size.height}`,
        width: size.width,
        height: size.height,
        ratio: formatAspectRatio(size.width, size.height),
        channel: CHANNEL_BY_SIZE_KEY[sizeKey] || '—',
      };
      if (emailVariant === 'both' && sizeKey === '1080x1080') {
        return [
          { ...sharedDetails, id: `${sizeKey}-text`, label: `${size.name} — Text`, src: patterns[`${sizeKey}-text`] },
          { ...sharedDetails, id: `${sizeKey}-books`, label: `${size.name} — Books`, src: patterns[`${sizeKey}-books`] },
        ];
      }
      return [{ ...sharedDetails, id: sizeKey, label: size.name, src: patterns[sizeKey] }];
    })
      .filter((previewItem) => Boolean(previewItem.src))
      .sort((firstItem, secondItem) => (firstItem.width / firstItem.height) - (secondItem.width / secondItem.height));
  }, [isCollection, collections, selectedSizeKey, sizes, emailVariant, patterns]);

  const safeActiveIndex = activePreviewIndex < previewItems.length ? activePreviewIndex : 0;
  const activePreviewItem = previewItems[safeActiveIndex];

  const activeSizeKey = activePreviewItem?.sizeKey || patternKeys[0];
  useEffect(() => {
    if (onActiveSizeKeyChange) {
      onActiveSizeKeyChange(activeSizeKey);
    }
  }, [activeSizeKey, onActiveSizeKeyChange]);

  useEffect(() => {
    setActivePreviewIndex(0);
    setLightboxIndex(null);
  }, [selectedSizeKey]);

  const updateRailScrollState = useCallback(() => {
    const railViewport = railViewportRef.current;
    if (!railViewport) return;
    const { scrollLeft, scrollWidth, clientWidth } = railViewport;
    setRailScrollState({
      thumbStart: scrollWidth > 0 ? scrollLeft / scrollWidth : 0,
      thumbSize: scrollWidth > 0 ? Math.min(clientWidth / scrollWidth, 1) : 1,
      isAtStart: scrollLeft <= 1,
      isAtEnd: scrollLeft + clientWidth >= scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    if (!railViewportElement) return undefined;
    const resizeObserver = new ResizeObserver(() => {
      setRailViewportHeight(railViewportElement.clientHeight);
      updateRailScrollState();
    });
    resizeObserver.observe(railViewportElement);
    return () => resizeObserver.disconnect();
  }, [railViewportElement, updateRailScrollState]);

  useEffect(() => {
    updateRailScrollState();
  }, [previewItems, railViewportHeight, updateRailScrollState]);

  useEffect(() => {
    if (!isSpecsDrawerOpen) return;
    previewItems.forEach((previewItem) => {
      if (requestedFileSourcesRef.current.has(previewItem.src)) return;
      requestedFileSourcesRef.current.add(previewItem.src);
      fetch(previewItem.src)
        .then((response) => response.blob())
        .then((imageBlob) => {
          setFileDetailsById((currentDetails) => ({
            ...currentDetails,
            [previewItem.id]: {
              src: previewItem.src,
              size: imageBlob.size,
              format: (imageBlob.type.split('/')[1] || 'png').toUpperCase(),
            },
          }));
        })
        .catch(() => {
          requestedFileSourcesRef.current.delete(previewItem.src);
        });
    });
  }, [isSpecsDrawerOpen, previewItems]);

  const scrollRailBy = useCallback((direction) => {
    const railViewport = railViewportRef.current;
    if (!railViewport) return;
    railViewport.scrollBy({ left: direction * railViewport.clientWidth * 0.8, behavior: 'smooth' });
  }, []);

  const openLightbox = useCallback((itemIndex) => {
    setActivePreviewIndex(itemIndex);
    setLightboxScale('fit');
    setLightboxIndex(itemIndex);
  }, []);

  const stepLightbox = useCallback((direction) => {
    if (lightboxIndex === null || previewItems.length === 0) return;
    const nextIndex = (lightboxIndex + direction + previewItems.length) % previewItems.length;
    setActivePreviewIndex(nextIndex);
    setLightboxIndex(nextIndex);
  }, [lightboxIndex, previewItems.length]);

  const handleLightboxKeyDown = useCallback((event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepLightbox(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepLightbox(-1);
    }
  }, [stepLightbox]);

  const lightboxItem = lightboxIndex !== null ? previewItems[lightboxIndex] : null;
  const railAssetHeight = Math.max(railViewportHeight - RAIL_CAPTION_HEIGHT, 120);
  const hasPreviewItems = !isRendering && previewItems.length > 0;

  return (
    <main className="pc-pattern-preview w-full md:w-2/3 lg:w-3/4 bg-background p-4 md:p-6 flex flex-col h-screen sticky top-0"
      style={{ contain: 'layout paint' }}
    >
      <div className="pc-pattern-carousel relative w-full h-full flex flex-col gap-6 p-7 bg-card rounded-3xl shadow-sm overflow-hidden">
        {hasPreviewItems && (
          <div className="pc-preview-header flex items-center justify-between gap-4 flex-shrink-0">
            <div className="flex items-baseline gap-3 min-w-0">
              <h2 className="text-xl font-bold tracking-[-0.01em] text-foreground truncate">{selectionName}</h2>
              <span className="text-[13px] text-muted-foreground whitespace-nowrap">
                {previewItems.length} {previewItems.length === 1 ? 'asset' : 'assets'}{selectedGenre ? ` · ${selectedGenre}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsSpecsDrawerOpen((isOpen) => !isOpen)}
              aria-expanded={isSpecsDrawerOpen}
              className={`pc-specs-btn flex items-center gap-2 h-[38px] px-4 rounded-full text-[13px] font-medium transition-colors ${isSpecsDrawerOpen ? 'bg-[#473f39e6] text-white' : 'border border-border text-foreground hover:bg-muted'}`}
            >
              <List className="w-3.5 h-3.5" />
              Specs
              {isSpecsDrawerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {isRendering ? (
            <motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground">
               <Loader2 className="h-16 w-16 animate-spin text-primary"/>
               <p className="text-xl font-medium">Generating your masterpiece...</p>
               <p>This may take a moment.</p>
            </motion.div>
          ) : previewItems.length > 0 ? (
            <motion.div key="rail" className="flex-1 min-h-0 flex flex-col gap-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="pc-rail-wrapper relative flex-1 min-h-0">
                <div
                  ref={attachRailViewport}
                  onScroll={updateRailScrollState}
                  className="pc-rail-viewport h-full overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  <div className="pc-rail flex gap-4 h-full w-max">
                    {previewItems.map((previewItem, itemIndex) => {
                      const railAssetWidth = Math.round(railAssetHeight * (previewItem.width / previewItem.height));
                      return (
                        <div key={previewItem.id} className="pc-rail-item flex flex-col gap-2.5 flex-shrink-0" style={{ width: `${railAssetWidth}px` }}>
                          <button
                            type="button"
                            onClick={() => openLightbox(itemIndex)}
                            className="pc-rail-asset block rounded-lg overflow-hidden cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            style={{ width: `${railAssetWidth}px`, height: `${railAssetHeight}px` }}
                            aria-label={`View ${previewItem.label} larger`}
                          >
                            <img src={previewItem.src} alt={previewItem.label} className="w-full h-full object-contain" />
                          </button>
                          <div className="pc-rail-caption flex items-center justify-between gap-2 min-w-0">
                            <p className="text-[13px] font-semibold text-foreground truncate">
                              {previewItem.label} <span className="font-normal text-muted-foreground">{previewItem.dimensions}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => downloadPreviewItem(previewItem)}
                              className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-full text-foreground hover:bg-muted"
                              aria-label={`Download ${previewItem.label}`}
                              title="Download this size"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {!railScrollState.isAtEnd && (
                  <div className="pc-rail-fade pointer-events-none absolute top-0 right-0 h-full w-[140px] bg-gradient-to-l from-card to-transparent" />
                )}
              </div>

              {railScrollState.thumbSize < 1 && (
                <div className="pc-rail-footer flex items-center gap-4 flex-shrink-0">
                  <div className="relative flex-1 h-1 rounded-full bg-muted">
                    <div
                      className="absolute top-0 h-1 rounded-full bg-foreground"
                      style={{ left: `${railScrollState.thumbStart * 100}%`, width: `${railScrollState.thumbSize * 100}%` }}
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollRailBy(-1)}
                      disabled={railScrollState.isAtStart}
                      className="w-8 h-8 flex items-center justify-center rounded-full border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent"
                      aria-label="Scroll left"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRailBy(1)}
                      disabled={railScrollState.isAtEnd}
                      className="w-8 h-8 flex items-center justify-center rounded-full bg-foreground text-background hover:opacity-90 disabled:opacity-40"
                      aria-label="Scroll right"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="placeholder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground">
              <div className="w-24 h-24 mx-auto mb-4 bg-primary/10 rounded-full flex items-center justify-center">
                <ImageIcon className="h-12 w-12 text-primary" />
              </div>
              <p className="mt-4 text-xl font-semibold">Your pattern will appear here.</p>
              <p>Configure your settings and click &quot;Render&quot;.</p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {hasPreviewItems && isSpecsDrawerOpen && (
            <motion.div
              key="specs-drawer"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25, ease: 'easeOut' }}
              className="pc-specs-drawer absolute inset-x-0 bottom-0 z-20 h-[55%] flex flex-col gap-3 px-7 pt-3 pb-5 bg-card border-t border-border shadow-[0_-12px_32px_rgba(71,63,57,0.12)]"
            >
              <div className="flex justify-center flex-shrink-0">
                <div className="w-10 h-1 rounded-full bg-border" />
              </div>
              <div className="flex items-center justify-between flex-shrink-0">
                <h3 className="text-base font-bold text-foreground">Spec sheet</h3>
                <button
                  type="button"
                  onClick={() => setIsSpecsDrawerOpen(false)}
                  className="w-[30px] h-[30px] flex items-center justify-center rounded-full bg-background text-foreground hover:bg-muted"
                  aria-label="Close spec sheet"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="pc-specs-table flex-1 min-h-0 overflow-y-auto">
                <div className="pc-specs-head sticky top-0 z-10 flex items-center gap-5 pb-2.5 bg-card border-b border-border text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                  <span className="w-[120px] flex-shrink-0">Preview</span>
                  <span className="flex-1 min-w-[140px]">Asset</span>
                  <span className="w-[110px] flex-shrink-0">Pixels</span>
                  <span className="w-[70px] flex-shrink-0">Ratio</span>
                  <span className="w-[80px] flex-shrink-0">Channel</span>
                  <span className="w-[110px] flex-shrink-0">File</span>
                  <span className="w-[34px] flex-shrink-0 text-right">Get</span>
                </div>
                {previewItems.map((previewItem, itemIndex) => {
                  const fileDetails = fileDetailsById[previewItem.id];
                  return (
                    <div key={previewItem.id} className="pc-specs-row flex items-center gap-5 py-3 border-b border-muted">
                      <button
                        type="button"
                        onClick={() => openLightbox(itemIndex)}
                        className="w-[120px] h-[72px] flex-shrink-0 flex items-center justify-center rounded-md bg-background cursor-zoom-in"
                        aria-label={`View ${previewItem.label} larger`}
                      >
                        <img src={previewItem.src} alt="" className="max-w-full max-h-full object-contain" />
                      </button>
                      <span className="flex-1 min-w-[140px] text-[15px] font-semibold text-foreground truncate">{previewItem.label}</span>
                      <span className="w-[110px] flex-shrink-0 font-mono text-[13px] text-foreground">{previewItem.dimensions}</span>
                      <span className="w-[70px] flex-shrink-0 font-mono text-[13px] text-muted-foreground">{previewItem.ratio}</span>
                      <span className="w-[80px] flex-shrink-0 text-[13px] text-muted-foreground">{previewItem.channel}</span>
                      <span className="w-[110px] flex-shrink-0 text-[13px] text-muted-foreground">
                        {fileDetails && fileDetails.src === previewItem.src ? `${fileDetails.format} · ${formatFileSize(fileDetails.size)}` : '…'}
                      </span>
                      <div className="w-[34px] flex-shrink-0 flex justify-end">
                        <button
                          type="button"
                          onClick={() => downloadPreviewItem(previewItem)}
                          className="w-[34px] h-[34px] flex items-center justify-center rounded-full border border-border text-foreground hover:bg-muted"
                          aria-label={`Download ${previewItem.label}`}
                          title="Download this size"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <DialogPrimitive.Root open={lightboxItem !== null} onOpenChange={(isOpen) => { if (!isOpen) setLightboxIndex(null); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="pc-lightbox-overlay fixed inset-0 z-50 bg-black/85" />
          <DialogPrimitive.Content
            onKeyDown={handleLightboxKeyDown}
            className="pc-lightbox fixed inset-0 z-50 flex flex-col focus:outline-none"
          >
            {lightboxItem && (
              <>
                <div className="pc-lightbox-bar flex items-center justify-between gap-4 px-4 py-3 text-white">
                  <div className="min-w-0">
                    <DialogPrimitive.Title className="text-sm md:text-base font-medium truncate">{lightboxItem.label}</DialogPrimitive.Title>
                    <DialogPrimitive.Description className="text-xs text-white/60">
                      {lightboxItem.dimensions}{previewItems.length > 1 ? ` · ${lightboxIndex + 1} of ${previewItems.length}` : ''}
                    </DialogPrimitive.Description>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="flex items-center gap-1 p-1 rounded-full bg-white/10">
                      <button
                        type="button"
                        onClick={() => setLightboxScale('fit')}
                        aria-pressed={lightboxScale === 'fit'}
                        className={`h-7 px-3 rounded-full text-xs font-medium transition-colors ${lightboxScale === 'fit' ? 'bg-white text-black' : 'text-white hover:bg-white/20'}`}
                      >
                        Fit
                      </button>
                      <button
                        type="button"
                        onClick={() => setLightboxScale('actual')}
                        aria-pressed={lightboxScale === 'actual'}
                        className={`h-7 px-3 rounded-full text-xs font-medium transition-colors ${lightboxScale === 'actual' ? 'bg-white text-black' : 'text-white hover:bg-white/20'}`}
                      >
                        100%
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadPreviewItem(lightboxItem)}
                      className="h-9 w-9 flex items-center justify-center rounded-full text-white hover:bg-white/20"
                      aria-label="Download this size"
                      title="Download this size"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <DialogPrimitive.Close className="h-9 w-9 flex items-center justify-center rounded-full text-white hover:bg-white/20" aria-label="Close">
                      <X className="w-5 h-5" />
                    </DialogPrimitive.Close>
                  </div>
                </div>

                <div
                  className={`pc-lightbox-stage relative flex-1 min-h-0 flex ${lightboxScale === 'fit' ? 'overflow-hidden p-4 md:p-8' : 'overflow-auto'}`}
                  onClick={(event) => { if (event.target === event.currentTarget) setLightboxIndex(null); }}
                >
                  <img
                    src={lightboxItem.src}
                    alt={lightboxItem.label}
                    className={`m-auto ${lightboxScale === 'fit' ? 'max-w-full max-h-full object-contain' : 'max-w-none'}`}
                    style={lightboxScale === 'actual' ? { width: `${lightboxItem.width}px` } : undefined}
                  />
                </div>

                {previewItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepLightbox(-1)}
                      className="pc-lightbox-prev fixed left-4 top-1/2 -translate-y-1/2 h-12 w-12 flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-white hover:text-black"
                      aria-label="Previous"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepLightbox(1)}
                      className="pc-lightbox-next fixed right-4 top-1/2 -translate-y-1/2 h-12 w-12 flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-white hover:text-black"
                      aria-label="Next"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </main>
  );
});

PatternPreview.propTypes = {
  patterns: PropTypes.object.isRequired,
  isRendering: PropTypes.bool.isRequired,
  selectedSizeKey: PropTypes.string.isRequired,
  sizes: PropTypes.object.isRequired,
  collections: PropTypes.object.isRequired,
  onActiveSizeKeyChange: PropTypes.func,
  emailVariant: PropTypes.string,
  selectedGenre: PropTypes.string,
};

export default PatternPreview;
