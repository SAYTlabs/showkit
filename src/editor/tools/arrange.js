/**
 * Arrange Tools
 * Handles z-order, grouping, and arrangement of objects
 * 
 * @module editor/tools/arrange
 */

// ============================================================================
// Configuration
// ============================================================================

const ARRANGE_CONFIG = {
  // Enable arrange tools
  ENABLED: true,
  
  // Z-order step
  Z_ORDER_STEP: 1,
  
  // Enable grouping
  ENABLE_GROUPING: true,
  
  // Group padding
  GROUP_PADDING: 5,
  
  // Group background
  GROUP_BACKGROUND: 'rgba(255, 255, 255, 0.1)',
  GROUP_BORDER: '1px solid rgba(0, 0, 0, 0.2)',
  
  // Enable locking
  ENABLE_LOCKING: true,
  
  // Lock opacity
  LOCK_OPACITY: 0.5,
  
  // Enable hiding
  ENABLE_HIDING: true,
  
  // Hide opacity
  HIDE_OPACITY: 0.2
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let listeners = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize arrange tools
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initArrange(canvasInstance) {
  canvas = canvasInstance;
  
  // Set up event listeners
  setupEventListeners();
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;

  // Selection events
  canvas.on('selection:created', handleSelectionChanged);
  canvas.on('selection:updated', handleSelectionChanged);
  canvas.on('selection:cleared', handleSelectionCleared);
}

// ============================================================================
// Z-Order Operations
// ============================================================================

/**
 * Bring object to front
 * @param {fabric.Object} obj - Object to bring to front
 */
function bringToFront(obj) {
  if (!canvas || !obj) return;

  obj.bringToFront();
  canvas.renderAll();
  notifyListeners();
}

/**
 * Bring selected objects to front
 */
function bringSelectedToFront() {
  const selection = getSelectedObjects();
  selection.forEach(obj => bringToFront(obj));
}

/**
 * Send object to back
 * @param {fabric.Object} obj - Object to send to back
 */
function sendToBack(obj) {
  if (!canvas || !obj) return;

  obj.sendToBack();
  canvas.renderAll();
  notifyListeners();
}

/**
 * Send selected objects to back
 */
function sendSelectedToBack() {
  const selection = getSelectedObjects();
  selection.forEach(obj => sendToBack(obj));
}

/**
 * Bring object forward
 * @param {fabric.Object} obj - Object to bring forward
 */
function bringForward(obj) {
  if (!canvas || !obj) return;

  obj.bringForward();
  canvas.renderAll();
  notifyListeners();
}

/**
 * Bring selected objects forward
 */
function bringSelectedForward() {
  const selection = getSelectedObjects();
  selection.forEach(obj => bringForward(obj));
}

/**
 * Send object backward
 * @param {fabric.Object} obj - Object to send backward
 */
function sendBackward(obj) {
  if (!canvas || !obj) return;

  obj.sendBackwards();
  canvas.renderAll();
  notifyListeners();
}

/**
 * Send selected objects backward
 */
function sendSelectedBackward() {
  const selection = getSelectedObjects();
  selection.forEach(obj => sendBackward(obj));
}

/**
 * Move object to specific z-index
 * @param {fabric.Object} obj - Object to move
 * @param {number} zIndex - Z-index
 */
function moveToZIndex(obj, zIndex) {
  if (!canvas || !obj) return;

  // Get all objects
  const objects = [];
  canvas.forEachObject(o => objects.push(o));
  
  // Sort by z-index
  objects.sort((a, b) => canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));
  
  // Find target position
  const targetIndex = Math.min(Math.max(zIndex, 0), objects.length - 1);
  
  // Remove and re-add at new position
  canvas.remove(obj);
  canvas.insertAt(obj, targetIndex);
  canvas.renderAll();
  notifyListeners();
}

/**
 * Get object z-index
 * @param {fabric.Object} obj - Object
 * @returns {number} Z-index
 */
function getZIndex(obj) {
  if (!canvas || !obj) return -1;

  const objects = canvas.getObjects();
  return objects.indexOf(obj);
}

// ============================================================================
// Grouping Operations
// ============================================================================

/**
 * Group objects
 * @param {Array} objects - Objects to group
 * @param {Object} options - Group options
 * @returns {fabric.Group|null} Group or null
 */
function groupObjects(objects, options = {}) {
  if (!ARRANGE_CONFIG.ENABLE_GROUPING || !objects || objects.length < 2) {
    return null;
  }

  const groupOptions = {
    selectable: true,
    evented: true,
    hasControls: true,
    hasBorders: true,
    padding: ARRANGE_CONFIG.GROUP_PADDING,
    ...options
  };

  const group = new fabric.Group(objects, groupOptions);
  
  if (canvas) {
    canvas.remove(...objects);
    canvas.add(group);
    canvas.setActiveObject(group);
    canvas.renderAll();
  }

  notifyListeners();
  return group;
}

/**
 * Group selected objects
 * @param {Object} options - Group options
 * @returns {fabric.Group|null} Group or null
 */
function groupSelected(options = {}) {
  const selection = getSelectedObjects();
  return groupObjects(selection, options);
}

/**
 * Ungroup group
 * @param {fabric.Group} group - Group to ungroup
 * @returns {Array} Ungrouped objects
 */
function ungroupGroup(group) {
  if (!ARRANGE_CONFIG.ENABLE_GROUPING || !group || group.type !== 'group') {
    return [];
  }

  const objects = group.getObjects();
  
  if (canvas) {
    canvas.remove(group);
    canvas.add(...objects);
    canvas.setActiveObject(new fabric.ActiveSelection(objects, { canvas }));
    canvas.renderAll();
  }

  notifyListeners();
  return objects;
}

/**
 * Ungroup selected group
 * @returns {Array} Ungrouped objects
 */
function ungroupSelected() {
  const activeObject = canvas ? canvas.getActiveObject() : null;
  
  if (activeObject && activeObject.type === 'group') {
    return ungroupGroup(activeObject);
  }
  
  return [];
}

/**
 * Check if object is a group
 * @param {fabric.Object} obj - Object to check
 * @returns {boolean} True if object is a group
 */
function isGroup(obj) {
  return obj && obj.type === 'group';
}

/**
 * Check if selection can be grouped
 * @returns {boolean} True if selection can be grouped
 */
function canGroupSelection() {
  return getSelectedObjects().length >= 2;
}

/**
 * Check if selection can be ungrouped
 * @returns {boolean} True if selection can be ungrouped
 */
function canUngroupSelection() {
  const activeObject = canvas ? canvas.getActiveObject() : null;
  return activeObject && activeObject.type === 'group';
}

// ============================================================================
// Locking Operations
// ============================================================================

/**
 * Lock object
 * @param {fabric.Object} obj - Object to lock
 */
function lockObject(obj) {
  if (!ARRANGE_CONFIG.ENABLE_LOCKING || !obj) return;

  obj.set({
    selectable: false,
    evented: false,
    hasControls: false,
    hasBorders: false,
    opacity: obj.opacity * ARRANGE_CONFIG.LOCK_OPACITY
  });
  
  obj.locked = true;
  canvas.renderAll();
  notifyListeners();
}

/**
 * Lock selected objects
 */
function lockSelected() {
  const selection = getSelectedObjects();
  selection.forEach(obj => lockObject(obj));
}

/**
 * Unlock object
 * @param {fabric.Object} obj - Object to unlock
 */
function unlockObject(obj) {
  if (!obj) return;

  obj.set({
    selectable: true,
    evented: true,
    hasControls: true,
    hasBorders: true,
    opacity: obj.opacity / ARRANGE_CONFIG.LOCK_OPACITY
  });
  
  obj.locked = false;
  canvas.renderAll();
  notifyListeners();
}

/**
 * Unlock all objects
 */
function unlockAll() {
  if (!canvas) return;

  canvas.forEachObject(obj => {
    if (obj.locked) {
      unlockObject(obj);
    }
  });
}

/**
 * Check if object is locked
 * @param {fabric.Object} obj - Object to check
 * @returns {boolean} True if object is locked
 */
function isLocked(obj) {
  return obj && obj.locked;
}

/**
 * Toggle lock on object
 * @param {fabric.Object} obj - Object to toggle
 */
function toggleLock(obj) {
  if (!obj) return;

  if (isLocked(obj)) {
    unlockObject(obj);
  } else {
    lockObject(obj);
  }
}

// ============================================================================
// Hiding Operations
// ============================================================================

/**
 * Hide object
 * @param {fabric.Object} obj - Object to hide
 */
function hideObject(obj) {
  if (!ARRANGE_CONFIG.ENABLE_HIDING || !obj) return;

  obj.set({ opacity: ARRANGE_CONFIG.HIDE_OPACITY });
  obj.hidden = true;
  canvas.renderAll();
  notifyListeners();
}

/**
 * Hide selected objects
 */
function hideSelected() {
  const selection = getSelectedObjects();
  selection.forEach(obj => hideObject(obj));
}

/**
 * Show object
 * @param {fabric.Object} obj - Object to show
 */
function showObject(obj) {
  if (!obj) return;

  obj.set({ opacity: 1 });
  obj.hidden = false;
  canvas.renderAll();
  notifyListeners();
}

/**
 * Show all objects
 */
function showAll() {
  if (!canvas) return;

  canvas.forEachObject(obj => {
    if (obj.hidden) {
      showObject(obj);
    }
  });
}

/**
 * Check if object is hidden
 * @param {fabric.Object} obj - Object to check
 * @returns {boolean} True if object is hidden
 */
function isHidden(obj) {
  return obj && obj.hidden;
}

/**
 * Toggle visibility on object
 * @param {fabric.Object} obj - Object to toggle
 */
function toggleVisibility(obj) {
  if (!obj) return;

  if (isHidden(obj)) {
    showObject(obj);
  } else {
    hideObject(obj);
  }
}

// ============================================================================
// Arrangement Operations
// ============================================================================

/**
 * Arrange objects in a grid
 * @param {Array} objects - Objects to arrange
 * @param {Object} options - Grid options
 * @returns {Array} Arranged objects
 */
function arrangeInGrid(objects, options = {}) {
  if (!objects || objects.length === 0) return objects;

  const {
    columns = Math.ceil(Math.sqrt(objects.length)),
    spacing = 20,
    startX = 0,
    startY = 0
  } = options;

  const rows = Math.ceil(objects.length / columns);

  objects.forEach((obj, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    
    const x = startX + col * (spacing + (obj.width * obj.scaleX || 0));
    const y = startY + row * (spacing + (obj.height * obj.scaleY || 0));
    
    obj.set({ left: x, top: y });
  });

  if (canvas) {
    canvas.renderAll();
  }

  return objects;
}

/**
 * Arrange selected objects in a grid
 * @param {Object} options - Grid options
 * @returns {Array} Arranged objects
 */
function arrangeSelectedInGrid(options = {}) {
  const selection = getSelectedObjects();
  return arrangeInGrid(selection, options);
}

/**
 * Arrange objects in a circle
 * @param {Array} objects - Objects to arrange
 * @param {Object} options - Circle options
 * @returns {Array} Arranged objects
 */
function arrangeInCircle(objects, options = {}) {
  if (!objects || objects.length === 0) return objects;

  const {
    radius = 100,
    startAngle = 0,
    centerX = 0,
    centerY = 0
  } = options;

  const angleStep = (2 * Math.PI) / objects.length;

  objects.forEach((obj, index) => {
    const angle = startAngle + index * angleStep;
    
    const x = centerX + radius * Math.cos(angle) - (obj.width * obj.scaleX || 0) / 2;
    const y = centerY + radius * Math.sin(angle) - (obj.height * obj.scaleY || 0) / 2;
    
    obj.set({ left: x, top: y });
  });

  if (canvas) {
    canvas.renderAll();
  }

  return objects;
}

/**
 * Arrange selected objects in a circle
 * @param {Object} options - Circle options
 * @returns {Array} Arranged objects
 */
function arrangeSelectedInCircle(options = {}) {
  const selection = getSelectedObjects();
  return arrangeInCircle(selection, options);
}

/**
 * Stack objects horizontally
 * @param {Array} objects - Objects to stack
 * @param {Object} options - Stack options
 * @returns {Array} Stacked objects
 */
function stackHorizontally(objects, options = {}) {
  if (!objects || objects.length === 0) return objects;

  const { spacing = 20, startX = 0, startY = 0 } = options;

  let currentX = startX;

  objects.forEach(obj => {
    obj.set({ left: currentX, top: startY });
    currentX += (obj.width * obj.scaleX || 0) + spacing;
  });

  if (canvas) {
    canvas.renderAll();
  }

  return objects;
}

/**
 * Stack selected objects horizontally
 * @param {Object} options - Stack options
 * @returns {Array} Stacked objects
 */
function stackSelectedHorizontally(options = {}) {
  const selection = getSelectedObjects();
  return stackHorizontally(selection, options);
}

/**
 * Stack objects vertically
 * @param {Array} objects - Objects to stack
 * @param {Object} options - Stack options
 * @returns {Array} Stacked objects
 */
function stackVertically(objects, options = {}) {
  if (!objects || objects.length === 0) return objects;

  const { spacing = 20, startX = 0, startY = 0 } = options;

  let currentY = startY;

  objects.forEach(obj => {
    obj.set({ left: startX, top: currentY });
    currentY += (obj.height * obj.scaleY || 0) + spacing;
  });

  if (canvas) {
    canvas.renderAll();
  }

  return objects;
}

/**
 * Stack selected objects vertically
 * @param {Object} options - Stack options
 * @returns {Array} Stacked objects
 */
function stackSelectedVertically(options = {}) {
  const selection = getSelectedObjects();
  return stackVertically(selection, options);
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
 * Get all objects
 * @returns {Array} All objects
 */
function getAllObjects() {
  if (!canvas) return [];

  const objects = [];
  canvas.forEachObject(obj => objects.push(obj));
  return objects;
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
// Event Handlers
// ============================================================================

/**
 * Handle selection changed
 * @param {Event} e - Event
 */
function handleSelectionChanged(e) {
  notifyListeners();
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  notifyListeners();
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add an arrange listener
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
 * Remove an arrange listener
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
      console.error('Error in arrange listener:', error);
    }
  });
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up arrange tools
 */
function cleanup() {
  if (canvas) {
    canvas.off('selection:created', handleSelectionChanged);
    canvas.off('selection:updated', handleSelectionChanged);
    canvas.off('selection:cleared', handleSelectionCleared);
  }

  canvas = null;
  listeners = [];
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  ARRANGE_CONFIG,
  
  // Initialization
  initArrange,
  setupEventListeners,
  
  // Z-order operations
  bringToFront,
  bringSelectedToFront,
  sendToBack,
  sendSelectedToBack,
  bringForward,
  bringSelectedForward,
  sendBackward,
  sendSelectedBackward,
  moveToZIndex,
  getZIndex,
  
  // Grouping operations
  groupObjects,
  groupSelected,
  ungroupGroup,
  ungroupSelected,
  isGroup,
  canGroupSelection,
  canUngroupSelection,
  
  // Locking operations
  lockObject,
  lockSelected,
  unlockObject,
  unlockAll,
  isLocked,
  toggleLock,
  
  // Hiding operations
  hideObject,
  hideSelected,
  showObject,
  showAll,
  isHidden,
  toggleVisibility,
  
  // Arrangement operations
  arrangeInGrid,
  arrangeSelectedInGrid,
  arrangeInCircle,
  arrangeSelectedInCircle,
  stackHorizontally,
  stackSelectedHorizontally,
  stackVertically,
  stackSelectedVertically,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Cleanup
  cleanup
};
