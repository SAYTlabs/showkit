/**
 * Zoom Utility
 * Handles zoom and pan functionality for the canvas
 * 
 * @module editor/utils/zoom
 */

// ============================================================================
// Configuration
// ============================================================================

const ZOOM_CONFIG = {
  // Zoom limits
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 3.0,
  
  // Zoom step for keyboard/mouse wheel
  ZOOM_STEP: 0.1,
  
  // Default zoom level
  DEFAULT_ZOOM: 1.0,
  
  // Pan step for keyboard
  PAN_STEP: 20,
  
  // Touch gesture configuration
  TOUCH: {
    // Minimum distance for pinch zoom
    MIN_PINCH_DISTANCE: 50,
    // Zoom sensitivity
    ZOOM_SENSITIVITY: 0.005
  },
  
  // Mouse wheel configuration
  MOUSE_WHEEL: {
    // Zoom sensitivity
    SENSITIVITY: 0.001,
    // Prevent default wheel behavior
    PREVENT_DEFAULT: true
  },
  
  // Animation configuration
  ANIMATION: {
    // Enable smooth zoom animation
    ENABLED: true,
    // Animation duration in ms
    DURATION: 200,
    // Easing function
    EASING: 'easeOutQuad'
  }
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let zoomLevel = ZOOM_CONFIG.DEFAULT_ZOOM;
let panOffset = { x: 0, y: 0 };
let isPanning = false;
let lastPointer = null;
let touchStartDistance = 0;
let touchStartZoom = ZOOM_CONFIG.DEFAULT_ZOOM;
let animationFrame = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize zoom utility
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initZoom(canvasInstance) {
  canvas = canvasInstance;
  zoomLevel = ZOOM_CONFIG.DEFAULT_ZOOM;
  panOffset = { x: 0, y: 0 };
  
  // Set up event listeners
  setupEventListeners();
  
  // Apply initial zoom/pan
  applyZoomPan();
}

/**
 * Set up event listeners for zoom and pan
 */
function setupEventListeners() {
  if (!canvas) return;

  // Mouse wheel for zoom
  canvas.on('mouse:wheel', handleMouseWheel);
  
  // Mouse down for pan
  canvas.on('mouse:down', handleMouseDown);
  
  // Mouse move for pan
  canvas.on('mouse:move', handleMouseMove);
  
  // Mouse up for pan
  canvas.on('mouse:up', handleMouseUp);
  
  // Touch start for pan/zoom
  canvas.on('touch:gesture', handleTouchGesture);
  
  // Keyboard for zoom/pan
  if (window) {
    window.addEventListener('keydown', handleKeyDown);
  }
}

// ============================================================================
// Zoom Functions
// ============================================================================

/**
 * Set zoom level
 * @param {number} level - Zoom level (0.1 to 3.0)
 * @param {Object} centerPoint - Optional center point for zoom
 * @param {boolean} animate - Whether to animate the zoom
 */
function setZoom(level, centerPoint = null, animate = false) {
  if (!canvas) return;

  // Clamp zoom level
  zoomLevel = Math.max(ZOOM_CONFIG.MIN_ZOOM, 
                       Math.min(ZOOM_CONFIG.MAX_ZOOM, level));

  if (animate && ZOOM_CONFIG.ANIMATION.ENABLED) {
    animateZoom(zoomLevel, centerPoint);
  } else {
    applyZoom(zoomLevel, centerPoint);
  }

  if (window.editorEvents) {
    window.editorEvents.emit('zoom:changed', { level: zoomLevel });
  }
}

/**
 * Get current zoom level
 * @returns {number} Current zoom level
 */
function getZoom() {
  return zoomLevel;
}

/**
 * Zoom in
 * @param {Object} centerPoint - Optional center point
 * @param {boolean} animate - Whether to animate
 */
function zoomIn(centerPoint = null, animate = false) {
  setZoom(zoomLevel + ZOOM_CONFIG.ZOOM_STEP, centerPoint, animate);
}

/**
 * Zoom out
 * @param {Object} centerPoint - Optional center point
 * @param {boolean} animate - Whether to animate
 */
function zoomOut(centerPoint = null, animate = false) {
  setZoom(zoomLevel - ZOOM_CONFIG.ZOOM_STEP, centerPoint, animate);
}

/**
 * Reset zoom to default
 * @param {boolean} animate - Whether to animate
 */
function resetZoom(animate = false) {
  setZoom(ZOOM_CONFIG.DEFAULT_ZOOM, null, animate);
  setPan(0, 0);
}

/**
 * Zoom to fit all objects
 * @param {number} padding - Padding around objects
 * @param {boolean} animate - Whether to animate
 */
function zoomToFit(padding = 20, animate = false) {
  if (!canvas) return;

  const objects = canvas.getObjects().filter(obj => obj.selectable);
  
  if (objects.length === 0) {
    resetZoom(animate);
    return;
  }

  // Calculate bounds
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  objects.forEach(obj => {
    const bounds = obj.getBoundingRect();
    minX = Math.min(minX, bounds.left);
    minY = Math.min(minY, bounds.top);
    maxX = Math.max(maxX, bounds.left + bounds.width);
    maxY = Math.max(maxY, bounds.top + bounds.height);
  });

  // Add padding
  minX -= padding;
  minY -= padding;
  maxX += padding;
  maxY += padding;

  const width = maxX - minX;
  const height = maxY - minY;
  const canvasWidth = canvas.getWidth();
  const canvasHeight = canvas.getHeight();

  // Calculate zoom level
  const zoomX = canvasWidth / width;
  const zoomY = canvasHeight / height;
  const newZoom = Math.min(zoomX, zoomY, ZOOM_CONFIG.MAX_ZOOM);

  // Calculate center point
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  setZoom(Math.max(newZoom, ZOOM_CONFIG.MIN_ZOOM), { x: centerX, y: centerY }, animate);
  
  // Center the view
  setPan(
    (canvasWidth / 2) - (centerX * newZoom),
    (canvasHeight / 2) - (centerY * newZoom)
  );
}

/**
 * Apply zoom
 * @param {number} level - Zoom level
 * @param {Object} centerPoint - Optional center point
 */
function applyZoom(level, centerPoint = null) {
  if (!canvas) return;

  zoomLevel = level;

  if (centerPoint) {
    // Zoom centered on a specific point
    const point = new fabric.Point(centerPoint.x, centerPoint.y);
    canvas.zoomToPoint(point, level);
  } else {
    // Simple zoom
    canvas.setZoom(level);
  }

  canvas.renderAll();
}

/**
 * Animate zoom
 * @param {number} targetZoom - Target zoom level
 * @param {Object} centerPoint - Optional center point
 */
function animateZoom(targetZoom, centerPoint = null) {
  if (!canvas || !ZOOM_CONFIG.ANIMATION.ENABLED) {
    applyZoom(targetZoom, centerPoint);
    return;
  }

  // Cancel any existing animation
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  const startZoom = zoomLevel;
  const startTime = Date.now();
  const duration = ZOOM_CONFIG.ANIMATION.DURATION;

  function animate() {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Apply easing
    const easedProgress = easeOutQuad(progress);
    const currentZoom = startZoom + (targetZoom - startZoom) * easedProgress;

    applyZoom(currentZoom, centerPoint);

    if (progress < 1) {
      animationFrame = requestAnimationFrame(animate);
    } else {
      zoomLevel = targetZoom;
      animationFrame = null;
    }
  }

  animationFrame = requestAnimationFrame(animate);
}

/**
 * Ease out quad easing function
 * @param {number} t - Time
 * @returns {number} Eased value
 */
function easeOutQuad(t) {
  return t * (2 - t);
}

// ============================================================================
// Pan Functions
// ============================================================================

/**
 * Pan the canvas
 * @param {number} dx - Horizontal pan amount
 * @param {number} dy - Vertical pan amount
 */
function pan(dx, dy) {
  if (!canvas) return;

  panOffset.x += dx;
  panOffset.y += dy;

  const vpt = canvas.viewportTransform;
  if (vpt) {
    vpt[4] += dx;
    vpt[5] += dy;
    canvas.setViewportTransform(vpt);
  }

  canvas.renderAll();

  if (window.editorEvents) {
    window.editorEvents.emit('pan:changed', { x: panOffset.x, y: panOffset.y });
  }
}

/**
 * Set pan offset
 * @param {number} x - Horizontal pan offset
 * @param {number} y - Vertical pan offset
 */
function setPan(x, y) {
  if (!canvas) return;

  panOffset.x = x;
  panOffset.y = y;

  const vpt = canvas.viewportTransform;
  if (vpt) {
    vpt[4] = x;
    vpt[5] = y;
    canvas.setViewportTransform(vpt);
  }

  canvas.renderAll();
}

/**
 * Get pan offset
 * @returns {Object} Pan offset
 */
function getPan() {
  return { ...panOffset };
}

/**
 * Pan to a specific point
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 */
function panTo(x, y) {
  if (!canvas) return;

  const canvasWidth = canvas.getWidth();
  const canvasHeight = canvas.getHeight();

  setPan(
    (canvasWidth / 2) - (x * zoomLevel),
    (canvasHeight / 2) - (y * zoomLevel)
  );
}

/**
 * Center the view on the canvas
 */
function centerView() {
  if (!canvas) return;

  setPan(0, 0);
}

// ============================================================================
// Combined Zoom/Pan
// ============================================================================

/**
 * Apply both zoom and pan
 */
function applyZoomPan() {
  if (!canvas) return;

  const vpt = [
    zoomLevel, 0, 0, zoomLevel,
    panOffset.x, panOffset.y
  ];
  canvas.setViewportTransform(vpt);
  canvas.renderAll();
}

/**
 * Get viewport transformation
 * @returns {Array|null} Viewport transformation matrix
 */
function getViewportTransform() {
  if (!canvas) return null;
  return canvas.viewportTransform ? [...canvas.viewportTransform] : null;
}

/**
 * Set viewport transformation
 * @param {Array} transform - Viewport transformation matrix
 */
function setViewportTransform(transform) {
  if (!canvas) return;
  
  if (transform.length >= 6) {
    zoomLevel = transform[0];
    panOffset.x = transform[4];
    panOffset.y = transform[5];
  }
  
  canvas.setViewportTransform(transform);
  canvas.renderAll();
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle mouse wheel event
 * @param {Event} e - Event
 */
function handleMouseWheel(e) {
  if (!canvas || !e.e) return;

  // Prevent default if configured
  if (ZOOM_CONFIG.MOUSE_WHEEL.PREVENT_DEFAULT) {
    e.e.preventDefault();
  }

  const delta = e.e.deltaY;
  const zoomFactor = 1 - (delta * ZOOM_CONFIG.MOUSE_WHEEL.SENSITIVITY);
  const newZoom = zoomLevel * zoomFactor;

  // Get mouse position
  const pointer = canvas.getPointer(e.e);

  setZoom(
    Math.max(ZOOM_CONFIG.MIN_ZOOM, Math.min(ZOOM_CONFIG.MAX_ZOOM, newZoom)),
    { x: pointer.x, y: pointer.y }
  );
}

/**
 * Handle mouse down event
 * @param {Event} e - Event
 */
function handleMouseDown(e) {
  if (!canvas || !e.e) return;

  // Check if middle mouse button or space + left button for pan
  const isMiddleButton = e.e.button === 1;
  const isSpaceKey = e.e.ctrlKey || e.e.metaKey || e.e.shiftKey;
  
  if (isMiddleButton || isSpaceKey) {
    isPanning = true;
    lastPointer = canvas.getPointer(e.e);
    canvas.defaultCursor = 'grab';
    e.e.preventDefault();
  }
}

/**
 * Handle mouse move event
 * @param {Event} e - Event
 */
function handleMouseMove(e) {
  if (!canvas || !isPanning || !e.e) return;

  const currentPointer = canvas.getPointer(e.e);
  const dx = currentPointer.x - lastPointer.x;
  const dy = currentPointer.y - lastPointer.y;

  pan(dx, dy);
  lastPointer = currentPointer;
}

/**
 * Handle mouse up event
 * @param {Event} e - Event
 */
function handleMouseUp(e) {
  if (!isPanning) return;

  isPanning = false;
  lastPointer = null;
  if (canvas) {
    canvas.defaultCursor = 'default';
  }
}

/**
 * Handle touch gesture event
 * @param {Event} e - Event
 */
function handleTouchGesture(e) {
  if (!canvas) return;

  // Handle pinch zoom
  if (e.e && e.e.touches && e.e.touches.length === 2) {
    const touch1 = e.e.touches[0];
    const touch2 = e.e.touches[1];

    // Calculate distance between touches
    const dx = touch2.clientX - touch1.clientX;
    const dy = touch2.clientY - touch1.clientY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (touchStartDistance === 0) {
      // First touch
      touchStartDistance = distance;
      touchStartZoom = zoomLevel;
    } else {
      // Calculate zoom
      const zoomFactor = 1 + (distance - touchStartDistance) * ZOOM_CONFIG.TOUCH.ZOOM_SENSITIVITY;
      const newZoom = touchStartZoom * zoomFactor;

      // Calculate center point
      const centerX = (touch1.clientX + touch2.clientX) / 2;
      const centerY = (touch1.clientY + touch2.clientY) / 2;
      const canvasRect = canvas.getElement().getBoundingClientRect();
      const centerPoint = {
        x: centerX - canvasRect.left,
        y: centerY - canvasRect.top
      };

      setZoom(
        Math.max(ZOOM_CONFIG.MIN_ZOOM, Math.min(ZOOM_CONFIG.MAX_ZOOM, newZoom)),
        centerPoint
      );
    }
  }

  // Handle touch end
  if (e.e && e.e.type === 'touchend') {
    touchStartDistance = 0;
  }
}

/**
 * Handle keyboard event
 * @param {Event} e - Event
 */
function handleKeyDown(e) {
  if (!canvas) return;

  // Zoom with keyboard
  if (e.ctrlKey || e.metaKey) {
    switch (e.key) {
      case '+':
      case '=':
        zoomIn(null, false);
        e.preventDefault();
        break;
      case '-':
      case '_':
        zoomOut(null, false);
        e.preventDefault();
        break;
      case '0':
        resetZoom(false);
        e.preventDefault();
        break;
    }
  }

  // Pan with keyboard
  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    switch (e.key) {
      case 'ArrowUp':
        pan(0, -ZOOM_CONFIG.PAN_STEP);
        e.preventDefault();
        break;
      case 'ArrowDown':
        pan(0, ZOOM_CONFIG.PAN_STEP);
        e.preventDefault();
        break;
      case 'ArrowLeft':
        pan(-ZOOM_CONFIG.PAN_STEP, 0);
        e.preventDefault();
        break;
      case 'ArrowRight':
        pan(ZOOM_CONFIG.PAN_STEP, 0);
        e.preventDefault();
        break;
    }
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get zoom configuration
 * @returns {Object} Zoom configuration
 */
function getZoomConfig() {
  return { ...ZOOM_CONFIG };
}

/**
 * Set zoom configuration
 * @param {Object} config - New configuration
 */
function setZoomConfig(config) {
  Object.assign(ZOOM_CONFIG, config);
}

/**
 * Get viewport information
 * @returns {Object} Viewport information
 */
function getViewportInfo() {
  if (!canvas) return null;

  const vpt = canvas.viewportTransform;
  const width = canvas.getWidth();
  const height = canvas.getHeight();

  return {
    zoom: zoomLevel,
    pan: { ...panOffset },
    viewportTransform: vpt ? [...vpt] : null,
    canvasSize: { width, height },
    visibleArea: {
      left: -panOffset.x / zoomLevel,
      top: -panOffset.y / zoomLevel,
      width: width / zoomLevel,
      height: height / zoomLevel
    }
  };
}

/**
 * Convert screen coordinates to canvas coordinates
 * @param {number} x - Screen X coordinate
 * @param {number} y - Screen Y coordinate
 * @returns {Object} Canvas coordinates
 */
function screenToCanvas(x, y) {
  if (!canvas) return { x: 0, y: 0 };

  const vpt = canvas.viewportTransform;
  if (!vpt) return { x, y };

  // Invert the viewport transformation
  const det = vpt[0] * vpt[3] - vpt[1] * vpt[2];
  const inv = [
    vpt[3] / det, -vpt[1] / det, 0,
    -vpt[2] / det, vpt[0] / det, 0,
    (vpt[2] * vpt[5] - vpt[3] * vpt[4]) / det,
    (vpt[1] * vpt[4] - vpt[0] * vpt[5]) / det,
    1
  ];

  const canvasX = x * inv[0] + y * inv[1] + inv[6];
  const canvasY = x * inv[3] + y * inv[4] + inv[7];

  return { x: canvasX, y: canvasY };
}

/**
 * Convert canvas coordinates to screen coordinates
 * @param {number} x - Canvas X coordinate
 * @param {number} y - Canvas Y coordinate
 * @returns {Object} Screen coordinates
 */
function canvasToScreen(x, y) {
  if (!canvas) return { x: 0, y: 0 };

  const vpt = canvas.viewportTransform;
  if (!vpt) return { x, y };

  const screenX = x * vpt[0] + y * vpt[2] + vpt[4];
  const screenY = x * vpt[1] + y * vpt[3] + vpt[5];

  return { x: screenX, y: screenY };
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up zoom utility
 */
function cleanup() {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  if (window) {
    window.removeEventListener('keydown', handleKeyDown);
  }

  canvas = null;
  zoomLevel = ZOOM_CONFIG.DEFAULT_ZOOM;
  panOffset = { x: 0, y: 0 };
  isPanning = false;
  lastPointer = null;
  touchStartDistance = 0;
  touchStartZoom = ZOOM_CONFIG.DEFAULT_ZOOM;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Initialization
  initZoom,
  
  // Configuration
  ZOOM_CONFIG,
  getZoomConfig,
  setZoomConfig,
  
  // Zoom functions
  setZoom,
  getZoom,
  zoomIn,
  zoomOut,
  resetZoom,
  zoomToFit,
  applyZoom,
  animateZoom,
  
  // Pan functions
  pan,
  setPan,
  getPan,
  panTo,
  centerView,
  
  // Combined
  applyZoomPan,
  getViewportTransform,
  setViewportTransform,
  
  // Utility
  getViewportInfo,
  screenToCanvas,
  canvasToScreen,
  
  // Cleanup
  cleanup
};
