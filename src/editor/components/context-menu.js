/**
 * Context Menu Component
 * Right-click context menu for editor
 * 
 * @module editor/components/context-menu
 */

// ============================================================================
// Configuration
// ============================================================================

const CONTEXT_MENU_CONFIG = {
  // Enable context menu
  ENABLED: true,
  
  // Context menu background color
  BACKGROUND_COLOR: '#ffffff',
  
  // Context menu border color
  BORDER_COLOR: '#dee2e6',
  
  // Context menu border width
  BORDER_WIDTH: 1,
  
  // Context menu border radius
  BORDER_RADIUS: 4,
  
  // Context menu shadow
  BOX_SHADOW: '0 2px 10px rgba(0, 0, 0, 0.2)',
  
  // Context menu padding
  PADDING: 4,
  
  // Context menu z-index
  Z_INDEX: 2000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 150,
  
  // Default menu items
  DEFAULT_ITEMS: [
    { id: 'cut', name: 'Cut', icon: '✂️', action: 'cut', shortcut: 'Ctrl+X' },
    { id: 'copy', name: 'Copy', icon: '📋', action: 'copy', shortcut: 'Ctrl+C' },
    { id: 'paste', name: 'Paste', icon: '🖌️', action: 'paste', shortcut: 'Ctrl+V' },
    { id: 'duplicate', name: 'Duplicate', icon: '📄', action: 'duplicate', shortcut: 'Ctrl+D' },
    { id: 'separator1', type: 'separator' },
    { id: 'delete', name: 'Delete', icon: '🗑️', action: 'delete', shortcut: 'Delete' },
    { id: 'separator2', type: 'separator' },
    { id: 'bringToFront', name: 'Bring to Front', icon: '⬆️', action: 'bringToFront' },
    { id: 'bringForward', name: 'Bring Forward', icon: '↗️', action: 'bringForward' },
    { id: 'sendBackward', name: 'Send Backward', icon: '↘️', action: 'sendBackward' },
    { id: 'sendToBack', name: 'Send to Back', icon: '⬇️', action: 'sendToBack' },
    { id: 'separator3', type: 'separator' },
    { id: 'group', name: 'Group', icon: '📦', action: 'group', shortcut: 'Ctrl+G' },
    { id: 'ungroup', name: 'Ungroup', icon: '📤', action: 'ungroup', shortcut: 'Ctrl+Shift+G' },
    { id: 'separator4', type: 'separator' },
    { id: 'alignLeft', name: 'Align Left', icon: '↔️', action: 'alignLeft' },
    { id: 'alignCenter', name: 'Align Center', icon: '↕️', action: 'alignCenter' },
    { id: 'alignRight', name: 'Align Right', icon: '↔️', action: 'alignRight' },
    { id: 'alignTop', name: 'Align Top', icon: '↕️', action: 'alignTop' },
    { id: 'alignMiddle', name: 'Align Middle', icon: '↔️', action: 'alignMiddle' },
    { id: 'alignBottom', name: 'Align Bottom', icon: '↕️', action: 'alignBottom' }
  ],
  
  // Menu item icons
  MENU_ITEM_ICONS: {
    cut: '✂️',
    copy: '📋',
    paste: '🖌️',
    duplicate: '📄',
    delete: '🗑️',
    bringToFront: '⬆️',
    bringForward: '↗️',
    sendBackward: '↘️',
    sendToBack: '⬇️',
    group: '📦',
    ungroup: '📤',
    alignLeft: '↔️',
    alignCenter: '↕️',
    alignRight: '↔️',
    alignTop: '↕️',
    alignMiddle: '↔️',
    alignBottom: '↕️'
  },
  
  // Enable icons
  ENABLE_ICONS: true,
  
  // Enable shortcuts
  ENABLE_SHORTCUTS: true,
  
  // Enable tooltips
  ENABLE_TOOLTIPS: false
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let contextMenuElement = null;
let isVisible = false;
let isInitialized = false;
let position = { x: 0, y: 0 };
let items = [];
let selectedObjects = [];
let clickHandler = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize context menu
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Context Menu is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create context menu element
  createContextMenuElement();
  
  // Set up event listeners
  setupEventListeners();
  
  isInitialized = true;
  console.log('Context Menu initialized');
}

/**
 * Create context menu element
 */
function createContextMenuElement() {
  if (typeof document === 'undefined') return;

  contextMenuElement = document.createElement('div');
  contextMenuElement.id = 'showkit-context-menu';
  contextMenuElement.className = 'showkit-context-menu';
  
  // Set styles
  updateStyles();
  
  // Hide by default
  contextMenuElement.style.display = 'none';
  
  // Add to document
  document.body.appendChild(contextMenuElement);
}

// ============================================================================
// Menu Creation
// ============================================================================

/**
 * Create menu
 * @param {Array} menuItems - Menu items
 * @returns {HTMLElement} Menu element
 */
function createMenu(menuItems) {
  const menu = document.createElement('div');
  menu.className = 'showkit-context-menu-menu';
  menu.style.cssText = `
    min-width: 180px;
  `;
  
  menuItems.forEach(item => {
    const itemElement = createMenuItem(item);
    menu.appendChild(itemElement);
  });
  
  return menu;
}

/**
 * Create menu item
 * @param {Object} item - Menu item
 * @returns {HTMLElement} Menu item element
 */
function createMenuItem(item) {
  // Separator
  if (item.type === 'separator') {
    const separator = document.createElement('div');
    separator.className = 'showkit-context-menu-separator';
    separator.style.cssText = `
      height: 1px;
      background-color: ${CONTEXT_MENU_CONFIG.BORDER_COLOR};
      margin: ${CONTEXT_MENU_CONFIG.PADDING / 2}px 0;
    `;
    return separator;
  }
  
  // Regular menu item
  const itemElement = document.createElement('div');
  itemElement.className = 'showkit-context-menu-item';
  itemElement.dataset.action = item.action;
  itemElement.style.cssText = `
    display: flex;
    align-items: center;
    padding: ${CONTEXT_MENU_CONFIG.PADDING}px ${CONTEXT_MENU_CONFIG.PADDING * 2}px;
    cursor: pointer;
    transition: background-color ${CONTEXT_MENU_CONFIG.ANIMATION_DURATION}ms ease;
    white-space: nowrap;
  `;
  
  // Add hover effect
  itemElement.onmouseenter = () => {
    itemElement.style.backgroundColor = '#f0f0f0';
  };
  
  itemElement.onmouseleave = () => {
    itemElement.style.backgroundColor = 'transparent';
  };
  
  // Add click handler
  itemElement.onclick = (e) => {
    e.stopPropagation();
    executeMenuItem(item);
    hide();
  };
  
  // Add disabled state
  if (isMenuItemDisabled(item)) {
    itemElement.style.opacity = '0.5';
    itemElement.style.cursor = 'not-allowed';
    itemElement.onclick = null;
  }
  
  // Create icon
  if (CONTEXT_MENU_CONFIG.ENABLE_ICONS && item.icon) {
    const icon = document.createElement('span');
    icon.className = 'showkit-context-menu-item-icon';
    icon.textContent = item.icon || CONTEXT_MENU_CONFIG.MENU_ITEM_ICONS[item.id] || '';
    icon.style.cssText = `
      margin-right: ${CONTEXT_MENU_CONFIG.PADDING}px;
      font-size: 16px;
    `;
    itemElement.appendChild(icon);
  }
  
  // Create name
  const name = document.createElement('span');
  name.className = 'showkit-context-menu-item-name';
  name.textContent = item.name;
  name.style.cssText = `
    font-size: 13px;
  `;
  itemElement.appendChild(name);
  
  // Create shortcut
  if (CONTEXT_MENU_CONFIG.ENABLE_SHORTCUTS && item.shortcut) {
    const shortcut = document.createElement('span');
    shortcut.className = 'showkit-context-menu-item-shortcut';
    shortcut.textContent = item.shortcut;
    shortcut.style.cssText = `
      margin-left: auto;
      font-size: 11px;
      color: #999999;
    `;
    itemElement.appendChild(shortcut);
  }
  
  // Add tooltip
  if (CONTEXT_MENU_CONFIG.ENABLE_TOOLTIPS && item.name) {
    itemElement.title = item.name;
  }
  
  return itemElement;
}

// ============================================================================
// Menu Actions
// ============================================================================

/**
 * Show context menu
 * @param {Event} e - Event
 * @param {Array} menuItems - Menu items (optional)
 */
function show(e, menuItems) {
  if (!isInitialized || !contextMenuElement) return;
  
  // Hide existing menu
  hide();
  
  // Store position
  position = { x: e.clientX, y: e.clientY };
  
  // Store items
  items = menuItems || CONTEXT_MENU_CONFIG.DEFAULT_ITEMS;
  
  // Get selected objects
  if (canvas) {
    const selection = canvas.getActiveObject();
    if (selection) {
      if (selection.type === 'activeSelection') {
        selectedObjects = selection.getObjects();
      } else {
        selectedObjects = [selection];
      }
    } else {
      selectedObjects = [];
    }
  }
  
  // Create menu
  const menu = createMenu(items);
  contextMenuElement.innerHTML = '';
  contextMenuElement.appendChild(menu);
  
  // Position menu
  positionMenu();
  
  // Show menu
  contextMenuElement.style.display = 'block';
  isVisible = true;
  
  // Add click handler to document
  clickHandler = (e) => {
    e.preventDefault();
    hide();
  };
  document.addEventListener('click', clickHandler);
  
  // Prevent default context menu
  e.preventDefault();
}

/**
 * Position menu
 */
function positionMenu() {
  if (!contextMenuElement) return;
  
  // Get viewport dimensions
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  
  // Get menu dimensions
  const menuWidth = contextMenuElement.offsetWidth;
  const menuHeight = contextMenuElement.offsetHeight;
  
  // Calculate position
  let left = position.x;
  let top = position.y;
  
  // Adjust for viewport boundaries
  if (left + menuWidth > viewportWidth) {
    left = viewportWidth - menuWidth - 10;
  }
  
  if (top + menuHeight > viewportHeight) {
    top = viewportHeight - menuHeight - 10;
  }
  
  // Ensure minimum position
  left = Math.max(10, left);
  top = Math.max(10, top);
  
  // Apply position
  contextMenuElement.style.left = `${left}px`;
  contextMenuElement.style.top = `${top}px`;
}

/**
 * Hide context menu
 */
function hide() {
  if (!isVisible || !contextMenuElement) return;
  
  contextMenuElement.style.display = 'none';
  isVisible = false;
  
  // Remove click handler
  if (clickHandler) {
    document.removeEventListener('click', clickHandler);
    clickHandler = null;
  }
}

/**
 * Toggle context menu
 */
function toggle(e) {
  if (isVisible) {
    hide();
  } else {
    show(e);
  }
}

// ============================================================================
// Menu Item Actions
// ============================================================================

/**
 * Execute menu item
 * @param {Object} item - Menu item
 */
function executeMenuItem(item) {
  if (isMenuItemDisabled(item)) return;
  
  console.log(`Executing menu item: ${item.id}`);
  
  // Get action handler
  const handler = getMenuItemHandler(item.action);
  
  if (handler) {
    handler(item);
  } else {
    console.warn(`No handler for menu item action: ${item.action}`);
  }
}

/**
 * Get menu item handler
 * @param {string} action - Action
 * @returns {Function|null} Handler or null
 */
function getMenuItemHandler(action) {
  const handlers = {
    // Edit actions
    cut: handleCut,
    copy: handleCopy,
    paste: handlePaste,
    duplicate: handleDuplicate,
    delete: handleDelete,
    
    // Arrange actions
    bringToFront: handleBringToFront,
    bringForward: handleBringForward,
    sendBackward: handleSendBackward,
    sendToBack: handleSendToBack,
    group: handleGroup,
    ungroup: handleUngroup,
    
    // Align actions
    alignLeft: handleAlignLeft,
    alignCenter: handleAlignCenter,
    alignRight: handleAlignRight,
    alignTop: handleAlignTop,
    alignMiddle: handleAlignMiddle,
    alignBottom: handleAlignBottom
  };
  
  return handlers[action] || null;
}

/**
 * Check if menu item is disabled
 * @param {Object} item - Menu item
 * @returns {boolean} True if disabled
 */
function isMenuItemDisabled(item) {
  // Check for disabled items based on selection or state
  switch (item.id) {
    case 'cut':
    case 'copy':
    case 'duplicate':
    case 'delete':
    case 'bringToFront':
    case 'bringForward':
    case 'sendBackward':
    case 'sendToBack':
    case 'group':
    case 'ungroup':
    case 'alignLeft':
    case 'alignCenter':
    case 'alignRight':
    case 'alignTop':
    case 'alignMiddle':
    case 'alignBottom':
      return selectedObjects.length === 0;
    
    case 'paste':
      // Check if clipboard has content
      return false;
    
    default:
      return false;
  }
}

// ============================================================================
// Menu Item Handlers
// ============================================================================

/**
 * Handle cut
 */
function handleCut() {
  if (!canvas) return;
  
  const clipboard = require('../core/clipboard');
  clipboard.cut();
  
  console.log('Cut');
}

/**
 * Handle copy
 */
function handleCopy() {
  if (!canvas) return;
  
  const clipboard = require('../core/clipboard');
  clipboard.copy();
  
  console.log('Copy');
}

/**
 * Handle paste
 */
function handlePaste() {
  if (!canvas) return;
  
  const clipboard = require('../core/clipboard');
  clipboard.paste();
  
  console.log('Paste');
}

/**
 * Handle duplicate
 */
function handleDuplicate() {
  if (!canvas) return;
  
  const clipboard = require('../core/clipboard');
  clipboard.duplicate();
  
  console.log('Duplicate');
}

/**
 * Handle delete
 */
function handleDelete() {
  if (!canvas) return;
  
  const activeObject = canvas.getActiveObject();
  if (activeObject) {
    canvas.remove(activeObject);
    canvas.renderAll();
  }
  
  console.log('Delete');
}

/**
 * Handle bring to front
 */
function handleBringToFront() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.bringToFront();
  
  console.log('Bring to front');
}

/**
 * Handle bring forward
 */
function handleBringForward() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.bringForward();
  
  console.log('Bring forward');
}

/**
 * Handle send backward
 */
function handleSendBackward() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.sendBackward();
  
  console.log('Send backward');
}

/**
 * Handle send to back
 */
function handleSendToBack() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.sendToBack();
  
  console.log('Send to back');
}

/**
 * Handle group
 */
function handleGroup() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.group();
  
  console.log('Group');
}

/**
 * Handle ungroup
 */
function handleUngroup() {
  if (!canvas) return;
  
  const arrange = require('../tools/arrange');
  arrange.ungroup();
  
  console.log('Ungroup');
}

/**
 * Handle align left
 */
function handleAlignLeft() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignLeft();
  
  console.log('Align left');
}

/**
 * Handle align center
 */
function handleAlignCenter() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignCenter();
  
  console.log('Align center');
}

/**
 * Handle align right
 */
function handleAlignRight() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignRight();
  
  console.log('Align right');
}

/**
 * Handle align top
 */
function handleAlignTop() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignTop();
  
  console.log('Align top');
}

/**
 * Handle align middle
 */
function handleAlignMiddle() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignMiddle();
  
  console.log('Align middle');
}

/**
 * Handle align bottom
 */
function handleAlignBottom() {
  if (!canvas) return;
  
  const align = require('../tools/align');
  align.alignBottom();
  
  console.log('Align bottom');
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas || typeof document === 'undefined') return;
  
  // Canvas context menu
  const canvasElement = canvas.getElement();
  if (canvasElement) {
    canvasElement.addEventListener('contextmenu', (e) => {
      show(e);
    });
  }
  
  // Document context menu (for non-canvas areas)
  document.addEventListener('contextmenu', (e) => {
    // Only show if clicking on canvas or its container
    if (canvasElement && (canvasElement.contains(e.target) || e.target === canvasElement)) {
      show(e);
    }
  });
  
  // Escape key to hide menu
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isVisible) {
      hide();
    }
  });
}

// ============================================================================
// Context Menu State
// ============================================================================

/**
 * Check if context menu is visible
 * @returns {boolean} True if visible
 */
function isContextMenuVisible() {
  return isVisible;
}

/**
 * Check if context menu is initialized
 * @returns {boolean} True if initialized
 */
function isContextMenuInitialized() {
  return isInitialized;
}

/**
 * Get context menu configuration
 * @returns {Object} Context menu configuration
 */
function getContextMenuConfig() {
  return { ...CONTEXT_MENU_CONFIG };
}

// ============================================================================
// Context Menu Layout
// ============================================================================

/**
 * Update context menu styles
 */
function updateStyles() {
  if (!contextMenuElement) return;
  
  const styles = {
    position: 'absolute',
    backgroundColor: CONTEXT_MENU_CONFIG.BACKGROUND_COLOR,
    border: `${CONTEXT_MENU_CONFIG.BORDER_WIDTH}px solid ${CONTEXT_MENU_CONFIG.BORDER_COLOR}`,
    borderRadius: `${CONTEXT_MENU_CONFIG.BORDER_RADIUS}px`,
    boxShadow: CONTEXT_MENU_CONFIG.BOX_SHADOW,
    zIndex: CONTEXT_MENU_CONFIG.Z_INDEX,
    display: 'none'
  };
  
  // Apply styles
  Object.assign(contextMenuElement.style, styles);
}

// ============================================================================
// Context Menu Update
// ============================================================================

/**
 * Update context menu
 */
function update() {
  if (!isInitialized) return;
  
  // Recreate menu with current items
  if (isVisible) {
    const menu = createMenu(items);
    contextMenuElement.innerHTML = '';
    contextMenuElement.appendChild(menu);
    positionMenu();
  }
}

/**
 * Refresh context menu
 */
function refresh() {
  if (!isInitialized) return;
  
  // Recreate context menu element
  if (contextMenuElement) {
    contextMenuElement.remove();
    contextMenuElement = null;
  }
  
  createContextMenuElement();
  setupEventListeners();
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up context menu
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Hide menu
  hide();
  
  // Remove context menu element
  if (contextMenuElement) {
    contextMenuElement.remove();
    contextMenuElement = null;
  }
  
  canvas = null;
  isVisible = false;
  isInitialized = false;
  position = { x: 0, y: 0 };
  items = [];
  selectedObjects = [];
  clickHandler = null;
  
  console.log('Context Menu cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  CONTEXT_MENU_CONFIG,
  
  // Initialization
  init,
  
  // Context menu actions
  show,
  hide,
  toggle,
  
  // Context menu state
  isContextMenuVisible,
  isContextMenuInitialized,
  getContextMenuConfig,
  
  // Context menu layout
  updateStyles,
  
  // Context menu update
  update,
  refresh,
  
  // Cleanup
  cleanup
};
