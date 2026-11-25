import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import { ImageIcon, ArrowLeft, ArrowRight, Loader2, LayoutGrid, Square, Download, Maximize2, X } from 'lucide-react';
import PropTypes from 'prop-types';

const BENTO_AREA_BY_ITEM_ID = {
  '2000x380': 'landing',
  '1200x628': 'homepage',
  '1080x1080': 'email',
  '1080x1080-text': 'emailtext',
  '1080x1080-books': 'emailbooks',
  '1080x1350': 'igpost',
  '1080x1920': 'story',
};

const BENTO_LAYOUTS = {
  'all-sizes': {
    columns: '1fr 1fr 0.75fr',
    rows: '0.7fr 1.3fr 1.3fr',
    areas: ['landing landing story', 'homepage email story', 'igpost igpost story'],
  },
  'all-sizes-both': {
    columns: '1fr 1fr 1fr 0.9fr',
    rows: '0.7fr 1.3fr 1.3fr',
    areas: ['landing landing landing story', 'homepage emailtext emailbooks story', 'igpost igpost igpost story'],
  },
  'read-down-suite': {
    columns: '1.9fr 1fr',
    rows: '0.7fr 1.3fr',
    areas: ['landing landing', 'homepage email'],
  },
  'read-down-suite-both': {
    columns: '1.9fr 1fr 1fr',
    rows: '0.7fr 1.3fr',
    areas: ['landing landing landing', 'homepage emailtext emailbooks'],
  },
};

function downloadPreviewItem(previewItem) {
  const downloadLink = document.createElement('a');
  downloadLink.href = previewItem.src;
  downloadLink.download = `pattern-${previewItem.id}.png`;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
}

const PatternPreview = React.memo(function PatternPreview({ patterns, isRendering, selectedSizeKey, sizes, collections, onActiveSizeKeyChange, emailVariant }) {
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const [viewMode, setViewMode] = useState('grid');
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [lightboxScale, setLightboxScale] = useState('fit');

  const isCollection = !!collections[selectedSizeKey];
  const patternKeys = useMemo(() => isCollection ? (collections[selectedSizeKey]?.sizes || []).map(s => `${s.width}x${s.height}`) : [selectedSizeKey], [isCollection, collections, selectedSizeKey]);

  const previewItems = useMemo(() => {
    const sizeList = isCollection ? collections[selectedSizeKey].sizes : [sizes[selectedSizeKey]].filter(Boolean);
    return sizeList.flatMap((size) => {
      const sizeKey = `${size.width}x${size.height}`;
      const dimensions = `${size.width}×${size.height}`;
      if (emailVariant === 'both' && sizeKey === '1080x1080') {
        return [
          { id: `${sizeKey}-text`, sizeKey, label: `${size.name} — Text`, dimensions, width: size.width, src: patterns[`${sizeKey}-text`] },
          { id: `${sizeKey}-books`, sizeKey, label: `${size.name} — Books`, dimensions, width: size.width, src: patterns[`${sizeKey}-books`] },
        ];
      }
      return [{ id: sizeKey, sizeKey, label: size.name, dimensions, width: size.width, src: patterns[sizeKey] }];
    }).filter((previewItem) => Boolean(previewItem.src));
  }, [isCollection, collections, selectedSizeKey, sizes, emailVariant, patterns]);

  const bentoGridStyle = useMemo(() => {
    const hasEmailVariants = previewItems.some((previewItem) => previewItem.id === '1080x1080-text');
    const bentoLayout = BENTO_LAYOUTS[`${selectedSizeKey}${hasEmailVariants ? '-both' : ''}`];
    if (!bentoLayout) {
      return { gridTemplateColumns: `repeat(${Math.max(previewItems.length, 1)}, minmax(0, 1fr))`, gridTemplateRows: 'minmax(0, 1fr)' };
    }
    return {
      gridTemplateColumns: bentoLayout.columns,
      gridTemplateRows: bentoLayout.rows,
      gridTemplateAreas: bentoLayout.areas.map((areaRow) => `"${areaRow}"`).join(' '),
    };
  }, [previewItems, selectedSizeKey]);

  const hasMultipleItems = previewItems.length > 1;
  const effectiveViewMode = hasMultipleItems ? viewMode : 'single';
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

  const nextPreview = useCallback(() => setActivePreviewIndex(i => (i + 1) % previewItems.length), [previewItems.length]);
  const prevPreview = useCallback(() => setActivePreviewIndex(i => (i - 1 + previewItems.length) % previewItems.length), [previewItems.length]);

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

  return (
    <main className="pc-pattern-preview w-full md:w-2/3 lg:w-3/4 bg-background p-4 md:p-6 flex flex-col items-center justify-center h-screen sticky top-0"
      style={{ contain: 'layout paint' }}
    >
      <div className="pc-pattern-carousel w-full h-full bg-card rounded-3xl shadow-sm flex flex-col items-center justify-center p-4 relative overflow-hidden">
        {!isRendering && hasMultipleItems && (
          <div className="pc-view-toggle absolute top-4 right-4 z-10 flex items-center gap-1 p-1 rounded-full bg-background/80 backdrop-blur-sm border border-border">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors ${viewMode === 'grid' ? 'bg-[#473f39e6] text-white' : 'text-foreground hover:bg-muted'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('single')}
              aria-pressed={viewMode === 'single'}
              className={`flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors ${viewMode === 'single' ? 'bg-[#473f39e6] text-white' : 'text-foreground hover:bg-muted'}`}
            >
              <Square className="w-3.5 h-3.5" />
              Single
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {isRendering ? (
            <motion.div key="loader" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center justify-center gap-4 text-muted-foreground">
               <Loader2 className="h-16 w-16 animate-spin text-primary"/>
               <p className="text-xl font-medium">Generating your masterpiece...</p>
               <p>This may take a moment.</p>
            </motion.div>
          ) : previewItems.length > 0 && effectiveViewMode === 'grid' ? (
            <motion.div key="grid" className="pc-asset-grid w-full h-full pt-12" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="pc-asset-bento grid gap-3 w-full h-full" style={bentoGridStyle}>
                {previewItems.map((previewItem, itemIndex) => (
                  <div
                    key={previewItem.id}
                    className="pc-asset-tile group relative min-w-0 min-h-0 rounded-2xl bg-muted/40 overflow-hidden"
                    style={bentoGridStyle.gridTemplateAreas ? { gridArea: BENTO_AREA_BY_ITEM_ID[previewItem.id] } : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => openLightbox(itemIndex)}
                      className="pc-asset-tile-image absolute inset-3 flex items-center justify-center cursor-zoom-in"
                      aria-label={`View ${previewItem.label} larger`}
                    >
                      <img
                        src={previewItem.src}
                        alt={previewItem.label}
                        className="max-w-full max-h-full object-contain rounded-md shadow-md"
                      />
                    </button>
                    <div className="pc-asset-tile-overlay absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-3 pt-8 pb-2 bg-gradient-to-t from-black/70 to-transparent text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{previewItem.label}</p>
                        <p className="text-xs text-white/70">{previewItem.dimensions}</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button type="button" className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-white/20" onClick={() => openLightbox(itemIndex)} aria-label={`Zoom ${previewItem.label}`} title="View larger">
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <button type="button" className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-white/20" onClick={() => downloadPreviewItem(previewItem)} aria-label={`Download ${previewItem.label}`} title="Download this size">
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          ) : activePreviewItem ? (
            <motion.div key="preview" className="w-full h-full flex flex-col items-center justify-center gap-4" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <div className="relative w-full flex-grow flex items-center justify-center">
                <img
                  src={activePreviewItem.src}
                  alt={activePreviewItem.label}
                  onClick={() => openLightbox(safeActiveIndex)}
                  className="pc-pattern-carousel-img max-w-full max-h-full object-contain rounded-2xl shadow-2xl cursor-zoom-in"
                  style={{ maxHeight: 'calc(100vh - 200px)'}}
                />
                {hasMultipleItems && (
                  <>
                    <Button onClick={prevPreview} size="icon" className="pc-pattern-carousel-btn absolute left-2 md:left-4 top-1/2 -translate-y-1/2 rounded-full h-12 w-12 bg-black text-white shadow-md hover:bg-white hover:text-black" aria-label="Previous">
                      <ArrowLeft className="w-5 h-5" />
                    </Button>
                    <Button onClick={nextPreview} size="icon" className="pc-pattern-carousel-btn absolute right-2 md:right-4 top-1/2 -translate-y-1/2 rounded-full h-12 w-12 bg-black text-white shadow-md hover:bg-white hover:text-black" aria-label="Next">
                      <ArrowRight className="w-5 h-5" />
                    </Button>
                  </>
                )}
              </div>
              <div className="pc-pattern-carousel-label flex-shrink-0 flex items-center gap-3 bg-background/80 backdrop-blur-sm p-1.5 pl-4 rounded-full">
                <p className="text-foreground font-medium text-sm md:text-base">{activePreviewItem.label} ({activePreviewItem.dimensions})</p>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => openLightbox(safeActiveIndex)} aria-label="View larger" title="View larger">
                  <Maximize2 className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => downloadPreviewItem(activePreviewItem)} aria-label="Download this size" title="Download this size">
                  <Download className="w-4 h-4" />
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="placeholder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-center text-muted-foreground">
              <div className="w-24 h-24 mx-auto mb-4 bg-primary/10 rounded-full flex items-center justify-center">
                <ImageIcon className="h-12 w-12 text-primary" />
              </div>
              <p className="mt-4 text-xl font-semibold">Your pattern will appear here.</p>
              <p>Configure your settings and click &quot;Render&quot;.</p>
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
};

export default PatternPreview;
