/**
 * Keyboard Shortcuts Manager
 * Handles keyboard shortcuts for the editor
 * 
 * @module editor/core/keyboard
 */

// ============================================================================
// Configuration
// ============================================================================

const KEYBOARD_CONFIG = {
  // Enable keyboard shortcuts
  ENABLED: true,
  
  // Use Ctrl key (true) or Cmd key (false) for primary modifier
  USE_CTRL: true,
  
  // Prevent default browser behavior for shortcuts
  PREVENT_DEFAULT: true,
  
  // Shortcut categories
  CATEGORIES: {
    FILE: 'File',
    EDIT: 'Edit',
    VIEW: 'View',
    ARRANGE: 'Arrange',
    TOOLS: 'Tools',
    CUSTOM: 'Custom'
  }
};

// ============================================================================
// Default Shortcuts
// ============================================================================

const DEFAULT_SHORTCUTS = {
  // File actions
  new: { keys: 'Ctrl+N', category: KEYBOARD_CONFIG.CATEGORIES.FILE, description: 'New document' },
  open: { keys: 'Ctrl+O', category: KEYBOARD_CONFIG.CATEGORIES.FILE, description: 'Open document' },
  save: { keys: 'Ctrl+S', category: KEYBOARD_CONFIG.CATEGORIES.FILE, description: 'Save document' },
  saveAs: { keys: 'Ctrl+Shift+S', category: KEYBOARD_CONFIG.CATEGORIES.FILE, description: 'Save as...' },
  export: { keys: 'Ctrl+E', category: KEYBOARD_CONFIG.CATEGORIES.FILE, description: 'Export' },
  
  // Edit actions
  undo: { keys: 'Ctrl+Z', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Undo' },
  redo: { keys: 'Ctrl+Y', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Redo' },
  cut: { keys: 'Ctrl+X', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Cut' },
  copy: { keys: 'Ctrl+C', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Copy' },
  paste: { keys: 'Ctrl+V', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Paste' },
  duplicate: { keys: 'Ctrl+D', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Duplicate' },
  delete: { keys: ['Delete', 'Backspace'], category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Delete' },
  selectAll: { keys: 'Ctrl+A', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Select all' },
  deselectAll: { keys: 'Ctrl+Shift+A', category: KEYBOARD_CONFIG.CATEGORIES.EDIT, description: 'Deselect all' },
  
  // View actions
  zoomIn: { keys: 'Ctrl+Plus', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Zoom in' },
  zoomOut: { keys: 'Ctrl+Minus', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Zoom out' },
  zoomReset: { keys: 'Ctrl+0', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Reset zoom' },
  zoomFit: { keys: 'Ctrl+1', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Zoom to fit' },
  panUp: { keys: 'ArrowUp', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Pan up' },
  panDown: { keys: 'ArrowDown', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Pan down' },
  panLeft: { keys: 'ArrowLeft', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Pan left' },
  panRight: { keys: 'ArrowRight', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Pan right' },
  togglePalette: { keys: 'Ctrl+Shift+P', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Toggle palette' },
  toggleProperties: { keys: 'Ctrl+Shift+E', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Toggle properties' },
  toggleSnapping: { keys: 'Ctrl+Shift+G', category: KEYBOARD_CONFIG.CATEGORIES.VIEW, description: 'Toggle snapping' },
  
  // Arrange actions
  bringToFront: { keys: 'Ctrl+Shift+]', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Bring to front' },
  sendToBack: { keys: 'Ctrl+Shift+[', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Send to back' },
  bringForward: { keys: 'Ctrl+]', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Bring forward' },
  sendBackward: { keys: 'Ctrl+[', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Send backward' },
  alignLeft: { keys: 'Ctrl+Shift+L', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align left' },
  alignCenter: { keys: 'Ctrl+Shift+C', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align center' },
  alignRight: { keys: 'Ctrl+Shift+R', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align right' },
  alignTop: { keys: 'Ctrl+Shift+T', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align top' },
  alignMiddle: { keys: 'Ctrl+Shift+M', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align middle' },
  alignBottom: { keys: 'Ctrl+Shift+B', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Align bottom' },
  distributeHorizontal: { keys: 'Ctrl+Shift+H', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Distribute horizontally' },
  distributeVertical: { keys: 'Ctrl+Shift+V', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Distribute vertically' },
  
  // Tool actions
  selectTool: { keys: 'V', category: KEYBOARD_CONFIG.CATEGORIES.TOOLS, description: 'Select tool' },
  panTool: { keys: 'H', category: KEYBOARD_CONFIG.CATEGORIES.TOOLS, description: 'Pan tool' },
  textTool: { keys: 'T', category: KEYBOARD_CONFIG.CATEGORIES.TOOLS, description: 'Text tool' },
  
  // Nudge actions
  nudgeUp: { keys: 'ArrowUp', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge up', modifier: 'noModifier' },
  nudgeDown: { keys: 'ArrowDown', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge down', modifier: 'noModifier' },
  nudgeLeft: { keys: 'ArrowLeft', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge left', modifier: 'noModifier' },
  nudgeRight: { keys: 'ArrowRight', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge right', modifier: 'noModifier' },
  nudgeUpLarge: { keys: 'Shift+ArrowUp', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge up (large)', modifier: 'shift' },
  nudgeDownLarge: { keys: 'Shift+ArrowDown', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge down (large)', modifier: 'shift' },
  nudgeLeftLarge: { keys: 'Shift+ArrowLeft', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge left (large)', modifier: 'shift' },
  nudgeRightLarge: { keys: 'Shift+ArrowRight', category: KEYBOARD_CONFIG.CATEGORIES.ARRANGE, description: 'Nudge right (large)', modifier: 'shift' }
};

// ============================================================================
// State
// ============================================================================

let shortcuts = { ...deepClone(DEFAULT_SHORTCUTS) };
let listeners = [];
let isEnabled = KEYBOARD_CONFIG.ENABLED;
let activeElement = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize keyboard shortcuts manager
 * @param {Object} customShortcuts - Custom shortcuts to override defaults
 */
function initKeyboard(customShortcuts = {}) {
  // Merge custom shortcuts with defaults
  shortcuts = {
    ...deepClone(DEFAULT_SHORTCUTS),
    ...deepClone(customShortcuts)
  };
  
  // Set up global event listener
  setupGlobalListener();
  
  // Enable by default
  setEnabled(KEYBOARD_CONFIG.ENABLED);
}

/**
 * Set up global keyboard event listener
 */
function setupGlobalListener() {
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', handleKeyDown);
  }
}

/**
 * Remove global keyboard event listener
 */
function removeGlobalListener() {
  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', handleKeyDown);
  }
}

// ============================================================================
// Shortcut Management
// ============================================================================

/**
 * Get all shortcuts
 * @returns {Object} All shortcuts
 */
function getShortcuts() {
  return { ...shortcuts };
}

/**
 * Get shortcut by action name
 * @param {string} action - Action name
 * @returns {Object|null} Shortcut or null
 */
function getShortcut(action) {
  return shortcuts[action] ? { ...shortcuts[action] } : null;
}

/**
 * Set a shortcut
 * @param {string} action - Action name
 * @param {Object} shortcut - Shortcut configuration
 */
function setShortcut(action, shortcut) {
  shortcuts[action] = { ...shortcut };
  notifyListeners();
}

/**
 * Remove a shortcut
 * @param {string} action - Action name
 */
function removeShortcut(action) {
  delete shortcuts[action];
  notifyListeners();
}

/**
 * Reset shortcuts to defaults
 */
function resetShortcuts() {
  shortcuts = { ...deepClone(DEFAULT_SHORTCUTS) };
  notifyListeners();
}

/**
 * Get shortcuts by category
 * @param {string} category - Category name
 * @returns {Object} Shortcuts in category
 */
function getShortcutsByCategory(category) {
  const result = {};
  
  for (const [action, shortcut] of Object.entries(shortcuts)) {
    if (shortcut.category === category) {
      result[action] = { ...shortcut };
    }
  }
  
  return result;
}

/**
 * Get all categories
 * @returns {Array} Array of category names
 */
function getCategories() {
  const categories = new Set();
  
  for (const shortcut of Object.values(shortcuts)) {
    if (shortcut.category) {
      categories.add(shortcut.category);
    }
  }
  
  return Array.from(categories);
}

// ============================================================================
// Enable/Disable
// ============================================================================

/**
 * Enable keyboard shortcuts
 */
function enable() {
  setEnabled(true);
}

/**
 * Disable keyboard shortcuts
 */
function disable() {
  setEnabled(false);
}

/**
 * Set enabled state
 * @param {boolean} enabled - Whether shortcuts are enabled
 */
function setEnabled(enabled) {
  isEnabled = enabled;
  notifyListeners();
}

/**
 * Check if shortcuts are enabled
 * @returns {boolean} True if enabled
 */
function isShortcutsEnabled() {
  return isEnabled;
}

// ============================================================================
// Active Element
// ============================================================================

/**
 * Set active element (element that should receive keyboard input)
 * @param {HTMLElement} element - Active element
 */
function setActiveElement(element) {
  activeElement = element;
}

/**
 * Get active element
 * @returns {HTMLElement} Active element
 */
function getActiveElement() {
  return activeElement;
}

/**
 * Clear active element
 */
function clearActiveElement() {
  activeElement = null;
}

// ============================================================================
// Key Handling
// ============================================================================

/**
 * Handle key down event
 * @param {KeyboardEvent} e - Keyboard event
 */
function handleKeyDown(e) {
  // Skip if not enabled
  if (!isEnabled) return;
  
  // Skip if typing in an input element
  const tagName = e.target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return;
  }
  
  // Skip if active element is set and it's not the target
  if (activeElement && activeElement !== e.target) {
    return;
  }
  
  // Get key combination
  const keyCombination = getKeyCombination(e);
  
  // Find matching shortcut
  const action = findMatchingShortcut(keyCombination);
  
  if (action) {
    // Prevent default if configured
    if (KEYBOARD_CONFIG.PREVENT_DEFAULT) {
      e.preventDefault();
    }
    
    // Trigger action
    triggerAction(action, e);
  }
}

/**
 * Get key combination from event
 * @param {KeyboardEvent} e - Keyboard event
 * @returns {string} Key combination string
 */
function getKeyCombination(e) {
  const parts = [];
  
  // Modifier keys
  if (e.ctrlKey || e.metaKey) {
    parts.push(KEYBOARD_CONFIG.USE_CTRL ? 'Ctrl' : 'Cmd');
  }
  if (e.shiftKey) {
    parts.push('Shift');
  }
  if (e.altKey) {
    parts.push('Alt');
  }
  
  // Main key
  let key = e.key;
  
  // Handle special keys
  if (key === ' ') {
    key = 'Space';
  } else if (key === '+') {
    key = 'Plus';
  } else if (key === '-') {
    key = 'Minus';
  } else if (key === '=') {
    key = 'Equals';
  }
  
  parts.push(key);
  
  return parts.join('+');
}

/**
 * Find matching shortcut for key combination
 * @param {string} keyCombination - Key combination
 * @returns {string|null} Action name or null
 */
function findMatchingShortcut(keyCombination) {
  for (const [action, shortcut] of Object.entries(shortcuts)) {
    const keys = Array.isArray(shortcut.keys) ? shortcut.keys : [shortcut.keys];
    
    for (const key of keys) {
      if (key.toLowerCase() === keyCombination.toLowerCase()) {
        return action;
      }
    }
  }
  
  return null;
}

/**
 * Trigger an action
 * @param {string} action - Action name
 * @param {KeyboardEvent} e - Original event
 */
function triggerAction(action, e) {
  // Notify listeners
  notifyListeners(action, e);
  
  // Log action
  if (typeof console !== 'undefined') {
    console.log(`Keyboard shortcut: ${action}`);
  }
}

// ============================================================================
// Action Triggering
// ============================================================================

/**
 * Programmatically trigger a shortcut action
 * @param {string} action - Action name
 * @param {Object} options - Options
 */
function triggerShortcut(action, options = {}) {
  const shortcut = getShortcut(action);
  
  if (!shortcut) {
    console.warn(`No shortcut defined for action: ${action}`);
    return false;
  }
  
  // Create a mock event
  const mockEvent = {
    type: 'keydown',
    key: shortcut.keys.split('+').pop(),
    ctrlKey: shortcut.keys.includes('Ctrl'),
    shiftKey: shortcut.keys.includes('Shift'),
    altKey: shortcut.keys.includes('Alt'),
    metaKey: shortcut.keys.includes('Cmd'),
    preventDefault: () => {},
    stopPropagation: () => {},
    ...options
  };
  
  // Trigger the action
  triggerAction(action, mockEvent);
  
  return true;
}

/**
 * Check if a key combination is registered
 * @param {string} keyCombination - Key combination
 * @returns {boolean} True if registered
 */
function isKeyCombinationRegistered(keyCombination) {
  return findMatchingShortcut(keyCombination) !== null;
}

/**
 * Get action for key combination
 * @param {string} keyCombination - Key combination
 * @returns {string|null} Action name or null
 */
function getActionForKeyCombination(keyCombination) {
  return findMatchingShortcut(keyCombination);
}

// ============================================================================
// Key Codes
// ============================================================================

const KEY_CODES = {
  // Modifier keys
  Ctrl: 17,
  Control: 17,
  Cmd: 91,
  Command: 91,
  Shift: 16,
  Alt: 18,
  Option: 18,
  Meta: 91,
  Windows: 91,
  
  // Navigation keys
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowLeft: 37,
  ArrowRight: 39,
  Up: 38,
  Down: 40,
  Left: 37,
  Right: 39,
  
  // Function keys
  F1: 112,
  F2: 113,
  F3: 114,
  F4: 115,
  F5: 116,
  F6: 117,
  F7: 118,
  F8: 119,
  F9: 120,
  F10: 121,
  F11: 122,
  F12: 123,
  
  // Special keys
  Escape: 27,
  Esc: 27,
  Enter: 13,
  Return: 13,
  Space: 32,
  Tab: 9,
  Backspace: 8,
  Delete: 46,
  Del: 46,
  Insert: 45,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
  
  // Number keys
  0: 48,
  1: 49,
  2: 50,
  3: 51,
  4: 52,
  5: 53,
  6: 54,
  7: 55,
  8: 56,
  9: 57,
  
  // Numpad keys
  Numpad0: 96,
  Numpad1: 97,
  Numpad2: 98,
  Numpad3: 99,
  Numpad4: 100,
  Numpad5: 101,
  Numpad6: 102,
  Numpad7: 103,
  Numpad8: 104,
  Numpad9: 105,
  NumpadAdd: 107,
  NumpadSubtract: 109,
  NumpadMultiply: 106,
  NumpadDivide: 111,
  NumpadDecimal: 110,
  NumpadEnter: 13,
  
  // Symbol keys
  Plus: 187,
  Minus: 189,
  Equals: 187,
  
  // Letter keys
  A: 65,
  B: 66,
  C: 67,
  D: 68,
  E: 69,
  F: 70,
  G: 71,
  H: 72,
  I: 73,
  J: 74,
  K: 75,
  L: 76,
  M: 77,
  N: 78,
  O: 79,
  P: 80,
  Q: 81,
  R: 82,
  S: 83,
  T: 84,
  U: 85,
  V: 86,
  W: 87,
  X: 88,
  Y: 89,
  Z: 90
};

/**
 * Get key code for a key name
 * @param {string} key - Key name
 * @returns {number|null} Key code or null
 */
function getKeyCode(key) {
  const normalizedKey = key.replace(/^[+\-]/, '').trim();
  return KEY_CODES[normalizedKey] || null;
}

/**
 * Get key name for a key code
 * @param {number} code - Key code
 * @returns {string|null} Key name or null
 */
function getKeyName(code) {
  for (const [key, value] of Object.entries(KEY_CODES)) {
    if (value === code) {
      return key;
    }
  }
  return null;
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add a keyboard shortcut listener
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
 * Remove a keyboard shortcut listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify all listeners of keyboard event
 * @param {string} action - Action name
 * @param {KeyboardEvent} e - Event
 */
function notifyListeners(action, e) {
  listeners.forEach(listener => {
    try {
      listener(action, e);
    } catch (error) {
      console.error('Error in keyboard listener:', error);
    }
  });
}

// ============================================================================
// Utility Functions
// ============================================================================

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
 * Check if event matches shortcut
 * @param {KeyboardEvent} e - Event
 * @param {Object} shortcut - Shortcut configuration
 * @returns {boolean} True if event matches shortcut
 */
function matchesShortcut(e, shortcut) {
  const keys = Array.isArray(shortcut.keys) ? shortcut.keys : [shortcut.keys];
  
  for (const key of keys) {
    if (matchesKeyCombination(e, key)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Check if event matches key combination
 * @param {KeyboardEvent} e - Event
 * @param {string} keyCombination - Key combination string
 * @returns {boolean} True if event matches
 */
function matchesKeyCombination(e, keyCombination) {
  const parts = keyCombination.split('+');
  const eventParts = getKeyCombination(e).split('+');
  
  if (parts.length !== eventParts.length) {
    return false;
  }
  
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].toLowerCase();
    const eventPart = eventParts[i].toLowerCase();
    
    // Handle Ctrl/Cmd
    if (part === 'ctrl' || part === 'cmd') {
      if (!(e.ctrlKey || e.metaKey)) {
        return false;
      }
    } else if (part !== eventPart) {
      return false;
    }
  }
  
  return true;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  KEYBOARD_CONFIG,
  DEFAULT_SHORTCUTS,
  KEY_CODES,
  
  // Initialization
  initKeyboard,
  setupGlobalListener,
  removeGlobalListener,
  
  // Shortcut management
  getShortcuts,
  getShortcut,
  setShortcut,
  removeShortcut,
  resetShortcuts,
  getShortcutsByCategory,
  getCategories,
  
  // Enable/disable
  enable,
  disable,
  setEnabled,
  isShortcutsEnabled,
  
  // Active element
  setActiveElement,
  getActiveElement,
  clearActiveElement,
  
  // Action triggering
  triggerShortcut,
  isKeyCombinationRegistered,
  getActionForKeyCombination,
  
  // Key codes
  getKeyCode,
  getKeyName,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Utility
  getKeyCombination,
  matchesShortcut,
  matchesKeyCombination
};
