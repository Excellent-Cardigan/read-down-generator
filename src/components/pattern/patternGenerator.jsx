
import {
  loadImage,
  tintImage,
  seededRandom,
  drawOverlayRect,
  drawBookGradientOverlay,
  drawBookCoverWithShadow,
  applyBookShadow,
  clearBookShadow,
  wrapText,
  getContrastRatio,
  hexToRgb
} from '../../utils/patternUtils';

// Check if fonts are loaded, with fallback
function ensureFontsLoaded() {
  return new Promise((resolve) => {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        // Check if Shift font is specifically loaded
        const testDiv = document.createElement('div');
        testDiv.style.fontFamily = 'Shift, serif';
        testDiv.style.fontSize = '16px';
        testDiv.style.visibility = 'hidden';
        testDiv.textContent = 'Test';
        document.body.appendChild(testDiv);
        
        // Clean up test element
        setTimeout(() => {
          document.body.removeChild(testDiv);
        }, 10);
        
        resolve();
      });
    } else {
      // Fallback for browsers without Font Loading API
      setTimeout(resolve, 100);
    }
  });
}

/**
 * Generates a master pattern and crops it to specified dimensions.
 * For Homepage size (1200x628), also overlays book covers.
 */
export async function generatePatternFromSettings(uploadedImages, objectColors, backgroundColor, targetSizes, books = [], emailVariant = 'text', overlayStyle = 'transparent', seed = Math.random(), fontSize = 80, lineHeight = 96, overlayText = '', blurAmount = 0, ditherAmount = 0, overlayAlpha = 0.8) {
  const MASTER_SIZE = 2400;
  
  // Use seeded random for consistent patterns
  let currentSeed = seed;
  const nextRandom = () => {
    currentSeed = seededRandom(currentSeed * 9999);
    return currentSeed;
  };

  // Pick overlay color ONCE for all sizes if overlayStyle is 'solid'
  let batchOverlayColor = null;
  if (overlayStyle === 'solid') {
    const availableColors = [...objectColors, backgroundColor];
    const randomColorIndex = Math.floor(nextRandom() * availableColors.length);
    batchOverlayColor = availableColors[randomColorIndex];
  }

  const OBJECT_COUNT = 3 + Math.floor(nextRandom() * 118); // Random between 3 and 120

  // 1. Load all uploaded images from their source (File or URL)
  const sourceImages = await Promise.all((uploadedImages || []).map(img => loadImage(img.source)));

  // 2. Create the master canvas
  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = MASTER_SIZE;
  masterCanvas.height = MASTER_SIZE;
  const masterCtx = masterCanvas.getContext('2d');

  // 3. Draw background
  masterCtx.fillStyle = backgroundColor;
  masterCtx.fillRect(0, 0, MASTER_SIZE, MASTER_SIZE);

  // 4. Draw patterns - optimized loop with seeded randomness
  for (let i = 0; i < OBJECT_COUNT; i++) {
    const sourceImage = sourceImages[Math.floor(nextRandom() * sourceImages.length)];
    const color = objectColors[Math.floor(nextRandom() * objectColors.length)];
    const scale = 0.02 + nextRandom() * 0.48; // Increased range for more randomness
    const size = MASTER_SIZE * scale;
    const x = nextRandom() * MASTER_SIZE;
    const y = nextRandom() * MASTER_SIZE;
    const rotation = nextRandom() * 2 * Math.PI;

    const tintedImageCanvas = tintImage(sourceImage, color);
    
    masterCtx.save();
    masterCtx.translate(x, y);
    masterCtx.rotate(rotation);
    masterCtx.drawImage(tintedImageCanvas, -size / 2, -size / 2, size, size);
    masterCtx.restore();
  }

  // Reusable offscreen canvases for cropping and book overlays
  const cropCanvas = document.createElement('canvas');
  const cropCtx = cropCanvas.getContext('2d');
  const offscreenCanvas = document.createElement('canvas');
  const offscreenCtx = offscreenCanvas.getContext('2d');

  const croppedPatterns = {};
  for (const size of targetSizes) {
    cropCanvas.width = size.width;
    cropCanvas.height = size.height;
    cropCtx.clearRect(0, 0, size.width, size.height);
    
    // Draw the center-cropped portion of the master canvas
    const sourceX = Math.max(0, (MASTER_SIZE - size.width) / 2);
    const sourceY = Math.max(0, (MASTER_SIZE - size.height) / 2);
    
    if (size.width > MASTER_SIZE || size.height > MASTER_SIZE) {
      const scale = Math.max(size.width / MASTER_SIZE, size.height / MASTER_SIZE);
      const scaledWidth = MASTER_SIZE * scale;
      const scaledHeight = MASTER_SIZE * scale;
      const offsetX = (size.width - scaledWidth) / 2;
      const offsetY = (size.height - scaledHeight) / 2;
      
      cropCtx.drawImage(masterCanvas, offsetX, offsetY, scaledWidth, scaledHeight);
    } else {
      cropCtx.drawImage(
        masterCanvas,
        sourceX, sourceY, size.width, size.height,
        0, 0, size.width, size.height
      );
    }

    // 6. For Homepage size (1200x628), overlay book covers with effects
    if (size.width === 1200 && size.height === 628 && books.length > 0) {
      // Draw overlay FIRST (behind books)
      if (overlayStyle !== 'none') {
        const margin = 24;
        const rectX = margin;
        const rectY = margin;
        const rectWidth = size.width - margin * 2;
        const rectHeight = size.height - margin * 2;
        const cornerRadius = 24;
        if (overlayStyle === 'solid') {
          // Use the batchOverlayColor for all overlays in this batch
          drawOverlayRect(cropCtx, {
            x: rectX,
            y: rectY,
            width: rectWidth,
            height: rectHeight,
            radius: cornerRadius,
            style: 'solid',
            fillColor: withAlpha(batchOverlayColor, overlayAlpha),
            strokeColor: 'rgba(229, 223, 214, 1)',
            lineWidth: 2
          });
        } else if (overlayStyle === 'transparent') {
          drawOverlayRect(cropCtx, {
            x: rectX,
            y: rectY,
            width: rectWidth,
            height: rectHeight,
            radius: cornerRadius,
            style: 'transparent',
            fillColor: 'rgba(229, 223, 214, 0.45)',
            strokeColor: 'rgba(229, 223, 214, 1)',
            lineWidth: 2
          });
        }
      }

      // Draw books AFTER overlay (on top) - Single row layout for all book counts
      const maxBooks = Math.min((books || []).length, 5);
      const bookImages = await Promise.all((books || []).slice(0, maxBooks).map(book => loadImage(book.source)));
      
      // Single-row layout for all book counts (1-5 books)
      const BOOK_SPACING = 30;
      const MARGIN = 50; // Leave margin on sides
      const availableWidth = size.width - (MARGIN * 2);
      const totalSpacing = BOOK_SPACING * (bookImages.length - 1);
      const availableBookWidth = availableWidth - totalSpacing;
      
      // Calculate optimal book height that fits all books within available width
      let BOOK_HEIGHT = 366; // Start with default height
      
      // Calculate widths based on aspect ratios
      const aspectRatios = bookImages.map(img => img.width / img.height);
      const totalAspectRatio = aspectRatios.reduce((sum, ratio) => sum + ratio, 0);
      
      // If total width would exceed available space, scale down the height
      const estimatedTotalWidth = BOOK_HEIGHT * totalAspectRatio;
      if (estimatedTotalWidth > availableBookWidth) {
        BOOK_HEIGHT = availableBookWidth / totalAspectRatio;
      }
      
      // Calculate actual book widths with the adjusted height
      const bookWidths = aspectRatios.map(ratio => BOOK_HEIGHT * ratio);
      const actualTotalWidth = bookWidths.reduce((sum, width) => sum + width, 0) + totalSpacing;
      
      const TOP_MARGIN = (size.height - BOOK_HEIGHT) / 2; // Center vertically
      
      // Start X position to center all books horizontally
      let currentX = (size.width - actualTotalWidth) / 2;
      
      // Draw each book in single row
      bookImages.forEach((bookImg, index) => {
        const bookWidth = bookWidths[index];

        // Prepare the offscreen canvas with the rounded book image
        offscreenCanvas.width = bookWidth;
        offscreenCanvas.height = BOOK_HEIGHT;
        offscreenCtx.clearRect(0, 0, bookWidth, BOOK_HEIGHT);

        // Create a rounded rectangle clipping path
        offscreenCtx.beginPath();
        if (offscreenCtx.roundRect) {
            offscreenCtx.roundRect(0, 0, bookWidth, BOOK_HEIGHT, 4);
        } else {
            // Fallback for browsers that don't support roundRect
            offscreenCtx.moveTo(0 + 4, 0);
            offscreenCtx.lineTo(0 + bookWidth - 4, 0);
            offscreenCtx.arcTo(0 + bookWidth, 0, 0 + bookWidth, 0 + 4, 4);
            offscreenCtx.lineTo(0 + bookWidth, 0 + BOOK_HEIGHT - 4);
            offscreenCtx.arcTo(0 + bookWidth, 0 + BOOK_HEIGHT, 0 + bookWidth - 4, 0 + BOOK_HEIGHT, 4);
            offscreenCtx.lineTo(0 + 4, 0 + BOOK_HEIGHT);
            offscreenCtx.arcTo(0, 0 + BOOK_HEIGHT, 0, 0 + BOOK_HEIGHT - 4, 4);
            offscreenCtx.lineTo(0, 0 + 4);
            offscreenCtx.arcTo(0, 0, 0 + 4, 0, 4);
            offscreenCtx.closePath();
        }
        offscreenCtx.clip();
        offscreenCtx.drawImage(bookImg, 0, 0, bookWidth, BOOK_HEIGHT);

        // Add gradient overlay with multiply blend mode
        drawBookGradientOverlay(offscreenCtx, bookWidth, BOOK_HEIGHT);
        
        // Reset composite operation
        offscreenCtx.globalCompositeOperation = 'source-over';

        // Draw the processed book from offscreen canvas onto the main canvas
        // with the specified shadow effect
        cropCtx.save();
        applyBookShadow(cropCtx);
        cropCtx.drawImage(offscreenCanvas, currentX, TOP_MARGIN);
        clearBookShadow(cropCtx);
        cropCtx.restore();

        currentX += bookWidth + BOOK_SPACING;
      });
    }
    
    // Add overlay for Email size (1080x1080)
    if (size.width === 1080 && size.height === 1080) {
      // Draw overlay FIRST (behind books)
      if (overlayStyle !== 'none') {
        const margin = 48;
        const rectX = margin;
        const rectY = margin;
        const rectWidth = size.width - margin * 2;
        const rectHeight = size.height - margin * 2;
        const cornerRadius = 24;
        if (overlayStyle === 'solid') {
          drawOverlayRect(cropCtx, {
            x: rectX,
            y: rectY,
            width: rectWidth,
            height: rectHeight,
            radius: cornerRadius,
            style: 'solid',
            fillColor: withAlpha(batchOverlayColor, overlayAlpha),
            strokeColor: 'rgba(229, 223, 214, 1)',
            lineWidth: 2
          });
        } else if (overlayStyle === 'transparent') {
          drawOverlayRect(cropCtx, {
            x: rectX,
            y: rectY,
            width: rectWidth,
            height: rectHeight,
            radius: cornerRadius,
            style: 'transparent',
            fillColor: 'rgba(229, 223, 214, 0.45)',
            strokeColor: 'rgba(229, 223, 214, 1)',
            lineWidth: 2
          });
        }
        // Draw overlay text for emailVariant === 'text'
        if (emailVariant === 'text') {
          cropCtx.save();
          cropCtx.font = `500 ${fontSize || 80}px 'Shift', Georgia, serif`;
          // Determine overlay background color
          let overlayBg;
          if (overlayStyle === 'solid') {
            overlayBg = batchOverlayColor;
          } else {
            overlayBg = '#e5dfd6'; // rgba(229, 223, 214, 0.45) fallback to solid for contrast calc
          }
          // Find best text color (black, white, or palette color) with contrast >= 4.5
          const bgRgb = hexToRgb(overlayBg);
          const candidates = ['#000000', '#FFFFFF', ...objectColors];
          let bestColor = '#000000';
          let bestContrast = 0;
          for (const color of candidates) {
            const rgb = hexToRgb(color);
            if (!rgb) continue;
            const contrast = getContrastRatio(
              (rgb.r * 0.2126 + rgb.g * 0.7152 + rgb.b * 0.0722) / 255,
              (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255
            );
            if (contrast >= 4.5 && contrast > bestContrast) {
              bestContrast = contrast;
              bestColor = color;
            }
          }
          // If no palette color passes, fallback to black or white with best contrast
          if (bestContrast < 4.5) {
            const blackContrast = getContrastRatio(0, (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255);
            const whiteContrast = getContrastRatio(1, (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255);
            bestColor = blackContrast > whiteContrast ? '#000000' : '#FFFFFF';
          }
          cropCtx.fillStyle = bestColor;
          
          const textCenterX = rectX + rectWidth / 2;
          const textCenterY = rectY + rectHeight / 2;
          const textMaxWidth = rectWidth - 192; // 96px padding on each side
          
          wrapText(cropCtx, overlayText || '', textCenterX, textCenterY, textMaxWidth, lineHeight || 96, -2);
          cropCtx.restore();
        }
      }

      // Draw books AFTER overlay (on top) - only for 'books' variant
      if (emailVariant === 'books' && (books || []).length > 0 && overlayStyle !== 'none') {
        // Support up to 5 books with flexible grid layout
        const maxBooks = Math.min((books || []).length, 5);
        const bookImages = await Promise.all((books || []).slice(0, maxBooks).map(book => loadImage(book.source)));
        const gridGap = 30;
        const margin = 48; // Re-use margin from overlay calculation
        const rectX = margin;
        const rectY = margin;
        const rectWidth = size.width - margin * 2;
        const rectHeight = size.height - margin * 2;

        const contentAreaX = rectX + gridGap;
        const contentAreaY = rectY + gridGap;
        const contentAreaWidth = rectWidth - (gridGap * 2);
        const contentAreaHeight = rectHeight - (gridGap * 2);

        // Adaptive grid: 2x2 for 1-4 books, 3x2 for 5 books
        let cols, rows;
        if (maxBooks <= 4) {
          cols = 2;
          rows = 2;
        } else {
          cols = 3;
          rows = 2;
        }

        // Calculate equal grid spacing - ensure visual gaps are consistent
        const totalHorizontalGaps = gridGap * (cols - 1);
        const totalVerticalGaps = gridGap * (rows - 1);
        const cellWidth = (contentAreaWidth - totalHorizontalGaps) / cols;
        const cellHeight = (contentAreaHeight - totalVerticalGaps) / rows;

        // offscreenCanvas.width = bookWidth; // This line is now redundant as offscreenCanvas is global
        // offscreenCanvas.height = bookHeight; // This line is now redundant as offscreenCanvas is global
        // offscreenCtx.clearRect(0, 0, bookWidth, bookHeight); // This line is now redundant as offscreenCtx is global

        bookImages.forEach((bookImg, index) => {
          if (index >= maxBooks) return; // Only process up to maxBooks
          
          // Calculate grid position based on layout
          let row, col;
          if (maxBooks <= 4) {
            // 2x2 grid
            row = Math.floor(index / 2);
            col = index % 2;
          } else {
            // 3x2 grid for 5 books
            if (index < 3) {
              // First row: books 0, 1, 2
              row = 0;
              col = index;
            } else {
              // Second row: books 3, 4 (centered)
              row = 1;
              col = index - 3;
              // Center the bottom row by adding offset
              col += 0.5; // This will center 2 books in a 3-column space
            }
          }

          let bookWidth, bookHeight;
          const bookAspectRatio = bookImg.width / bookImg.height;
          const cellAspectRatio = cellWidth / cellHeight;

          // Determine book dimensions to fit within cell while maintaining aspect ratio
          if (bookAspectRatio > cellAspectRatio) {
            bookWidth = cellWidth;
            bookHeight = bookWidth / bookAspectRatio;
          } else {
            bookHeight = cellHeight;
            bookWidth = bookHeight * bookAspectRatio;
          }
          
          const cellX = contentAreaX + col * (cellWidth + gridGap);
          const cellY = contentAreaY + row * (cellHeight + gridGap);

          // Align books towards center to reduce visual gaps in 2x2 grid
          let bookX, bookY;
          if (maxBooks <= 4) {
            // 2x2 grid: align books towards each other
            if (row === 0 && col === 0) {
              // Top-left book: align to bottom-right of cell
              bookX = cellX + (cellWidth - bookWidth);
              bookY = cellY + (cellHeight - bookHeight);
            } else if (row === 0 && col === 1) {
              // Top-right book: align to bottom-left of cell
              bookX = cellX;
              bookY = cellY + (cellHeight - bookHeight);
            } else if (row === 1 && col === 0) {
              // Bottom-left book: align to top-right of cell
              bookX = cellX + (cellWidth - bookWidth);
              bookY = cellY;
            } else {
              // Bottom-right book: align to top-left of cell
              bookX = cellX;
              bookY = cellY;
            }
          } else {
            // 3x2 grid: keep center alignment
            bookX = cellX + (cellWidth - bookWidth) / 2;
            bookY = cellY + (cellHeight - bookHeight) / 2;
          }

          // Create a new offscreen canvas for each book
          const offscreenCanvas = document.createElement('canvas');
          offscreenCanvas.width = bookWidth;
          offscreenCanvas.height = bookHeight;
          const offscreenCtx = offscreenCanvas.getContext('2d');

          // Create a rounded rectangle clipping path
          offscreenCtx.beginPath();
          if (offscreenCtx.roundRect) {
              offscreenCtx.roundRect(0, 0, bookWidth, bookHeight, 4);
          } else {
              // Fallback for browsers that don't support roundRect
              offscreenCtx.moveTo(0 + 4, 0);
              offscreenCtx.lineTo(0 + bookWidth - 4, 0);
              offscreenCtx.arcTo(0 + bookWidth, 0, 0 + bookWidth, 0 + 4, 4);
              offscreenCtx.lineTo(0 + bookWidth, 0 + bookHeight - 4);
              offscreenCtx.arcTo(0 + bookWidth, 0 + bookHeight, 0 + bookWidth - 4, 0 + bookHeight, 4);
              offscreenCtx.lineTo(0 + 4, 0 + bookHeight);
              offscreenCtx.arcTo(0, 0 + bookHeight, 0, 0 + bookHeight - 4, 4);
              offscreenCtx.lineTo(0, 0 + 4);
              offscreenCtx.arcTo(0, 0, 0 + 4, 0, 4);
              offscreenCtx.closePath();
          }
          offscreenCtx.clip();
          offscreenCtx.drawImage(bookImg, 0, 0, bookWidth, bookHeight);

          // Add gradient overlay with multiply blend mode
          drawBookGradientOverlay(offscreenCtx, bookWidth, bookHeight);
          
          // Reset composite operation
          offscreenCtx.globalCompositeOperation = 'source-over';

          // Draw the processed book from offscreen canvas onto the main canvas
          cropCtx.save();
          applyBookShadow(cropCtx);
          cropCtx.drawImage(offscreenCanvas, bookX, bookY);
          clearBookShadow(cropCtx);
          cropCtx.restore();
        });
      }
    }
    
    // Apply global blur and dither
    if (blurAmount > 0) {
      cropCtx.save();
      cropCtx.filter = `blur(${blurAmount}px)`;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = cropCanvas.width;
      tempCanvas.height = cropCanvas.height;
      tempCanvas.getContext('2d').drawImage(cropCanvas, 0, 0);
      cropCtx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
      cropCtx.drawImage(tempCanvas, 0, 0);
      cropCtx.filter = 'none';
      cropCtx.restore();
    }
    if (ditherAmount > 0) {
      const imageData = cropCtx.getImageData(0, 0, cropCanvas.width, cropCanvas.height);
      applyDither(imageData, ditherAmount);
      cropCtx.putImageData(imageData, 0, 0);
    }

    const key = `${size.width}x${size.height}`;
    croppedPatterns[key] = cropCanvas.toDataURL('image/png');
  }


  return croppedPatterns;
}

// Generate a blurry, grainy, flowing gradient background from palette colors
export async function generateGradientBackground(colors, targetSizes, seed = Math.random()) {
  const MASTER_SIZE = 2400;

  let currentSeed = seed;
  const nextRandom = () => {
    currentSeed = seededRandom(currentSeed * 9999);
    return currentSeed;
  };

  const pickColor = () => colors[Math.floor(nextRandom() * colors.length)];
  const c1 = pickColor();
  const c2 = pickColor();
  const c3 = pickColor();

  const gradCanvas = document.createElement('canvas');
  gradCanvas.width = MASTER_SIZE;
  gradCanvas.height = MASTER_SIZE;
  const gradCtx = gradCanvas.getContext('2d');

  gradCtx.fillStyle = c1;
  gradCtx.fillRect(0, 0, MASTER_SIZE, MASTER_SIZE);

  const blobCount = 4 + Math.floor(nextRandom() * 3);
  const blobColors = [c1, c2, c3];

  for (let i = 0; i < blobCount; i++) {
    const x = nextRandom() * MASTER_SIZE;
    const y = nextRandom() * MASTER_SIZE;
    const radius = 600 + nextRandom() * 600;
    const color = blobColors[Math.floor(nextRandom() * blobColors.length)];
    const alpha = 0.6 + nextRandom() * 0.35;

    const rgb = hexToRgb(color);
    if (!rgb) continue;

    const grad = gradCtx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    gradCtx.fillStyle = grad;
    gradCtx.fillRect(0, 0, MASTER_SIZE, MASTER_SIZE);
  }

  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = MASTER_SIZE;
  blurCanvas.height = MASTER_SIZE;
  const blurCtx = blurCanvas.getContext('2d');
  blurCtx.filter = 'blur(80px)';
  blurCtx.drawImage(gradCanvas, 0, 0);
  blurCtx.filter = 'none';

  const imageData = blurCtx.getImageData(0, 0, MASTER_SIZE, MASTER_SIZE);
  const data = imageData.data;
  const grainAmount = 7;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * grainAmount * 2;
    data[i] = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
  }
  blurCtx.putImageData(imageData, 0, 0);

  const results = {};
  const cropCanvas = document.createElement('canvas');
  const cropCtx = cropCanvas.getContext('2d');

  for (const size of targetSizes) {
    cropCanvas.width = size.width;
    cropCanvas.height = size.height;
    cropCtx.clearRect(0, 0, size.width, size.height);

    const sourceX = Math.max(0, (MASTER_SIZE - size.width) / 2);
    const sourceY = Math.max(0, (MASTER_SIZE - size.height) / 2);

    if (size.width > MASTER_SIZE || size.height > MASTER_SIZE) {
      const scale = Math.max(size.width / MASTER_SIZE, size.height / MASTER_SIZE);
      const scaledW = MASTER_SIZE * scale;
      const scaledH = MASTER_SIZE * scale;
      cropCtx.drawImage(blurCanvas, (size.width - scaledW) / 2, (size.height - scaledH) / 2, scaledW, scaledH);
    } else {
      cropCtx.drawImage(blurCanvas, sourceX, sourceY, size.width, size.height, 0, 0, size.width, size.height);
    }

    results[`${size.width}x${size.height}`] = cropCanvas.toDataURL('image/png');
  }

  return results;
}

// 1. Generate background pattern for a given size (no overlay)
export async function generateBackgroundPattern(uploadedImages, objectColors, backgroundColor, size, seed = Math.random(), blurAmount = 0, ditherAmount = 0) {
  const MASTER_SIZE = 2400;
  let currentSeed = seed;
  const nextRandom = () => {
    currentSeed = seededRandom(currentSeed * 9999);
    return currentSeed;
  };
  const OBJECT_COUNT = 3 + Math.floor(nextRandom() * 118);
  const sourceImages = await Promise.all((uploadedImages || []).map(img => loadImage(img.source)));
  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = MASTER_SIZE;
  masterCanvas.height = MASTER_SIZE;
  const masterCtx = masterCanvas.getContext('2d');
  masterCtx.fillStyle = backgroundColor;
  masterCtx.fillRect(0, 0, MASTER_SIZE, MASTER_SIZE);
  for (let i = 0; i < OBJECT_COUNT; i++) {
    const sourceImage = sourceImages[Math.floor(nextRandom() * sourceImages.length)];
    const color = objectColors[Math.floor(nextRandom() * objectColors.length)];
    const scale = 0.02 + nextRandom() * 0.48;
    const sizePx = MASTER_SIZE * scale;
    const x = nextRandom() * MASTER_SIZE;
    const y = nextRandom() * MASTER_SIZE;
    const rotation = nextRandom() * 2 * Math.PI;
    const tintedImageCanvas = tintImage(sourceImage, color);
    masterCtx.save();
    masterCtx.translate(x, y);
    masterCtx.rotate(rotation);
    masterCtx.drawImage(tintedImageCanvas, -sizePx / 2, -sizePx / 2, sizePx, sizePx);
    masterCtx.restore();
  }
  // Crop to target size
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = size.width;
  cropCanvas.height = size.height;
  const cropCtx = cropCanvas.getContext('2d');
  const sourceX = Math.max(0, (MASTER_SIZE - size.width) / 2);
  const sourceY = Math.max(0, (MASTER_SIZE - size.height) / 2);
  if (size.width > MASTER_SIZE || size.height > MASTER_SIZE) {
    const scale = Math.max(size.width / MASTER_SIZE, size.height / MASTER_SIZE);
    const scaledWidth = MASTER_SIZE * scale;
    const scaledHeight = MASTER_SIZE * scale;
    const offsetX = (size.width - scaledWidth) / 2;
    const offsetY = (size.height - scaledHeight) / 2;
    cropCtx.drawImage(masterCanvas, offsetX, offsetY, scaledWidth, scaledHeight);
  } else {
    cropCtx.drawImage(
      masterCanvas,
      sourceX, sourceY, size.width, size.height,
      0, 0, size.width, size.height
    );
  }
  // Apply blur/dither if needed
  if (blurAmount > 0) {
    cropCtx.save();
    cropCtx.filter = `blur(${blurAmount}px)`;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = cropCanvas.width;
    tempCanvas.height = cropCanvas.height;
    tempCanvas.getContext('2d').drawImage(cropCanvas, 0, 0);
    cropCtx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
    cropCtx.drawImage(tempCanvas, 0, 0);
    cropCtx.filter = 'none';
    cropCtx.restore();
  }
  if (ditherAmount > 0) {
    const imageData = cropCtx.getImageData(0, 0, cropCanvas.width, cropCanvas.height);
    applyDither(imageData, ditherAmount);
    cropCtx.putImageData(imageData, 0, 0);
  }
  return cropCanvas.toDataURL('image/png');
}

// 2. Composite overlay (text/books) on a given background image/canvas
export async function compositeOverlayOnBackground({
  backgroundDataUrl,
  size,
  overlayStyle,
  objectColors = [],
  // backgroundColor = '#ffffff', // unused parameter
  books = [],
  emailVariant = 'text',
  fontSize = 80,
  lineHeight = 96,
  overlayText = '',
  batchOverlayColor = null,
  overlayAlpha = 1,
}) {
  // Ensure fonts are loaded before rendering text
  await ensureFontsLoaded();
  
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = size.width;
  cropCanvas.height = size.height;
  const cropCtx = cropCanvas.getContext('2d');
  // Draw the background
  const bgImg = await loadImage(backgroundDataUrl);
  cropCtx.drawImage(bgImg, 0, 0, size.width, size.height);

  // --- Draw overlay rectangle FIRST (behind books) for all sizes ---
  if (overlayStyle !== 'none') {
    // Use same margin/corner logic as before, but draw first
    let margin = 24;
    let cornerRadius = 24;
    if (size.width === 1080) margin = 48;
    const rectX = margin;
    const rectY = margin;
    const rectWidth = size.width - margin * 2;
    const rectHeight = size.height - margin * 2;
    if (overlayStyle === 'solid') {
      drawOverlayRect(cropCtx, {
        x: rectX,
        y: rectY,
        width: rectWidth,
        height: rectHeight,
        radius: cornerRadius,
        style: 'solid',
        fillColor: withAlpha(batchOverlayColor, overlayAlpha),
        strokeColor: 'rgba(229, 223, 214, 1)',
        lineWidth: 2
      });
    } else if (overlayStyle === 'transparent') {
      drawOverlayRect(cropCtx, {
        x: rectX,
        y: rectY,
        width: rectWidth,
        height: rectHeight,
        radius: cornerRadius,
        style: 'transparent',
        fillColor: 'rgba(229, 223, 214, 0.45)',
        strokeColor: 'rgba(229, 223, 214, 1)',
        lineWidth: 2
      });
    }
  }

  // --- Draw books AFTER overlay (on top) ---
  // Homepage (1200x628) - books overlay with single row layout
  if (size.width === 1200 && size.height === 628 && books.length > 0) {
    const maxBooks = Math.min((books || []).length, 5);
    const bookImages = await Promise.all((books || []).slice(0, maxBooks).map(book => loadImage(book.source)));
    
    // Single-row layout for all book counts (1-5 books)
    const BOOK_SPACING = 30;
    const MARGIN = 50; // Leave margin on sides
    const availableWidth = size.width - (MARGIN * 2);
    const totalSpacing = BOOK_SPACING * (bookImages.length - 1);
    const availableBookWidth = availableWidth - totalSpacing;
    
    // Calculate optimal book height that fits all books within available width
    let BOOK_HEIGHT = 366; // Start with default height
    
    // Calculate widths based on aspect ratios
    const aspectRatios = bookImages.map(img => img.width / img.height);
    const totalAspectRatio = aspectRatios.reduce((sum, ratio) => sum + ratio, 0);
    
    // If total width would exceed available space, scale down the height
    const estimatedTotalWidth = BOOK_HEIGHT * totalAspectRatio;
    if (estimatedTotalWidth > availableBookWidth) {
      BOOK_HEIGHT = availableBookWidth / totalAspectRatio;
    }
    
    // Calculate actual book widths with the adjusted height
    const bookWidths = aspectRatios.map(ratio => BOOK_HEIGHT * ratio);
    const actualTotalWidth = bookWidths.reduce((sum, width) => sum + width, 0) + totalSpacing;
    
    const TOP_MARGIN = (size.height - BOOK_HEIGHT) / 2;
    let currentX = (size.width - actualTotalWidth) / 2;
    
    bookImages.forEach((bookImg, index) => {
      const bookWidth = bookWidths[index];
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = bookWidth;
      offscreenCanvas.height = BOOK_HEIGHT;
      const offscreenCtx = offscreenCanvas.getContext('2d');
      offscreenCtx.beginPath();
      if (offscreenCtx.roundRect) {
        offscreenCtx.roundRect(0, 0, bookWidth, BOOK_HEIGHT, 0);
      } else {
        offscreenCtx.moveTo(0 + 4, 0);
        offscreenCtx.lineTo(0 + bookWidth - 4, 0);
        offscreenCtx.arcTo(0 + bookWidth, 0, 0 + bookWidth, 0 + 4, 4);
        offscreenCtx.lineTo(0 + bookWidth, 0 + BOOK_HEIGHT - 4);
        offscreenCtx.arcTo(0 + bookWidth, 0 + BOOK_HEIGHT, 0 + bookWidth - 4, 0 + BOOK_HEIGHT, 4);
        offscreenCtx.lineTo(0 + 4, 0 + BOOK_HEIGHT);
        offscreenCtx.arcTo(0, 0 + BOOK_HEIGHT, 0, 0 + BOOK_HEIGHT - 4, 4);
        offscreenCtx.lineTo(0, 0 + 4);
        offscreenCtx.arcTo(0, 0, 0 + 4, 0, 4);
        offscreenCtx.closePath();
      }
      offscreenCtx.clip();
      offscreenCtx.drawImage(bookImg, 0, 0, bookWidth, BOOK_HEIGHT);
      offscreenCtx.globalCompositeOperation = 'source-over';
      drawBookCoverWithShadow(cropCtx, offscreenCanvas, currentX, TOP_MARGIN);
      currentX += bookWidth + BOOK_SPACING;
    });
  }

  // --- Email size (1080x1080) overlay handling ---
  if (size.width === 1080 && size.height === 1080 && overlayStyle !== 'none') {
    const margin = 48;
    const rectX = margin;
    const rectY = margin;
    const rectWidth = size.width - margin * 2;
    const rectHeight = size.height - margin * 2;
    
    // Draw overlay text for emailVariant === 'text'
    if (emailVariant === 'text') {
      cropCtx.save();
      cropCtx.font = `500 ${fontSize || 80}px 'Shift', Georgia, serif`;
      // Determine overlay background color
      let overlayBg;
      if (overlayStyle === 'solid') {
        overlayBg = batchOverlayColor;
      } else {
        overlayBg = '#e5dfd6'; // rgba(229, 223, 214, 0.45) fallback to solid for contrast calc
      }
      // Find best text color (black, white, or palette color) with contrast >= 4.5
      const bgRgb = hexToRgb(overlayBg);
      const candidates = ['#000000', '#FFFFFF', ...objectColors];
      let bestColor = '#000000';
      let bestContrast = 0;
      for (const color of candidates) {
        const rgb = hexToRgb(color);
        if (!rgb) continue;
        const contrast = getContrastRatio(
          (rgb.r * 0.2126 + rgb.g * 0.7152 + rgb.b * 0.0722) / 255,
          (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255
        );
        if (contrast >= 4.5 && contrast > bestContrast) {
          bestContrast = contrast;
          bestColor = color;
        }
      }
      // If no palette color passes, fallback to black or white with best contrast
      if (bestContrast < 4.5) {
        const blackContrast = getContrastRatio(0, (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255);
        const whiteContrast = getContrastRatio(1, (bgRgb.r * 0.2126 + bgRgb.g * 0.7152 + bgRgb.b * 0.0722) / 255);
        bestColor = blackContrast > whiteContrast ? '#000000' : '#FFFFFF';
      }
      cropCtx.fillStyle = bestColor;
      
      const textCenterX = rectX + rectWidth / 2;
      const textCenterY = rectY + rectHeight / 2;
      const textMaxWidth = rectWidth - 192; // 96px padding on each side
      
      wrapText(cropCtx, overlayText || '', textCenterX, textCenterY, textMaxWidth, lineHeight || 96, -2);
      cropCtx.restore();
    }

    // Draw books AFTER overlay (on top) - only for 'books' variant
    if (emailVariant === 'books' && (books || []).length > 0 && overlayStyle !== 'none') {
      // Support up to 5 books with flexible grid layout
      const maxBooks = Math.min((books || []).length, 5);
      const bookImages = await Promise.all((books || []).slice(0, maxBooks).map(book => loadImage(book.source)));
      const gridGap = 30;
      const contentAreaX = rectX + gridGap;
      const contentAreaY = rectY + gridGap;
      const contentAreaWidth = rectWidth - (gridGap * 2);
      const contentAreaHeight = rectHeight - (gridGap * 2);

      // Adaptive grid: 2x2 for 1-4 books, 3x2 for 5 books
      let cols, rows;
      if (maxBooks <= 4) {
        cols = 2;
        rows = 2;
      } else {
        cols = 3;
        rows = 2;
      }

      // Calculate equal grid spacing - ensure visual gaps are consistent
      const totalHorizontalGaps = gridGap * (cols - 1);
      const totalVerticalGaps = gridGap * (rows - 1);
      const cellWidth = (contentAreaWidth - totalHorizontalGaps) / cols;
      const cellHeight = (contentAreaHeight - totalVerticalGaps) / rows;

      bookImages.forEach((bookImg, index) => {
        if (index >= maxBooks) return; // Only process up to maxBooks
        
        // Calculate grid position based on layout
        let row, col;
        if (maxBooks <= 4) {
          // 2x2 grid
          row = Math.floor(index / 2);
          col = index % 2;
        } else {
          // 3x2 grid for 5 books
          if (index < 3) {
            // First row: books 0, 1, 2
            row = 0;
            col = index;
          } else {
            // Second row: books 3, 4 (centered)
            row = 1;
            col = index - 3;
            // Center the bottom row by adding offset
            col += 0.5; // This will center 2 books in a 3-column space
          }
        }

        let bookWidth, bookHeight;
        const bookAspectRatio = bookImg.width / bookImg.height;
        const cellAspectRatio = cellWidth / cellHeight;

        // Determine book dimensions to fit within cell while maintaining aspect ratio
        if (bookAspectRatio > cellAspectRatio) {
          bookWidth = cellWidth;
          bookHeight = bookWidth / bookAspectRatio;
        } else {
          bookHeight = cellHeight;
          bookWidth = bookHeight * bookAspectRatio;
        }
        
        const cellX = contentAreaX + col * (cellWidth + gridGap);
        const cellY = contentAreaY + row * (cellHeight + gridGap);

        // Align books towards center to reduce visual gaps in 2x2 grid
        let bookX, bookY;
        if (maxBooks <= 4) {
          // 2x2 grid: align books towards each other
          if (row === 0 && col === 0) {
            // Top-left book: align to bottom-right of cell
            bookX = cellX + (cellWidth - bookWidth);
            bookY = cellY + (cellHeight - bookHeight);
          } else if (row === 0 && col === 1) {
            // Top-right book: align to bottom-left of cell
            bookX = cellX;
            bookY = cellY + (cellHeight - bookHeight);
          } else if (row === 1 && col === 0) {
            // Bottom-left book: align to top-right of cell
            bookX = cellX + (cellWidth - bookWidth);
            bookY = cellY;
          } else {
            // Bottom-right book: align to top-left of cell
            bookX = cellX;
            bookY = cellY;
          }
        } else {
          // 3x2 grid: keep center alignment
          bookX = cellX + (cellWidth - bookWidth) / 2;
          bookY = cellY + (cellHeight - bookHeight) / 2;
        }

        // Create a new offscreen canvas for each book
        const bookCanvas = document.createElement('canvas');
        bookCanvas.width = bookWidth;
        bookCanvas.height = bookHeight;
        const bookCtx = bookCanvas.getContext('2d');

        // Create a rounded rectangle clipping path
        bookCtx.beginPath();
        if (bookCtx.roundRect) {
            bookCtx.roundRect(0, 0, bookWidth, bookHeight, 0);
        } else {
            // Fallback for browsers that don't support roundRect
            bookCtx.moveTo(0 + 4, 0);
            bookCtx.lineTo(0 + bookWidth - 4, 0);
            bookCtx.arcTo(0 + bookWidth, 0, 0 + bookWidth, 0 + 4, 4);
            bookCtx.lineTo(0 + bookWidth, 0 + bookHeight - 4);
            bookCtx.arcTo(0 + bookWidth, 0 + bookHeight, 0 + bookWidth - 4, 0 + bookHeight, 4);
            bookCtx.lineTo(0 + 4, 0 + bookHeight);
            bookCtx.arcTo(0, 0 + bookHeight, 0, 0 + bookHeight - 4, 4);
            bookCtx.lineTo(0, 0 + 4);
            bookCtx.arcTo(0, 0, 0 + 4, 0, 4);
            bookCtx.closePath();
        }
        bookCtx.clip();
        bookCtx.drawImage(bookImg, 0, 0, bookWidth, bookHeight);

        // Add gradient overlay with multiply blend mode
        
        // Reset composite operation
        bookCtx.globalCompositeOperation = 'source-over';

        // Draw the processed book from offscreen canvas onto the main canvas
        drawBookCoverWithShadow(cropCtx, bookCanvas, bookX, bookY);
      });
    }
  }

  const socialLayout = getSocialLayout(size);
  if (socialLayout && overlayStyle !== 'none') {
    await drawSocialTextAndBooks(cropCtx, {
      layout: socialLayout,
      overlayText,
      fontSize: fontSize || 80,
      lineHeight: lineHeight || 96,
      books,
      textColor: pickOverlayTextColor(overlayStyle === 'solid' ? batchOverlayColor : '#e5dfd6', objectColors),
    });
  }

  return cropCanvas.toDataURL('image/png');
}

const SOCIAL_BOOK_GAP = 26;
const SOCIAL_TEXT_LETTER_SPACING = -2;

const POST_CONTENT_PADDING = 104;
const STORY_HORIZONTAL_PADDING = 176;
const STORY_VERTICAL_PADDING = 104;

function getSocialLayout(size) {
  if (size.width === 1080 && size.height === 1350) {
    const safeAreaTop = (size.height - size.width) / 2;
    return {
      contentBox: {
        x: POST_CONTENT_PADDING,
        y: safeAreaTop + POST_CONTENT_PADDING,
        width: size.width - POST_CONTENT_PADDING * 2,
        height: size.width - POST_CONTENT_PADDING * 2,
      },
      textToBooksGap: 96,
      maxBookHeight: 380,
      maxBookRows: 1,
    };
  }
  if (size.width === 1080 && size.height === 1920) {
    return {
      contentBox: {
        x: STORY_HORIZONTAL_PADDING,
        y: STORY_VERTICAL_PADDING,
        width: size.width - STORY_HORIZONTAL_PADDING * 2,
        height: size.height - STORY_VERTICAL_PADDING * 2,
      },
      textToBooksGap: 120,
      maxBookHeight: 400,
      maxBookRows: 2,
    };
  }
  return null;
}

function pickOverlayTextColor(overlayBackgroundColor, objectColors) {
  const backgroundRgb = hexToRgb(overlayBackgroundColor) || { r: 229, g: 223, b: 214 };
  const backgroundLuminance = (backgroundRgb.r * 0.2126 + backgroundRgb.g * 0.7152 + backgroundRgb.b * 0.0722) / 255;
  let bestColor = '#000000';
  let bestContrast = 0;
  ['#000000', '#FFFFFF', ...objectColors].forEach((candidateColor) => {
    const candidateRgb = hexToRgb(candidateColor);
    if (!candidateRgb) return;
    const contrast = getContrastRatio((candidateRgb.r * 0.2126 + candidateRgb.g * 0.7152 + candidateRgb.b * 0.0722) / 255, backgroundLuminance);
    if (contrast >= 4.5 && contrast > bestContrast) {
      bestContrast = contrast;
      bestColor = candidateColor;
    }
  });
  if (bestContrast < 4.5) {
    bestColor = getContrastRatio(0, backgroundLuminance) > getContrastRatio(1, backgroundLuminance) ? '#000000' : '#FFFFFF';
  }
  return bestColor;
}

function countWrappedLines(context, text, maxWidth, letterSpacing) {
  const words = text.split(' ');
  let currentLine = '';
  let lineCount = 0;
  words.forEach((word, wordIndex) => {
    const testLine = currentLine + word + ' ';
    const testWidth = context.measureText(testLine).width + (testLine.length - 1) * letterSpacing;
    if (testWidth > maxWidth && wordIndex > 0) {
      lineCount += 1;
      currentLine = word + ' ';
    } else {
      currentLine = testLine;
    }
  });
  return lineCount + 1;
}

function planBookRows(bookAspectRatios, availableWidth, availableHeight, maxBookRows, maxBookHeight) {
  let bestPlan = null;
  const maxRowCount = Math.min(bookAspectRatios.length, maxBookRows);
  for (let rowCount = 1; rowCount <= maxRowCount; rowCount++) {
    const booksPerRow = Math.ceil(bookAspectRatios.length / rowCount);
    const rows = [];
    for (let startIndex = 0; startIndex < bookAspectRatios.length; startIndex += booksPerRow) {
      rows.push(bookAspectRatios.slice(startIndex, startIndex + booksPerRow).map((aspectRatio, offset) => ({ aspectRatio, bookIndex: startIndex + offset })));
    }
    const widthLimitedHeight = Math.min(...rows.map((row) => (
      (availableWidth - SOCIAL_BOOK_GAP * (row.length - 1)) / row.reduce((total, entry) => total + entry.aspectRatio, 0)
    )));
    const heightLimitedHeight = (availableHeight - SOCIAL_BOOK_GAP * (rows.length - 1)) / rows.length;
    const bookHeight = Math.min(widthLimitedHeight, heightLimitedHeight, maxBookHeight);
    if (!bestPlan || bookHeight > bestPlan.bookHeight) {
      bestPlan = { rows, bookHeight };
    }
  }
  return bestPlan;
}

function drawRoundedBook(context, bookImage, bookX, bookY, bookWidth, bookHeight) {
  const bookCanvas = document.createElement('canvas');
  bookCanvas.width = bookWidth;
  bookCanvas.height = bookHeight;
  const bookContext = bookCanvas.getContext('2d');
  bookContext.beginPath();
  if (bookContext.roundRect) {
    bookContext.roundRect(0, 0, bookWidth, bookHeight, 0);
  } else {
    bookContext.rect(0, 0, bookWidth, bookHeight);
  }
  bookContext.clip();
  bookContext.drawImage(bookImage, 0, 0, bookWidth, bookHeight);
  bookContext.globalCompositeOperation = 'source-over';
  drawBookCoverWithShadow(context, bookCanvas, bookX, bookY);
}

async function drawSocialTextAndBooks(context, { layout, overlayText, fontSize, lineHeight, books, textColor }) {
  const { contentBox, textToBooksGap, maxBookHeight, maxBookRows } = layout;
  const trimmedText = (overlayText || '').trim();
  const bookImages = await Promise.all((books || []).slice(0, 5).map((book) => loadImage(book.source)));

  context.save();
  context.font = `500 ${fontSize}px 'Shift', Georgia, serif`;
  const textBlockHeight = trimmedText ? countWrappedLines(context, trimmedText, contentBox.width, SOCIAL_TEXT_LETTER_SPACING) * lineHeight : 0;
  context.restore();

  const gapBetweenTextAndBooks = trimmedText && bookImages.length > 0 ? textToBooksGap : 0;
  const booksAvailableHeight = contentBox.height - textBlockHeight - gapBetweenTextAndBooks;
  const bookPlan = bookImages.length > 0 && booksAvailableHeight > 0
    ? planBookRows(bookImages.map((bookImage) => bookImage.width / bookImage.height), contentBox.width, booksAvailableHeight, maxBookRows, maxBookHeight)
    : null;
  const booksBlockHeight = bookPlan ? bookPlan.rows.length * bookPlan.bookHeight + SOCIAL_BOOK_GAP * (bookPlan.rows.length - 1) : 0;

  const groupHeight = textBlockHeight + (bookPlan ? gapBetweenTextAndBooks + booksBlockHeight : 0);
  const groupTop = contentBox.y + (contentBox.height - groupHeight) / 2;
  const centerX = contentBox.x + contentBox.width / 2;

  if (trimmedText) {
    context.save();
    context.font = `500 ${fontSize}px 'Shift', Georgia, serif`;
    context.fillStyle = textColor;
    wrapText(context, trimmedText, centerX, groupTop + textBlockHeight / 2, contentBox.width, lineHeight, SOCIAL_TEXT_LETTER_SPACING);
    context.restore();
  }

  if (bookPlan) {
    let rowTop = groupTop + textBlockHeight + gapBetweenTextAndBooks;
    bookPlan.rows.forEach((row) => {
      const bookWidths = row.map((entry) => bookPlan.bookHeight * entry.aspectRatio);
      const rowWidth = bookWidths.reduce((total, bookWidth) => total + bookWidth, 0) + SOCIAL_BOOK_GAP * (row.length - 1);
      let bookX = centerX - rowWidth / 2;
      row.forEach((entry, positionInRow) => {
        drawRoundedBook(context, bookImages[entry.bookIndex], bookX, rowTop, bookWidths[positionInRow], bookPlan.bookHeight);
        bookX += bookWidths[positionInRow] + SOCIAL_BOOK_GAP;
      });
      rowTop += bookPlan.bookHeight + SOCIAL_BOOK_GAP;
    });
  }
}

function applyDither(imageData, amount) {
  // Simple random threshold dithering
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const noise = (Math.random() - 0.5) * 255 * amount;
      let value = data[i + c] + noise;
      value = Math.round(value / 16) * 16; // Quantize to 16 levels
      data[i + c] = Math.max(0, Math.min(255, value));
    }
  }
}

// Bulletproof withAlpha helper for all color formats
function withAlpha(color, alpha) {
  if (!color) return color;
  if (color.startsWith('rgba')) {
    // Already has alpha, replace it
    return color.replace(/rgba\(([^)]+),\s*[\d.]+\)/, `rgba($1, ${alpha})`);
  }
  if (color.startsWith('rgb')) {
    // rgb(255, 0, 0) -> rgba(255, 0, 0, alpha)
    const rgbMatch = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (rgbMatch) {
      return `rgba(${rgbMatch[1]},${rgbMatch[2]},${rgbMatch[3]},${alpha})`;
    }
    return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  }
  if (color.startsWith('hsla')) {
    return color.replace(/hsla\(([^)]+),\s*[\d.]+\)/, `hsla($1, ${alpha})`);
  }
  if (color.startsWith('hsl')) {
    // hsl(24 100% 50%) or hsl(24, 100%, 50%) -> hsla(24, 100%, 50%, alpha)
    return color.replace('hsl(', 'hsla(').replace(')', `, ${alpha})`);
  }
  if (color.startsWith('#')) {
    // Convert hex to rgba
    const hex = color.replace('#', '');
    const bigint = parseInt(hex, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return color;
}
