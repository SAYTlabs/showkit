/**
 * Alignment Tools
 * Handles alignment and distribution of objects
 * 
 * @module editor/tools/align
 */

// ============================================================================
// Configuration
// ============================================================================

const ALIGN_CONFIG = {
  // Enable alignment
  ENABLED: true,
  
  // Alignment tolerance (pixels)
  ALIGN_TOLERANCE: 5,
  
  // Show alignment guides
  SHOW_GUIDES: true,
  GUIDE_COLOR: '#4285f4',
  GUIDE_WIDTH: 1,
  GUIDE_DASH: [5, 5],
  
  // Snap to alignment guides
  SNAP_TO_GUIDES: true,
  
  // Alignment types
  ALIGN_TYPES: ['left', 'center', 'right', 'top', 'middle', 'bottom'],
  
  // Distribution types
  DISTRIBUTE_TYPES: ['horizontal', 'vertical'],
  
  // Enable smart alignment
  ENABLE_SMART_ALIGNMENT: true,
  SMART_ALIGNMENT_DISTANCE: 20
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let alignmentGuides = [];
let isAligning = false;
let listeners = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize alignment tools
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initAlign(canvasInstance) {
  canvas = canvasInstance;
  alignmentGuides = [];
  
  // Set up event listeners
  setupEventListeners();
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;

  // Object movement events
  canvas.on('object:moving', handleObjectMoving);
  canvas.on('object:modified', handleObjectModified);
  
  // Selection events
  canvas.on('selection:created', handleSelectionChanged);
  canvas.on('selection:updated', handleSelectionChanged);
  canvas.on('selection:cleared', handleSelectionCleared);
}

// ============================================================================
// Alignment Operations
// ============================================================================

/**
 * Align objects
 * @param {Array} objects - Objects to align
 * @param {string} alignment - Alignment type
 * @returns {Array} Aligned objects
 */
function alignObjects(objects, alignment) {
  if (!ALIGN_CONFIG.ENABLED || !objects || objects.length < 2) {
    return objects || [];
  }

  // Validate alignment type
  if (!ALIGN_CONFIG.ALIGN_TYPES.includes(alignment)) {
    console.warn(`Invalid alignment type: ${alignment}`);
    return objects;
  }

  // Get bounding box of all objects
  const bounds = getObjectsBounds(objects);

  // Calculate alignment positions
  const positions = calculateAlignmentPositions(objects, bounds, alignment);

  // Apply new positions
  objects.forEach((obj, index) => {
    obj.set({ left: positions[index].x, top: positions[index].y });
  });

  if (canvas) {
    canvas.renderAll();
  }

  return objects;
}

/**
 * Align selected objects
 * @param {string} alignment - Alignment type
 * @returns {Array} Aligned objects
 */
function alignSelected(alignment) {
  if (!canvas) return [];

  const selection = getSelectedObjects();
  return alignObjects(selection, alignment);
}

/**
 * Align to canvas
 * @param {Array} objects - Objects to align
 * @param {string} alignment - Alignment type
 * @returns {Array} Aligned objects
 */
function alignToCanvas(objects, alignment) {
  if (!canvas || !objects || objects.length === 0) {
    return objects || [];
  }

  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;

  objects.forEach(obj => {
    switch (alignment) {
      case 'left':
        obj.set({ left: 0 });
        break;
      case 'center':
        obj.set({ left: canvasWidth / 2 - (obj.width * obj.scaleX) / 2 });
        break;
      case 'right':
        obj.set({ left: canvasWidth - obj.width * obj.scaleX });
        break;
      case 'top':
        obj.set({ top: 0 });
        break;
      case 'middle':
        obj.set({ top: canvasHeight / 2 - (obj.height * obj.scaleY) / 2 });
        break;
      case 'bottom':
        obj.set({ top: canvasHeight - obj.height * obj.scaleY });
        break;
    }
  });

  canvas.renderAll();
  return objects;
}

/**
 * Calculate alignment positions
 * @param {Array} objects - Objects to align
 * @param {Object} bounds - Bounding box
 * @param {string} alignment - Alignment type
 * @returns {Array} Array of positions
 */
function calculateAlignmentPositions(objects, bounds, alignment) {
  return objects.map(obj => {
    let x = obj.left || 0;
    let y = obj.top || 0;

    switch (alignment) {
      case 'left':
        x = bounds.left;
        break;
      case 'center':
        x = bounds.left + bounds.width / 2 - (obj.width * obj.scaleX) / 2;
        break;
      case 'right':
        x = bounds.left + bounds.width - obj.width * obj.scaleX;
        break;
      case 'top':
        y = bounds.top;
        break;
      case 'middle':
        y = bounds.top + bounds.height / 2 - (obj.height * obj.scaleY) / 2;
        break;
      case 'bottom':
        y = bounds.top + bounds.height - obj.height * obj.scaleY;
        break;
    }

    return { x, y };
  });
}

// ============================================================================
// Distribution Operations
// ============================================================================

/**
 * Distribute objects
 * @param {Array} objects - Objects to distribute
 * @param {string} distribution - Distribution type
 * @returns {Array} Distributed objects
 */
function distributeObjects(objects, distribution) {
  if (!ALIGN_CONFIG.ENABLED || !objects || objects.length < 3) {
    return objects || [];
  }

  // Validate distribution type
  if (!ALIGN_CONFIG.DISTRIBUTE_TYPES.includes(distribution)) {
    console.warn(`Invalid distribution type: ${distribution}`);
    return objects;
  }

  // Sort objects
  const sorted = sortObjects(objects, distribution);

  // Calculate distribution positions
  const positions = calculateDistributionPositions(sorted, distribution);

  // Apply new positions
  sorted.forEach((obj, index) => {
    if (distribution === 'horizontal') {
      obj.set({ left: positions[index] });
    } else {
      obj.set({ top: positions[index] });
    }
  });

  if (canvas) {
    canvas.renderAll();
  }

  return sorted;
}

/**
 * Distribute selected objects
 * @param {string} distribution - Distribution type
 * @returns {Array} Distributed objects
 */
function distributeSelected(distribution) {
  if (!canvas) return [];

  const selection = getSelectedObjects();
  return distributeObjects(selection, distribution);
}

/**
 * Sort objects for distribution
 * @param {Array} objects - Objects to sort
 * @param {string} distribution - Distribution type
 * @returns {Array} Sorted objects
 */
function sortObjects(objects, distribution) {
  return [...objects].sort((a, b) => {
    if (distribution === 'horizontal') {
      return (a.left || 0) - (b.left || 0);
    }
    return (a.top || 0) - (b.top || 0);
  });
}

/**
 * Calculate distribution positions
 * @param {Array} objects - Objects to distribute
 * @param {string} distribution - Distribution type
 * @returns {Array} Array of positions
 */
function calculateDistributionPositions(objects, distribution) {
  const first = objects[0];
  const last = objects[objects.length - 1];

  const firstPos = distribution === 'horizontal' 
    ? (first.left || 0) 
    : (first.top || 0);
  const lastPos = distribution === 'horizontal' 
    ? (last.left || 0) 
    : (last.top || 0);

  const firstSize = distribution === 'horizontal' 
    ? (first.width * first.scaleX || 0)
    : (first.height * first.scaleY || 0);
  const lastSize = distribution === 'horizontal' 
    ? (last.width * last.scaleX || 0)
    : (last.height * last.scaleY || 0);

  const totalSpace = Math.abs(lastPos - firstPos) - firstSize - lastSize;
  const gap = totalSpace / (objects.length - 1);

  return objects.map((obj, index) => {
    if (index === 0) return firstPos;
    if (index === objects.length - 1) return lastPos;

    const size = distribution === 'horizontal' 
      ? (obj.width * obj.scaleX || 0)
      : (obj.height * obj.scaleY || 0);

    return firstPos + firstSize + index * gap;
  });
}

// ============================================================================
// Smart Alignment
// ============================================================================

/**
 * Enable smart alignment
 * @param {boolean} enabled - Whether to enable
 */
function setSmartAlignment(enabled) {
  ALIGN_CONFIG.ENABLE_SMART_ALIGNMENT = enabled;
}

/**
 * Check for smart alignment
 * @param {fabric.Object} obj - Object being moved
 * @returns {Object} Alignment suggestions
 */
function checkSmartAlignment(obj) {
  if (!ALIGN_CONFIG.ENABLE_SMART_ALIGNMENT || !canvas || !obj) {
    return {};
  }

  const suggestions = {};
  const objBounds = obj.getBoundingRect();
  const centerX = objBounds.left + objBounds.width / 2;
  const centerY = objBounds.top + objBounds.height / 2;

  // Get all other objects
  const otherObjects = [];
  canvas.forEachObject(other => {
    if (other !== obj && other.selectable !== false) {
      otherObjects.push(other);
    }
  });

  // Check for alignment with other objects
  otherObjects.forEach(other => {
    const otherBounds = other.getBoundingRect();
    const otherCenterX = otherBounds.left + otherBounds.width / 2;
    const otherCenterY = otherBounds.top + otherBounds.height / 2;

    // Check horizontal alignment
    if (Math.abs(centerY - otherCenterY) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.verticalCenter = otherCenterY;
    }
    if (Math.abs(objBounds.left - otherBounds.left) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.left = otherBounds.left;
    }
    if (Math.abs(objBounds.left + objBounds.width - (otherBounds.left + otherBounds.width)) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.right = otherBounds.left + otherBounds.width;
    }

    // Check vertical alignment
    if (Math.abs(centerX - otherCenterX) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.horizontalCenter = otherCenterX;
    }
    if (Math.abs(objBounds.top - otherBounds.top) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.top = otherBounds.top;
    }
    if (Math.abs(objBounds.top + objBounds.height - (otherBounds.top + otherBounds.height)) <= ALIGN_CONFIG.SMART_ALIGNMENT_DISTANCE) {
      suggestions.bottom = otherBounds.top + otherBounds.height;
    }
  });

  return suggestions;
}

/**
 * Apply smart alignment
 * @param {fabric.Object} obj - Object to align
 * @param {Object} suggestions - Alignment suggestions
 */
function applySmartAlignment(obj, suggestions) {
  if (!obj || !suggestions) return;

  let x = obj.left || 0;
  let y = obj.top || 0;

  if (suggestions.left !== undefined) {
    x = suggestions.left;
  } else if (suggestions.right !== undefined) {
    x = suggestions.right - (obj.width * obj.scaleX || 0);
  } else if (suggestions.horizontalCenter !== undefined) {
    x = suggestions.horizontalCenter - (obj.width * obj.scaleX || 0) / 2;
  }

  if (suggestions.top !== undefined) {
    y = suggestions.top;
  } else if (suggestions.bottom !== undefined) {
    y = suggestions.bottom - (obj.height * obj.scaleY || 0);
  } else if (suggestions.verticalCenter !== undefined) {
    y = suggestions.verticalCenter - (obj.height * obj.scaleY || 0) / 2;
  }

  obj.set({ left: x, top: y });
}

// ============================================================================
// Alignment Guides
// ============================================================================

/**
 * Show alignment guides
 * @param {Object} suggestions - Alignment suggestions
 */
function showAlignmentGuides(suggestions) {
  if (!ALIGN_CONFIG.SHOW_GUIDES || !canvas) return;

  // Clear existing guides
  clearAlignmentGuides();

  if (!suggestions) return;

  const guides = [];

  // Horizontal guides
  if (suggestions.left !== undefined) {
    guides.push(createGuide('vertical', suggestions.left));
  }
  if (suggestions.right !== undefined) {
    guides.push(createGuide('vertical', suggestions.right));
  }
  if (suggestions.horizontalCenter !== undefined) {
    guides.push(createGuide('vertical', suggestions.horizontalCenter, true));
  }

  // Vertical guides
  if (suggestions.top !== undefined) {
    guides.push(createGuide('horizontal', suggestions.top));
  }
  if (suggestions.bottom !== undefined) {
    guides.push(createGuide('horizontal', suggestions.bottom));
  }
  if (suggestions.verticalCenter !== undefined) {
    guides.push(createGuide('horizontal', suggestions.verticalCenter, true));
  }

  alignmentGuides = guides;
  canvas.add(...guides);
  canvas.renderAll();
}

/**
 * Clear alignment guides
 */
function clearAlignmentGuides() {
  if (!canvas) return;

  canvas.remove(...alignmentGuides);
  alignmentGuides = [];
  canvas.renderAll();
}

/**
 * Create alignment guide
 * @param {string} orientation - Guide orientation (horizontal, vertical)
 * @param {number} position - Guide position
 * @param {boolean} isCenter - Whether guide is for center alignment
 * @returns {fabric.Line} Guide line
 */
function createGuide(orientation, position, isCenter = false) {
  const canvasWidth = canvas ? canvas.width : 1000;
  const canvasHeight = canvas ? canvas.height : 1000;

  let line;
  
  if (orientation === 'horizontal') {
    line = new fabric.Line([0, position, canvasWidth, position], {
      stroke: ALIGN_CONFIG.GUIDE_COLOR,
      strokeWidth: ALIGN_CONFIG.GUIDE_WIDTH,
      strokeDashArray: ALIGN_CONFIG.GUIDE_DASH,
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false
    });
  } else {
    line = new fabric.Line([position, 0, position, canvasHeight], {
      stroke: ALIGN_CONFIG.GUIDE_COLOR,
      strokeWidth: ALIGN_CONFIG.GUIDE_WIDTH,
      strokeDashArray: ALIGN_CONFIG.GUIDE_DASH,
      selectable: false,
      evented: false,
      hasControls: false,
      hasBorders: false
    });
  }

  return line;
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle object moving
 * @param {Event} e - Event
 */
function handleObjectMoving(e) {
  if (!ALIGN_CONFIG.ENABLED || !canvas) return;

  const obj = e.target;
  if (!obj || !obj.selectable) return;

  // Check for smart alignment
  const suggestions = checkSmartAlignment(obj);
  
  if (Object.keys(suggestions).length > 0) {
    showAlignmentGuides(suggestions);
    
    // Apply smart alignment if snapping is enabled
    if (ALIGN_CONFIG.SNAP_TO_GUIDES) {
      applySmartAlignment(obj, suggestions);
    }
  } else {
    clearAlignmentGuides();
  }
}

/**
 * Handle object modified
 * @param {Event} e - Event
 */
function handleObjectModified(e) {
  if (!canvas) return;

  clearAlignmentGuides();
  canvas.renderAll();
}

/**
 * Handle selection changed
 * @param {Event} e - Event
 */
function handleSelectionChanged(e) {
  if (!canvas) return;

  clearAlignmentGuides();
  notifyListeners();
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  if (!canvas) return;

  clearAlignmentGuides();
  notifyListeners();
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get selected objects
 * @returns {Array} Selected objects
 */
function getSelectedObjects() {
  if (!canvas) return [];

  const activeObject = canvas.getActiveObject();
  
  if (!activeObject) {
    return [];
  }

  if (activeObject.type === 'activeSelection') {
    return activeObject.getObjects();
  }

  return [activeObject];
}

/**
 * Get objects bounds
 * @param {Array} objects - Objects
 * @returns {Object} Bounds object
 */
function getObjectsBounds(objects) {
  if (objects.length === 0) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  objects.forEach(obj => {
    const objLeft = (obj.left || 0) - (obj.width * obj.scaleX || 0) / 2;
    const objTop = (obj.top || 0) - (obj.height * obj.scaleY || 0) / 2;
    const objRight = objLeft + (obj.width * obj.scaleX || 0);
    const objBottom = objTop + (obj.height * obj.scaleY || 0);

    left = Math.min(left, objLeft);
    top = Math.min(top, objTop);
    right = Math.max(right, objRight);
    bottom = Math.max(bottom, objBottom);
  });

  return {
    left,
    top,
    width: right - left,
    height: bottom - top
  };
}

/**
 * Deep clone an object
 * @param {*} obj - Object to clone
 * @returns {*} Cloned object
 */
function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => deepClone(item));
  }
  
  if (obj instanceof Date) {
    return new Date(obj);
  }
  
  const cloned = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      cloned[key] = deepClone(obj[key]);
    }
  }
  
  return cloned;
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add an alignment listener
 * @param {Function} listener - Listener function
 * @returns {Function} Function to remove listener
 */
function addListener(listener) {
  listeners.push(listener);
  
  // Return function to remove listener
  return () => {
    const index = listeners.indexOf(listener);
    if (index !== -1) {
      listeners.splice(index, 1);
    }
  };
}

/**
 * Remove an alignment listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify all listeners
 */
function notifyListeners() {
  const selection = getSelectedObjects();
  
  listeners.forEach(listener => {
    try {
      listener(selection);
    } catch (error) {
      console.error('Error in alignment listener:', error);
    }
  });
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up alignment tools
 */
function cleanup() {
  if (canvas) {
    canvas.off('object:moving', handleObjectMoving);
    canvas.off('object:modified', handleObjectModified);
    canvas.off('selection:created', handleSelectionChanged);
    canvas.off('selection:updated', handleSelectionChanged);
    canvas.off('selection:cleared', handleSelectionCleared);
  }

  canvas = null;
  alignmentGuides = [];
  isAligning = false;
  listeners = [];
  
  clearAlignmentGuides();
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  ALIGN_CONFIG,
  
  // Initialization
  initAlign,
  setupEventListeners,
  
  // Alignment operations
  alignObjects,
  alignSelected,
  alignToCanvas,
  
  // Distribution operations
  distributeObjects,
  distributeSelected,
  
  // Smart alignment
  setSmartAlignment,
  checkSmartAlignment,
  applySmartAlignment,
  
  // Alignment guides
  showAlignmentGuides,
  clearAlignmentGuides,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Cleanup
  cleanup
};
