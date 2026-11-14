/**
 * Clipboard Manager
 * Handles copy, paste, cut, and duplicate operations for the editor
 * 
 * @module editor/core/clipboard
 */

// ============================================================================
// Configuration
// ============================================================================

const CLIPBOARD_CONFIG = {
  // Enable clipboard functionality
  ENABLED: true,
  
  // Maximum number of items in clipboard history
  MAX_HISTORY_ITEMS: 20,
  
  // Enable clipboard history
  ENABLE_HISTORY: true,
  
  // Offset for pasted items (pixels)
  PASTE_OFFSET: 20,
  
  // Multiplier for large paste offset (Shift + Paste)
  LARGE_PASTE_OFFSET_MULTIPLIER: 5,
  
  // Preserve position when pasting
  PRESERVE_POSITION: false,
  
  // Copy format (json, string, both)
  COPY_FORMAT: 'json'
};

// ============================================================================
// State
// ============================================================================

let clipboard = null;
let clipboardHistory = [];
let historyIndex = -1;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize clipboard manager
 */
function initClipboard() {
  clipboard = null;
  clipboardHistory = [];
  historyIndex = -1;
}

/**
 * Clear clipboard
 */
function clearClipboard() {
  clipboard = null;
  if (CLIPBOARD_CONFIG.ENABLE_HISTORY) {
    clipboardHistory = [];
    historyIndex = -1;
  }
}

// ============================================================================
// Clipboard Operations
// ============================================================================

/**
 * Copy items to clipboard
 * @param {Array} items - Items to copy
 * @param {Object} options - Copy options
 * @returns {Array} Copied items
 */
function copy(items, options = {}) {
  if (!CLIPBOARD_CONFIG.ENABLED || !items || items.length === 0) {
    return [];
  }

  // Create copies of items
  const copies = items.map(item => deepClone(item));
  
  // Store in clipboard
  clipboard = {
    items: copies,
    timestamp: Date.now(),
    options
  };
  
  // Add to history if enabled
  if (CLIPBOARD_CONFIG.ENABLE_HISTORY) {
    addToHistory(clipboard);
  }
  
  // Copy to system clipboard if available
  if (CLIPBOARD_CONFIG.COPY_FORMAT === 'both' || CLIPBOARD_CONFIG.COPY_FORMAT === 'string') {
    copyToSystemClipboard(copies);
  }
  
  return copies;
}

/**
 * Cut items to clipboard
 * @param {Array} items - Items to cut
 * @param {Object} options - Cut options
 * @returns {Array} Cut items
 */
function cut(items, options = {}) {
  if (!CLIPBOARD_CONFIG.ENABLED || !items || items.length === 0) {
    return [];
  }

  // Create copies of items
  const copies = items.map(item => deepClone(item));
  
  // Store in clipboard with cut flag
  clipboard = {
    items: copies,
    timestamp: Date.now(),
    options,
    isCut: true
  };
  
  // Add to history if enabled
  if (CLIPBOARD_CONFIG.ENABLE_HISTORY) {
    addToHistory(clipboard);
  }
  
  return copies;
}

/**
 * Paste items from clipboard
 * @param {Object} options - Paste options
 * @returns {Array} Pasted items
 */
function paste(options = {}) {
  if (!CLIPBOARD_CONFIG.ENABLED || !clipboard) {
    return [];
  }

  // Get offset
  const offset = options.largeOffset 
    ? CLIPBOARD_CONFIG.PASTE_OFFSET * CLIPBOARD_CONFIG.LARGE_PASTE_OFFSET_MULTIPLIER
    : CLIPBOARD_CONFIG.PASTE_OFFSET;
  
  // Get position
  const position = options.position || { x: 0, y: 0 };
  
  // Create copies of items with new positions
  const pastedItems = clipboard.items.map((item, index) => {
    const copy = deepClone(item);
    
    // Apply offset
    if (!CLIPBOARD_CONFIG.PRESERVE_POSITION) {
      copy.x = (item.x || 0) + position.x + (index * offset);
      copy.y = (item.y || 0) + position.y + (index * offset);
    } else {
      copy.x = (item.x || 0) + position.x;
      copy.y = (item.y || 0) + position.y;
    }
    
    // Generate new IDs
    if (copy.id) {
      copy.id = generateId(copy.id);
    }
    
    // Update timestamp
    if (copy.timestamp) {
      copy.timestamp = Date.now();
    }
    
    return copy;
  });
  
  return pastedItems;
}

/**
 * Duplicate items
 * @param {Array} items - Items to duplicate
 * @param {Object} options - Duplicate options
 * @returns {Array} Duplicated items
 */
function duplicate(items, options = {}) {
  if (!CLIPBOARD_CONFIG.ENABLED || !items || items.length === 0) {
    return [];
  }

  // Copy items to clipboard first
  copy(items, options);
  
  // Then paste with offset
  const offset = options.largeOffset 
    ? CLIPBOARD_CONFIG.PASTE_OFFSET * CLIPBOARD_CONFIG.LARGE_PASTE_OFFSET_MULTIPLIER
    : CLIPBOARD_CONFIG.PASTE_OFFSET;
  
  const position = options.position || { x: offset, y: offset };
  
  return paste({ ...options, position });
}

// ============================================================================
// Clipboard History
// ============================================================================

/**
 * Add item to clipboard history
 * @param {Object} item - Clipboard item
 */
function addToHistory(item) {
  if (!CLIPBOARD_CONFIG.ENABLE_HISTORY) return;

  // If we're not at the end of history, truncate future items
  if (historyIndex < clipboardHistory.length - 1) {
    clipboardHistory = clipboardHistory.slice(0, historyIndex + 1);
  }
  
  // Add new item
  clipboardHistory.push(deepClone(item));
  historyIndex = clipboardHistory.length - 1;
  
  // Limit history size
  if (clipboardHistory.length > CLIPBOARD_CONFIG.MAX_HISTORY_ITEMS) {
    clipboardHistory.shift();
    historyIndex--;
  }
}

/**
 * Get clipboard history
 * @returns {Array} Clipboard history
 */
function getHistory() {
  return clipboardHistory.map(item => ({
    items: item.items,
    timestamp: item.timestamp,
    isCut: item.isCut
  }));
}

/**
 * Navigate clipboard history
 * @param {number} delta - History delta (-1 for previous, 1 for next)
 * @returns {Object|null} Clipboard item or null
 */
function navigateHistory(delta) {
  if (!CLIPBOARD_CONFIG.ENABLE_HISTORY) return null;

  const newIndex = historyIndex + delta;
  
  if (newIndex < 0 || newIndex >= clipboardHistory.length) {
    return null;
  }

  historyIndex = newIndex;
  clipboard = deepClone(clipboardHistory[historyIndex]);
  
  return clipboard;
}

/**
 * Get previous clipboard item
 * @returns {Object|null} Previous clipboard item or null
 */
function previousHistory() {
  return navigateHistory(-1);
}

/**
 * Get next clipboard item
 * @returns {Object|null} Next clipboard item or null
 */
function nextHistory() {
  return navigateHistory(1);
}

/**
 * Check if previous history is available
 * @returns {boolean} True if previous history is available
 */
function canPreviousHistory() {
  return CLIPBOARD_CONFIG.ENABLE_HISTORY && historyIndex > 0;
}

/**
 * Check if next history is available
 * @returns {boolean} True if next history is available
 */
function canNextHistory() {
  return CLIPBOARD_CONFIG.ENABLE_HISTORY && historyIndex < clipboardHistory.length - 1;
}

// ============================================================================
// Clipboard State
// ============================================================================

/**
 * Get current clipboard content
 * @returns {Object|null} Current clipboard content
 */
function getClipboard() {
  return clipboard ? deepClone(clipboard) : null;
}

/**
 * Check if clipboard has content
 * @returns {boolean} True if clipboard has content
 */
function hasContent() {
  return clipboard !== null && clipboard.items.length > 0;
}

/**
 * Get number of items in clipboard
 * @returns {number} Number of items
 */
function getItemCount() {
  return clipboard ? clipboard.items.length : 0;
}

/**
 * Check if clipboard content is from cut operation
 * @returns {boolean} True if content is from cut
 */
function isCut() {
  return clipboard ? clipboard.isCut : false;
}

/**
 * Get clipboard timestamp
 * @returns {number} Timestamp
 */
function getTimestamp() {
  return clipboard ? clipboard.timestamp : 0;
}

// ============================================================================
// System Clipboard Integration
// ============================================================================

/**
 * Copy to system clipboard
 * @param {Array} items - Items to copy
 * @returns {boolean} True if successful
 */
function copyToSystemClipboard(items) {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return false;
  }

  try {
    const text = items.map(item => JSON.stringify(item)).join('\n');
    navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.error('Failed to copy to system clipboard:', error);
    return false;
  }
}

/**
 * Paste from system clipboard
 * @returns {Array} Pasted items
 */
async function pasteFromSystemClipboard() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return [];
  }

  try {
    const text = await navigator.clipboard.readText();
    const items = text.split('\n').map(line => {
      try {
        return JSON.parse(line);
      } catch (error) {
        return line;
      }
    }).filter(item => item);
    
    return items;
  } catch (error) {
    console.error('Failed to paste from system clipboard:', error);
    return [];
  }
}

/**
 * Check if system clipboard is available
 * @returns {boolean} True if available
 */
function isSystemClipboardAvailable() {
  return typeof navigator !== 'undefined' && 
         navigator.clipboard !== undefined &&
         typeof navigator.clipboard.writeText === 'function';
}

// ============================================================================
// Module-Specific Operations
// ============================================================================

/**
 * Copy modules to clipboard
 * @param {Array} modules - Modules to copy
 * @param {Object} options - Copy options
 * @returns {Array} Copied modules
 */
function copyModules(modules, options = {}) {
  return copy(modules, { ...options, type: 'modules' });
}

/**
 * Cut modules to clipboard
 * @param {Array} modules - Modules to cut
 * @param {Object} options - Cut options
 * @returns {Array} Cut modules
 */
function cutModules(modules, options = {}) {
  return cut(modules, { ...options, type: 'modules' });
}

/**
 * Paste modules from clipboard
 * @param {Object} options - Paste options
 * @returns {Array} Pasted modules
 */
function pasteModules(options = {}) {
  return paste({ ...options, type: 'modules' });
}

/**
 * Duplicate modules
 * @param {Array} modules - Modules to duplicate
 * @param {Object} options - Duplicate options
 * @returns {Array} Duplicated modules
 */
function duplicateModules(modules, options = {}) {
  return duplicate(modules, { ...options, type: 'modules' });
}

// ============================================================================
// Selection Operations
// ============================================================================

/**
 * Copy selected items
 * @param {Function} getSelected - Function to get selected items
 * @param {Object} options - Copy options
 * @returns {Array} Copied items
 */
function copySelected(getSelected, options = {}) {
  const selected = getSelected();
  return copy(selected, options);
}

/**
 * Cut selected items
 * @param {Function} getSelected - Function to get selected items
 * @param {Function} removeSelected - Function to remove selected items
 * @param {Object} options - Cut options
 * @returns {Array} Cut items
 */
function cutSelected(getSelected, removeSelected, options = {}) {
  const selected = getSelected();
  const cutItems = cut(selected, options);
  
  // Remove selected items
  if (removeSelected && typeof removeSelected === 'function') {
    removeSelected();
  }
  
  return cutItems;
}

/**
 * Paste items at position
 * @param {Object} position - Position to paste at
 * @param {Function} addItems - Function to add items
 * @param {Object} options - Paste options
 * @returns {Array} Pasted items
 */
function pasteAtPosition(position, addItems, options = {}) {
  const pastedItems = paste({ ...options, position });
  
  // Add items
  if (addItems && typeof addItems === 'function') {
    addItems(pastedItems);
  }
  
  return pastedItems;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Generate a unique ID
 * @param {string} prefix - ID prefix
 * @returns {string} Unique ID
 */
function generateId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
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

/**
 * Deep merge objects
 * @param {Object} target - Target object
 * @param {Object} source - Source object
 * @returns {Object} Merged object
 */
function deepMerge(target, source) {
  const output = { ...target };
  
  for (const key in source) {
    if (source.hasOwnProperty(key)) {
      if (source[key] && typeof source[key] === 'object' && 
          !Array.isArray(source[key])) {
        output[key] = deepMerge(output[key] || {}, source[key]);
      } else {
        output[key] = deepClone(source[key]);
      }
    }
  }
  
  return output;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  CLIPBOARD_CONFIG,
  
  // Initialization
  initClipboard,
  clearClipboard,
  
  // Clipboard operations
  copy,
  cut,
  paste,
  duplicate,
  
  // Clipboard history
  addToHistory,
  getHistory,
  navigateHistory,
  previousHistory,
  nextHistory,
  canPreviousHistory,
  canNextHistory,
  
  // Clipboard state
  getClipboard,
  hasContent,
  getItemCount,
  isCut,
  getTimestamp,
  
  // System clipboard
  copyToSystemClipboard,
  pasteFromSystemClipboard,
  isSystemClipboardAvailable,
  
  // Module operations
  copyModules,
  cutModules,
  pasteModules,
  duplicateModules,
  
  // Selection operations
  copySelected,
  cutSelected,
  pasteAtPosition,
  
  // Utility
  generateId,
  deepClone,
  deepMerge
};
