/**
 * Snapping Utility
 * Handles grid and edge snapping for modules on the canvas
 * 
 * @module editor/utils/snapping
 */

// ============================================================================
// Configuration
// ============================================================================

const SNAPPING_CONFIG = {
  // Grid snapping
  GRID_SIZE: 20,
  GRID_ENABLED: true,
  
  // Edge snapping
  EDGE_ENABLED: true,
  EDGE_DISTANCE: 10,
  
  // Overall snapping
  ENABLED: true,
  
  // Visual indicators
  SHOW_INDICATORS: true,
  INDICATOR_COLOR: 'rgba(66, 133, 244, 0.5)',
  INDICATOR_SIZE: 2
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let snapIndicators = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize snapping utility
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initSnapping(canvasInstance) {
  canvas = canvasInstance;
  snapIndicators = [];
  
  // Set up event listeners
  setupEventListeners();
}

/**
 * Set up event listeners for snapping
 */
function setupEventListeners() {
  if (!canvas) return;

  // Object moving - handle snapping
  canvas.on('object:moving', handleObjectMoving);
  
  // Mouse move - update indicators
  canvas.on('mouse:move', updateSnapIndicators);
  
  // Mouse up - clear indicators
  canvas.on('mouse:up', clearSnapIndicators);
  
  // Selection cleared - clear indicators
  canvas.on('selection:cleared', clearSnapIndicators);
}

// ============================================================================
// Configuration
// ============================================================================

/**
 * Enable snapping
 */
function enableSnapping() {
  SNAPPING_CONFIG.ENABLED = true;
}

/**
 * Disable snapping
 */
function disableSnapping() {
  SNAPPING_CONFIG.ENABLED = false;
  clearSnapIndicators();
}

/**
 * Toggle snapping
 */
function toggleSnapping() {
  SNAPPING_CONFIG.ENABLED = !SNAPPING_CONFIG.ENABLED;
  if (!SNAPPING_CONFIG.ENABLED) {
    clearSnapIndicators();
  }
}

/**
 * Check if snapping is enabled
 * @returns {boolean} True if snapping is enabled
 */
function isSnappingEnabled() {
  return SNAPPING_CONFIG.ENABLED;
}

/**
 * Set grid size
 * @param {number} size - Grid size in pixels
 */
function setGridSize(size) {
  SNAPPING_CONFIG.GRID_SIZE = Math.max(1, size);
}

/**
 * Get grid size
 * @returns {number} Grid size in pixels
 */
function getGridSize() {
  return SNAPPING_CONFIG.GRID_SIZE;
}

/**
 * Enable grid snapping
 */
function enableGridSnapping() {
  SNAPPING_CONFIG.GRID_ENABLED = true;
}

/**
 * Disable grid snapping
 */
function disableGridSnapping() {
  SNAPPING_CONFIG.GRID_ENABLED = false;
}

/**
 * Check if grid snapping is enabled
 * @returns {boolean} True if grid snapping is enabled
 */
function isGridSnappingEnabled() {
  return SNAPPING_CONFIG.GRID_ENABLED;
}

/**
 * Enable edge snapping
 */
function enableEdgeSnapping() {
  SNAPPING_CONFIG.EDGE_ENABLED = true;
}

/**
 * Disable edge snapping
 */
function disableEdgeSnapping() {
  SNAPPING_CONFIG.EDGE_ENABLED = false;
}

/**
 * Check if edge snapping is enabled
 * @returns {boolean} True if edge snapping is enabled
 */
function isEdgeSnappingEnabled() {
  return SNAPPING_CONFIG.EDGE_ENABLED;
}

/**
 * Set edge snapping distance
 * @param {number} distance - Distance in pixels
 */
function setEdgeDistance(distance) {
  SNAPPING_CONFIG.EDGE_DISTANCE = Math.max(1, distance);
}

/**
 * Get edge snapping distance
 * @returns {number} Distance in pixels
 */
function getEdgeDistance() {
  return SNAPPING_CONFIG.EDGE_DISTANCE;
}

/**
 * Enable visual indicators
 */
function enableSnapIndicators() {
  SNAPPING_CONFIG.SHOW_INDICATORS = true;
}

/**
 * Disable visual indicators
 */
function disableSnapIndicators() {
  SNAPPING_CONFIG.SHOW_INDICATORS = false;
  clearSnapIndicators();
}

/**
 * Check if visual indicators are enabled
 * @returns {boolean} True if visual indicators are enabled
 */
function areSnapIndicatorsEnabled() {
  return SNAPPING_CONFIG.SHOW_INDICATORS;
}

// ============================================================================
// Snapping Logic
// ============================================================================

/**
 * Calculate snap position for an object
 * @param {fabric.Object} obj - Object being moved
 * @param {Object} pointer - Mouse pointer position
 * @returns {Object} Snap position
 */
function calculateSnapPosition(obj, pointer) {
  if (!SNAPPING_CONFIG.ENABLED || !canvas) {
    return { x: pointer.x, y: pointer.y };
  }

  let x = pointer.x;
  let y = pointer.y;

  // Grid snapping
  if (SNAPPING_CONFIG.GRID_ENABLED) {
    const gridX = snapToGrid(x, SNAPPING_CONFIG.GRID_SIZE);
    const gridY = snapToGrid(y, SNAPPING_CONFIG.GRID_SIZE);
    
    // Check if grid snapping is closer
    if (Math.abs(x - gridX) < SNAPPING_CONFIG.GRID_SIZE / 2) {
      x = gridX;
    }
    if (Math.abs(y - gridY) < SNAPPING_CONFIG.GRID_SIZE / 2) {
      y = gridY;
    }
  }

  // Edge snapping
  if (SNAPPING_CONFIG.EDGE_ENABLED) {
    const edgeX = snapToEdgesX(obj, x);
    const edgeY = snapToEdgesY(obj, y);
    
    if (edgeX !== null) {
      x = edgeX;
    }
    if (edgeY !== null) {
      y = edgeY;
    }
  }

  return { x, y };
}

/**
 * Snap to grid
 * @param {number} value - Value to snap
 * @param {number} gridSize - Grid size
 * @returns {number} Snapped value
 */
function snapToGrid(value, gridSize) {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Snap to edges (horizontal)
 * @param {fabric.Object} obj - Object being moved
 * @param {number} x - Current X position
 * @returns {number|null} Snapped X position or null
 */
function snapToEdgesX(obj, x) {
  if (!canvas) return null;

  const objLeft = x;
  const objRight = x + obj.width * obj.scaleX;
  const snapDistance = SNAPPING_CONFIG.EDGE_DISTANCE;

  let closestX = null;
  let closestDistance = snapDistance;

  // Get all objects except the one being moved
  const allObjects = canvas.getObjects().filter(o => o !== obj);

  for (const target of allObjects) {
    if (!target.selectable || target.locked) continue;

    const targetLeft = target.left;
    const targetRight = target.left + target.width * target.scaleX;

    // Check left edge
    const distanceToLeft = Math.abs(objRight - targetLeft);
    if (distanceToLeft < closestDistance) {
      closestDistance = distanceToLeft;
      closestX = targetLeft - obj.width * obj.scaleX;
    }

    // Check right edge
    const distanceToRight = Math.abs(objLeft - targetRight);
    if (distanceToRight < closestDistance) {
      closestDistance = distanceToRight;
      closestX = targetRight;
    }

    // Check center alignment
    const targetCenter = targetLeft + (target.width * target.scaleX) / 2;
    const objCenter = objLeft + (obj.width * obj.scaleX) / 2;
    const distanceToCenter = Math.abs(objCenter - targetCenter);
    if (distanceToCenter < closestDistance) {
      closestDistance = distanceToCenter;
      closestX = targetCenter - (obj.width * obj.scaleX) / 2;
    }
  }

  return closestX;
}

/**
 * Snap to edges (vertical)
 * @param {fabric.Object} obj - Object being moved
 * @param {number} y - Current Y position
 * @returns {number|null} Snapped Y position or null
 */
function snapToEdgesY(obj, y) {
  if (!canvas) return null;

  const objTop = y;
  const objBottom = y + obj.height * obj.scaleY;
  const snapDistance = SNAPPING_CONFIG.EDGE_DISTANCE;

  let closestY = null;
  let closestDistance = snapDistance;

  // Get all objects except the one being moved
  const allObjects = canvas.getObjects().filter(o => o !== obj);

  for (const target of allObjects) {
    if (!target.selectable || target.locked) continue;

    const targetTop = target.top;
    const targetBottom = target.top + target.height * target.scaleY;

    // Check top edge
    const distanceToTop = Math.abs(objBottom - targetTop);
    if (distanceToTop < closestDistance) {
      closestDistance = distanceToTop;
      closestY = targetTop - obj.height * obj.scaleY;
    }

    // Check bottom edge
    const distanceToBottom = Math.abs(objTop - targetBottom);
    if (distanceToBottom < closestDistance) {
      closestDistance = distanceToBottom;
      closestY = targetBottom;
    }

    // Check center alignment
    const targetCenter = targetTop + (target.height * target.scaleY) / 2;
    const objCenter = objTop + (obj.height * obj.scaleY) / 2;
    const distanceToCenter = Math.abs(objCenter - targetCenter);
    if (distanceToCenter < closestDistance) {
      closestDistance = distanceToCenter;
      closestY = targetCenter - (obj.height * obj.scaleY) / 2;
    }
  }

  return closestY;
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle object moving event
 * @param {Event} e - Event
 */
function handleObjectMoving(e) {
  if (!SNAPPING_CONFIG.ENABLED || !canvas) return;

  const obj = e.target;
  const pointer = canvas.getPointer(e.e);

  // Calculate snap position
  const snapPos = calculateSnapPosition(obj, pointer);

  // Apply snapping
  obj.set({
    left: snapPos.x,
    top: snapPos.y
  });

  // Update visual indicators
  updateSnapIndicators(e);
}

/**
 * Update snap indicators
 * @param {Event} e - Event
 */
function updateSnapIndicators(e) {
  if (!SNAPPING_CONFIG.SHOW_INDICATORS || !canvas) return;

  // Clear existing indicators
  clearSnapIndicators();

  const obj = e.target;
  if (!obj) return;

  const pointer = canvas.getPointer(e.e);
  const snapPos = calculateSnapPosition(obj, pointer);

  // Grid indicators
  if (SNAPPING_CONFIG.GRID_ENABLED) {
    const gridX = snapToGrid(snapPos.x, SNAPPING_CONFIG.GRID_SIZE);
    const gridY = snapToGrid(snapPos.y, SNAPPING_CONFIG.GRID_SIZE);

    if (Math.abs(snapPos.x - gridX) < 1) {
      addSnapIndicator('vertical', gridX);
    }
    if (Math.abs(snapPos.y - gridY) < 1) {
      addSnapIndicator('horizontal', gridY);
    }
  }

  // Edge indicators
  if (SNAPPING_CONFIG.EDGE_ENABLED) {
    const edgeX = snapToEdgesX(obj, snapPos.x);
    const edgeY = snapToEdgesY(obj, snapPos.y);

    if (edgeX !== null) {
      addSnapIndicator('vertical', edgeX);
      addSnapIndicator('vertical', edgeX + obj.width * obj.scaleX);
    }
    if (edgeY !== null) {
      addSnapIndicator('horizontal', edgeY);
      addSnapIndicator('horizontal', edgeY + obj.height * obj.scaleY);
    }
  }
}

/**
 * Add a snap indicator
 * @param {string} type - Indicator type ('vertical' or 'horizontal')
 * @param {number} position - Position of indicator
 */
function addSnapIndicator(type, position) {
  if (!canvas || !SNAPPING_CONFIG.SHOW_INDICATORS) return;

  let indicator;

  if (type === 'vertical') {
    indicator = new fabric.Line([
      position, 0,
      position, canvas.getHeight()
    ], {
      stroke: SNAPPING_CONFIG.INDICATOR_COLOR,
      strokeWidth: SNAPPING_CONFIG.INDICATOR_SIZE,
      selectable: false,
      evented: false
    });
  } else {
    indicator = new fabric.Line([
      0, position,
      canvas.getWidth(), position
    ], {
      stroke: SNAPPING_CONFIG.INDICATOR_COLOR,
      strokeWidth: SNAPPING_CONFIG.INDICATOR_SIZE,
      selectable: false,
      evented: false
    });
  }

  canvas.add(indicator);
  snapIndicators.push(indicator);
}

/**
 * Clear all snap indicators
 */
function clearSnapIndicators() {
  if (!canvas) return;

  snapIndicators.forEach(indicator => {
    canvas.remove(indicator);
  });
  snapIndicators = [];
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Snap a value to the nearest grid point
 * @param {number} value - Value to snap
 * @returns {number} Snapped value
 */
function snapValue(value) {
  return snapToGrid(value, SNAPPING_CONFIG.GRID_SIZE);
}

/**
 * Snap an object to the grid
 * @param {fabric.Object} obj - Object to snap
 */
function snapObjectToGrid(obj) {
  if (!obj || !SNAPPING_CONFIG.GRID_ENABLED) return;

  obj.set({
    left: snapToGrid(obj.left, SNAPPING_CONFIG.GRID_SIZE),
    top: snapToGrid(obj.top, SNAPPING_CONFIG.GRID_SIZE)
  });
  
  if (canvas) {
    canvas.renderAll();
  }
}

/**
 * Snap all objects to the grid
 */
function snapAllToGrid() {
  if (!canvas) return;

  const objects = canvas.getObjects();
  objects.forEach(obj => {
    snapObjectToGrid(obj);
  });
  
  canvas.renderAll();
}

/**
 * Get snapping configuration
 * @returns {Object} Snapping configuration
 */
function getSnappingConfig() {
  return { ...SNAPPING_CONFIG };
}

/**
 * Set snapping configuration
 * @param {Object} config - New configuration
 */
function setSnappingConfig(config) {
  Object.assign(SNAPPING_CONFIG, config);
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Initialization
  initSnapping,
  
  // Configuration
  SNAPPING_CONFIG,
  enableSnapping,
  disableSnapping,
  toggleSnapping,
  isSnappingEnabled,
  setGridSize,
  getGridSize,
  enableGridSnapping,
  disableGridSnapping,
  isGridSnappingEnabled,
  enableEdgeSnapping,
  disableEdgeSnapping,
  isEdgeSnappingEnabled,
  setEdgeDistance,
  getEdgeDistance,
  enableSnapIndicators,
  disableSnapIndicators,
  areSnapIndicatorsEnabled,
  
  // Snapping logic
  calculateSnapPosition,
  snapToGrid,
  snapToEdgesX,
  snapToEdgesY,
  
  // Utility
  snapValue,
  snapObjectToGrid,
  snapAllToGrid,
  getSnappingConfig,
  setSnappingConfig
};
