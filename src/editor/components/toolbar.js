/**
 * Toolbar Component
 * Main toolbar for editor actions
 * 
 * @module editor/components/toolbar
 */

// ============================================================================
// Configuration
// ============================================================================

const TOOLBAR_CONFIG = {
  // Enable toolbar
  ENABLED: true,
  
  // Toolbar position
  POSITION: 'top',
  
  // Toolbar height
  HEIGHT: 50,
  
  // Toolbar background color
  BACKGROUND_COLOR: '#f8f9fa',
  
  // Toolbar border color
  BORDER_COLOR: '#dee2e6',
  
  // Toolbar border width
  BORDER_WIDTH: 1,
  
  // Toolbar border radius
  BORDER_RADIUS: 0,
  
  // Toolbar padding
  PADDING: 8,
  
  // Toolbar margin
  MARGIN: 0,
  
  // Toolbar z-index
  Z_INDEX: 1000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200,
  
  // Toolbar groups
  GROUPS: [
    {
      id: 'file',
      name: 'File',
      icon: '📁',
      tools: [
        { id: 'new', name: 'New', icon: '🆕', action: 'new', shortcut: 'Ctrl+N' },
        { id: 'open', name: 'Open', icon: '📂', action: 'open', shortcut: 'Ctrl+O' },
        { id: 'save', name: 'Save', icon: '💾', action: 'save', shortcut: 'Ctrl+S' },
        { id: 'export', name: 'Export', icon: '📤', action: 'export', shortcut: 'Ctrl+E' }
      ]
    },
    {
      id: 'edit',
      name: 'Edit',
      icon: '✏️',
      tools: [
        { id: 'undo', name: 'Undo', icon: '↩️', action: 'undo', shortcut: 'Ctrl+Z' },
        { id: 'redo', name: 'Redo', icon: '↪️', action: 'redo', shortcut: 'Ctrl+Y' },
        { id: 'cut', name: 'Cut', icon: '✂️', action: 'cut', shortcut: 'Ctrl+X' },
        { id: 'copy', name: 'Copy', icon: '📋', action: 'copy', shortcut: 'Ctrl+C' },
        { id: 'paste', name: 'Paste', icon: '🖌️', action: 'paste', shortcut: 'Ctrl+V' },
        { id: 'duplicate', name: 'Duplicate', icon: '📄', action: 'duplicate', shortcut: 'Ctrl+D' },
        { id: 'delete', name: 'Delete', icon: '🗑️', action: 'delete', shortcut: 'Delete' }
      ]
    },
    {
      id: 'view',
      name: 'View',
      icon: '👁️',
      tools: [
        { id: 'zoomIn', name: 'Zoom In', icon: '🔍+', action: 'zoomIn', shortcut: 'Ctrl++' },
        { id: 'zoomOut', name: 'Zoom Out', icon: '🔍-', action: 'zoomOut', shortcut: 'Ctrl+-' },
        { id: 'zoomReset', name: 'Zoom Reset', icon: '🔍=', action: 'zoomReset', shortcut: 'Ctrl+0' },
        { id: 'zoomFit', name: 'Zoom Fit', icon: '🔍💯', action: 'zoomFit', shortcut: 'Ctrl+1' },
        { id: 'pan', name: 'Pan', icon: '🖱️', action: 'pan', shortcut: 'Space' }
      ]
    },
    {
      id: 'arrange',
      name: 'Arrange',
      icon: '🏗️',
      tools: [
        { id: 'bringToFront', name: 'Bring to Front', icon: '⬆️', action: 'bringToFront', shortcut: 'Ctrl+↑' },
        { id: 'bringForward', name: 'Bring Forward', icon: '↗️', action: 'bringForward', shortcut: 'Ctrl+]' },
        { id: 'sendBackward', name: 'Send Backward', icon: '↘️', action: 'sendBackward', shortcut: 'Ctrl+[' },
        { id: 'sendToBack', name: 'Send to Back', icon: '⬇️', action: 'sendToBack', shortcut: 'Ctrl+↓' },
        { id: 'group', name: 'Group', icon: '📦', action: 'group', shortcut: 'Ctrl+G' },
        { id: 'ungroup', name: 'Ungroup', icon: '📤', action: 'ungroup', shortcut: 'Ctrl+Shift+G' }
      ]
    },
    {
      id: 'align',
      name: 'Align',
      icon: '📏',
      tools: [
        { id: 'alignLeft', name: 'Align Left', icon: '↔️', action: 'alignLeft', shortcut: 'Ctrl+Shift+L' },
        { id: 'alignCenter', name: 'Align Center', icon: '↕️', action: 'alignCenter', shortcut: 'Ctrl+Shift+C' },
        { id: 'alignRight', name: 'Align Right', icon: '↔️', action: 'alignRight', shortcut: 'Ctrl+Shift+R' },
        { id: 'alignTop', name: 'Align Top', icon: '↕️', action: 'alignTop', shortcut: 'Ctrl+Shift+T' },
        { id: 'alignMiddle', name: 'Align Middle', icon: '↔️', action: 'alignMiddle', shortcut: 'Ctrl+Shift+M' },
        { id: 'alignBottom', name: 'Align Bottom', icon: '↕️', action: 'alignBottom', shortcut: 'Ctrl+Shift+B' }
      ]
    }
  ],
  
  // Tool icons
  TOOL_ICONS: {
    new: '🆕',
    open: '📂',
    save: '💾',
    export: '📤',
    undo: '↩️',
    redo: '↪️',
    cut: '✂️',
    copy: '📋',
    paste: '🖌️',
    duplicate: '📄',
    delete: '🗑️',
    zoomIn: '🔍+',
    zoomOut: '🔍-',
    zoomReset: '🔍=',
    zoomFit: '🔍💯',
    pan: '🖱️',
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
  
  // Tool colors
  TOOL_COLORS: {
    file: '#3498db',
    edit: '#2ecc71',
    view: '#f39c12',
    arrange: '#9b59b6',
    align: '#e74c3c'
  },
  
  // Enable groups
  ENABLE_GROUPS: true,
  
  // Enable tooltips
  ENABLE_TOOLTIPS: true,
  
  // Enable shortcuts
  ENABLE_SHORTCUTS: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let toolbarElement = null;
let isVisible = true;
let isInitialized = false;
let selectedObjects = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize toolbar
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Toolbar is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create toolbar element
  createToolbarElement();
  
  // Set up event listeners
  setupEventListeners();
  
  // Set up keyboard shortcuts
  if (TOOLBAR_CONFIG.ENABLE_SHORTCUTS) {
    setupKeyboardShortcuts();
  }
  
  isInitialized = true;
  console.log('Toolbar initialized');
}

/**
 * Create toolbar element
 */
function createToolbarElement() {
  if (typeof document === 'undefined') return;

  toolbarElement = document.createElement('div');
  toolbarElement.id = 'showkit-toolbar';
  toolbarElement.className = 'showkit-toolbar';
  
  // Set styles
  updateStyles();
  
  // Create toolbar content
  createToolbarContent();
  
  // Add to document
  document.body.appendChild(toolbarElement);
}

/**
 * Create toolbar content
 */
function createToolbarContent() {
  if (!toolbarElement) return;
  
  // Clear existing content
  toolbarElement.innerHTML = '';
  
  if (TOOLBAR_CONFIG.ENABLE_GROUPS) {
    const groups = createGroups();
    toolbarElement.appendChild(groups);
  } else {
    const tools = createTools();
    toolbarElement.appendChild(tools);
  }
}

// ============================================================================
// Groups
// ============================================================================

/**
 * Create groups
 * @returns {HTMLElement} Groups element
 */
function createGroups() {
  const groups = document.createElement('div');
  groups.className = 'showkit-toolbar-groups';
  groups.style.cssText = `
    display: flex;
    height: 100%;
    align-items: center;
  `;
  
  TOOLBAR_CONFIG.GROUPS.forEach(group => {
    const groupElement = createGroup(group);
    groups.appendChild(groupElement);
  });
  
  return groups;
}

/**
 * Create group
 * @param {Object} group - Group
 * @returns {HTMLElement} Group element
 */
function createGroup(group) {
  const groupElement = document.createElement('div');
  groupElement.className = 'showkit-toolbar-group';
  groupElement.style.cssText = `
    display: flex;
    align-items: center;
    margin-right: ${TOOLBAR_CONFIG.PADDING * 2}px;
    padding: 0 ${TOOLBAR_CONFIG.PADDING}px;
    border-right: 1px solid ${TOOLBAR_CONFIG.BORDER_COLOR};
    height: 100%;
  `;
  
  // Create group header
  const header = createGroupHeader(group);
  groupElement.appendChild(header);
  
  // Create tools
  const tools = createGroupTools(group);
  groupElement.appendChild(tools);
  
  return groupElement;
}

/**
 * Create group header
 * @param {Object} group - Group
 * @returns {HTMLElement} Group header element
 */
function createGroupHeader(group) {
  const header = document.createElement('div');
  header.className = 'showkit-toolbar-group-header';
  header.style.cssText = `
    display: flex;
    align-items: center;
    margin-right: ${TOOLBAR_CONFIG.PADDING}px;
    font-weight: bold;
    font-size: 12px;
    color: ${TOOLBAR_CONFIG.TOOL_COLORS[group.id] || TOOLBAR_CONFIG.TOOL_COLORS.file};
    cursor: pointer;
  `;
  
  const icon = document.createElement('span');
  icon.textContent = group.icon;
  icon.style.marginRight = '4px';
  header.appendChild(icon);
  
  const name = document.createElement('span');
  name.textContent = group.name;
  header.appendChild(name);
  
  return header;
}

/**
 * Create group tools
 * @param {Object} group - Group
 * @returns {HTMLElement} Group tools element
 */
function createGroupTools(group) {
  const tools = document.createElement('div');
  tools.className = 'showkit-toolbar-group-tools';
  tools.style.cssText = `
    display: flex;
    align-items: center;
  `;
  
  group.tools.forEach(tool => {
    const toolElement = createTool(tool, group);
    tools.appendChild(toolElement);
  });
  
  return tools;
}

// ============================================================================
// Tools
// ============================================================================

/**
 * Create tools
 * @returns {HTMLElement} Tools element
 */
function createTools() {
  const tools = document.createElement('div');
  tools.className = 'showkit-toolbar-tools';
  tools.style.cssText = `
    display: flex;
    height: 100%;
    align-items: center;
    flex-wrap: wrap;
  `;
  
  TOOLBAR_CONFIG.GROUPS.flatMap(group => group.tools).forEach(tool => {
    const toolElement = createTool(tool);
    tools.appendChild(toolElement);
  });
  
  return tools;
}

/**
 * Create tool
 * @param {Object} tool - Tool
 * @param {Object} group - Group (optional)
 * @returns {HTMLElement} Tool element
 */
function createTool(tool, group) {
  const toolElement = document.createElement('button');
  toolElement.className = 'showkit-toolbar-tool';
  toolElement.dataset.toolId = tool.id;
  toolElement.dataset.action = tool.action;
  toolElement.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: ${TOOLBAR_CONFIG.PADDING / 2}px ${TOOLBAR_CONFIG.PADDING}px;
    background-color: ${TOOLBAR_CONFIG.BACKGROUND_COLOR};
    border: 1px solid transparent;
    border-radius: 4px;
    cursor: pointer;
    margin: 0 ${TOOLBAR_CONFIG.PADDING / 2}px;
    transition: all ${TOOLBAR_CONFIG.ANIMATION_DURATION}ms ease;
    min-width: 32px;
    min-height: 32px;
  `;
  
  // Add hover effect
  toolElement.onmouseenter = () => {
    toolElement.style.backgroundColor = '#ffffff';
    toolElement.style.borderColor = TOOLBAR_CONFIG.BORDER_COLOR;
  };
  
  toolElement.onmouseleave = () => {
    toolElement.style.backgroundColor = TOOLBAR_CONFIG.BACKGROUND_COLOR;
    toolElement.style.borderColor = 'transparent';
  };
  
  // Add click handler
  toolElement.onclick = () => {
    executeTool(tool);
  };
  
  // Add active state
  if (isToolActive(tool)) {
    toolElement.style.backgroundColor = '#e3f2fd';
    toolElement.style.borderColor = TOOLBAR_CONFIG.TOOL_COLORS[group?.id] || TOOLBAR_CONFIG.TOOL_COLORS.file;
  }
  
  // Add disabled state
  if (isToolDisabled(tool)) {
    toolElement.style.opacity = '0.5';
    toolElement.style.cursor = 'not-allowed';
    toolElement.onclick = null;
  }
  
  // Create icon
  const icon = document.createElement('div');
  icon.className = 'showkit-toolbar-tool-icon';
  icon.textContent = tool.icon || TOOLBAR_CONFIG.TOOL_ICONS[tool.id] || '❓';
  icon.style.cssText = `
    font-size: 18px;
    color: ${TOOLBAR_CONFIG.TOOL_COLORS[group?.id] || TOOLBAR_CONFIG.TOOL_COLORS.file};
  `;
  toolElement.appendChild(icon);
  
  // Add tooltip
  if (TOOLBAR_CONFIG.ENABLE_TOOLTIPS) {
    let tooltip = tool.name;
    if (tool.shortcut) {
      tooltip += ` (${tool.shortcut})`;
    }
    toolElement.title = tooltip;
  }
  
  return toolElement;
}

// ============================================================================
// Tool Actions
// ============================================================================

/**
 * Execute tool
 * @param {Object} tool - Tool
 */
function executeTool(tool) {
  if (isToolDisabled(tool)) return;
  
  console.log(`Executing tool: ${tool.id}`);
  
  // Get action handler
  const handler = getToolHandler(tool.action);
  
  if (handler) {
    handler(tool);
  } else {
    console.warn(`No handler for tool action: ${tool.action}`);
  }
}

/**
 * Get tool handler
 * @param {string} action - Action
 * @returns {Function|null} Handler or null
 */
function getToolHandler(action) {
  const handlers = {
    // File actions
    new: handleNew,
    open: handleOpen,
    save: handleSave,
    export: handleExport,
    
    // Edit actions
    undo: handleUndo,
    redo: handleRedo,
    cut: handleCut,
    copy: handleCopy,
    paste: handlePaste,
    duplicate: handleDuplicate,
    delete: handleDelete,
    
    // View actions
    zoomIn: handleZoomIn,
    zoomOut: handleZoomOut,
    zoomReset: handleZoomReset,
    zoomFit: handleZoomFit,
    pan: handlePan,
    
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
 * Check if tool is active
 * @param {Object} tool - Tool
 * @returns {boolean} True if active
 */
function isToolActive(tool) {
  // Check for active tools based on selection or state
  switch (tool.id) {
    case 'pan':
      // Check if pan mode is active
      return false;
    default:
      return false;
  }
}

/**
 * Check if tool is disabled
 * @param {Object} tool - Tool
 * @returns {boolean} True if disabled
 */
function isToolDisabled(tool) {
  // Check for disabled tools based on selection or state
  switch (tool.id) {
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
    
    case 'redo':
      // Check if redo is available
      return false;
    
    case 'undo':
      // Check if undo is available
      return false;
    
    default:
      return false;
  }
}

// ============================================================================
// Tool Handlers
// ============================================================================

/**
 * Handle new
 */
function handleNew() {
  if (!canvas) return;
  
  // Clear canvas
  canvas.clear();
  canvas.renderAll();
  
  console.log('New document created');
}

/**
 * Handle open
 */
function handleOpen() {
  console.log('Open file');
  
  // Trigger file open dialog
  const importTools = require('../tools/import');
  importTools.openFilePicker();
}

/**
 * Handle save
 */
function handleSave() {
  if (!canvas) return;
  
  console.log('Save document');
  
  // Get canvas JSON
  const json = canvas.toJSON();
  
  // Trigger file save dialog
  const exportTools = require('../tools/export');
  exportTools.saveToFile(JSON.stringify(json, null, 2), 'canvas.json', 'application/json');
}

/**
 * Handle export
 */
function handleExport() {
  if (!canvas) return;
  
  console.log('Export document');
  
  // Show export modal
  const uiManager = require('../ui/ui-manager');
  uiManager.showModal('Export', createExportContent());
}

/**
 * Create export content
 * @returns {HTMLElement} Export content
 */
function createExportContent() {
  const content = document.createElement('div');
  content.style.padding = '16px';
  
  const formats = ['PNG', 'JPEG', 'SVG', 'PDF', 'JSON'];
  
  formats.forEach(format => {
    const button = document.createElement('button');
    button.textContent = `Export as ${format}`;
    button.style.cssText = `
      display: block;
      width: 100%;
      padding: 8px;
      margin: 4px 0;
      background-color: #3498db;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
    `;
    button.onclick = () => {
      exportAs(format.toLowerCase());
    };
    content.appendChild(button);
  });
  
  return content;
}

/**
 * Export as format
 * @param {string} format - Format
 */
function exportAs(format) {
  if (!canvas) return;
  
  const exportTools = require('../tools/export');
  
  switch (format) {
    case 'png':
      exportTools.exportToPNG().then(dataURL => {
        exportTools.download(dataURL, `export-${new Date().toISOString().slice(0, 10)}.png`, 'image/png');
      });
      break;
    case 'jpeg':
      exportTools.exportToJPEG().then(dataURL => {
        exportTools.download(dataURL, `export-${new Date().toISOString().slice(0, 10)}.jpg`, 'image/jpeg');
      });
      break;
    case 'svg':
      exportTools.exportToSVG().then(svg => {
        exportTools.download(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, `export-${new Date().toISOString().slice(0, 10)}.svg`, 'image/svg+xml');
      });
      break;
    case 'pdf':
      exportTools.exportToPDF().then(pdf => {
        exportTools.download(pdf, `export-${new Date().toISOString().slice(0, 10)}.pdf`, 'application/pdf');
      });
      break;
    case 'json':
      exportTools.exportToJSON().then(json => {
        exportTools.download(`data:application/json;charset=utf-8,${encodeURIComponent(json)}`, `export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
      });
      break;
  }
}

/**
 * Handle undo
 */
function handleUndo() {
  if (!canvas) return;
  
  const history = require('../core/history');
  history.undo();
  
  console.log('Undo');
}

/**
 * Handle redo
 */
function handleRedo() {
  if (!canvas) return;
  
  const history = require('../core/history');
  history.redo();
  
  console.log('Redo');
}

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
 * Handle zoom in
 */
function handleZoomIn() {
  if (!canvas) return;
  
  const zoom = require('../utils/zoom');
  zoom.zoomIn();
  
  console.log('Zoom in');
}

/**
 * Handle zoom out
 */
function handleZoomOut() {
  if (!canvas) return;
  
  const zoom = require('../utils/zoom');
  zoom.zoomOut();
  
  console.log('Zoom out');
}

/**
 * Handle zoom reset
 */
function handleZoomReset() {
  if (!canvas) return;
  
  const zoom = require('../utils/zoom');
  zoom.resetZoom();
  
  console.log('Zoom reset');
}

/**
 * Handle zoom fit
 */
function handleZoomFit() {
  if (!canvas) return;
  
  const zoom = require('../utils/zoom');
  zoom.zoomToFit();
  
  console.log('Zoom fit');
}

/**
 * Handle pan
 */
function handlePan() {
  if (!canvas) return;
  
  const zoom = require('../utils/zoom');
  zoom.togglePanMode();
  
  console.log('Pan mode toggled');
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
// Keyboard Shortcuts
// ============================================================================

/**
 * Set up keyboard shortcuts
 */
function setupKeyboardShortcuts() {
  if (typeof document === 'undefined') return;
  
  document.addEventListener('keydown', (e) => {
    // Skip if typing in an input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
      return;
    }
    
    // Get all tools with shortcuts
    const toolsWithShortcuts = TOOLBAR_CONFIG.GROUPS.flatMap(group => 
      group.tools.filter(tool => tool.shortcut)
    );
    
    // Check for matching shortcut
    for (const tool of toolsWithShortcuts) {
      if (matchesShortcut(e, tool.shortcut)) {
        e.preventDefault();
        executeTool(tool);
        break;
      }
    }
  });
}

/**
 * Check if event matches shortcut
 * @param {Event} e - Event
 * @param {string} shortcut - Shortcut
 * @returns {boolean} True if matches
 */
function matchesShortcut(e, shortcut) {
  const parts = shortcut.split('+');
  
  for (const part of parts) {
    switch (part.toLowerCase()) {
      case 'ctrl':
        if (!e.ctrlKey) return false;
        break;
      case 'shift':
        if (!e.shiftKey) return false;
        break;
      case 'alt':
        if (!e.altKey) return false;
        break;
      default:
        if (e.key.toLowerCase() !== part.toLowerCase()) return false;
    }
  }
  
  return true;
}

// ============================================================================
// Selection Management
// ============================================================================

/**
 * Update selection
 * @param {fabric.Object|Array} selection - Selected object(s)
 */
function updateSelection(selection) {
  if (Array.isArray(selection)) {
    selectedObjects = selection;
  } else if (selection) {
    selectedObjects = [selection];
  } else {
    selectedObjects = [];
  }
  
  // Update toolbar
  createToolbarContent();
}

/**
 * Clear selection
 */
function clearSelection() {
  selectedObjects = [];
  
  // Update toolbar
  createToolbarContent();
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;
  
  // Canvas selection change
  canvas.on('selection:created', (e) => {
    updateSelection(e.selected);
  });
  
  canvas.on('selection:updated', (e) => {
    updateSelection(e.selected);
  });
  
  canvas.on('selection:cleared', () => {
    clearSelection();
  });
}

// ============================================================================
// Toolbar Actions
// ============================================================================

/**
 * Show toolbar
 */
function show() {
  if (!toolbarElement) return;
  
  toolbarElement.style.display = 'flex';
  isVisible = true;
}

/**
 * Hide toolbar
 */
function hide() {
  if (!toolbarElement) return;
  
  toolbarElement.style.display = 'none';
  isVisible = false;
}

/**
 * Toggle toolbar
 */
function toggle() {
  if (isVisible) {
    hide();
  } else {
    show();
  }
}

// ============================================================================
// Toolbar State
// ============================================================================

/**
 * Check if toolbar is visible
 * @returns {boolean} True if visible
 */
function isToolbarVisible() {
  return isVisible;
}

/**
 * Check if toolbar is initialized
 * @returns {boolean} True if initialized
 */
function isToolbarInitialized() {
  return isInitialized;
}

/**
 * Get toolbar configuration
 * @returns {Object} Toolbar configuration
 */
function getToolbarConfig() {
  return { ...TOOLBAR_CONFIG };
}

// ============================================================================
// Toolbar Layout
// ============================================================================

/**
 * Set toolbar position
 * @param {string} position - Position (top, bottom, left, right)
 */
function setPosition(position) {
  TOOLBAR_CONFIG.POSITION = position;
  updateStyles();
}

/**
 * Set toolbar height
 * @param {number} height - Height
 */
function setHeight(height) {
  TOOLBAR_CONFIG.HEIGHT = height;
  updateStyles();
}

/**
 * Update toolbar styles
 */
function updateStyles() {
  if (!toolbarElement) return;
  
  const styles = {
    position: 'fixed',
    height: `${TOOLBAR_CONFIG.HEIGHT}px`,
    backgroundColor: TOOLBAR_CONFIG.BACKGROUND_COLOR,
    border: `${TOOLBAR_CONFIG.BORDER_WIDTH}px solid ${TOOLBAR_CONFIG.BORDER_COLOR}`,
    borderRadius: `${TOOLBAR_CONFIG.BORDER_RADIUS}px`,
    zIndex: TOOLBAR_CONFIG.Z_INDEX,
    display: 'flex'
  };
  
  // Set position-specific styles
  switch (TOOLBAR_CONFIG.POSITION) {
    case 'top':
      styles.left = '0';
      styles.right = '0';
      styles.top = `${TOOLBAR_CONFIG.MARGIN}px`;
      break;
    case 'bottom':
      styles.left = '0';
      styles.right = '0';
      styles.bottom = `${TOOLBAR_CONFIG.MARGIN}px`;
      break;
    case 'left':
      styles.left = `${TOOLBAR_CONFIG.MARGIN}px`;
      styles.top = '0';
      styles.bottom = '0';
      styles.width = `${TOOLBAR_CONFIG.HEIGHT}px`;
      styles.height = 'auto';
      styles.flexDirection = 'column';
      break;
    case 'right':
      styles.right = `${TOOLBAR_CONFIG.MARGIN}px`;
      styles.top = '0';
      styles.bottom = '0';
      styles.width = `${TOOLBAR_CONFIG.HEIGHT}px`;
      styles.height = 'auto';
      styles.flexDirection = 'column';
      break;
  }
  
  // Apply styles
  Object.assign(toolbarElement.style, styles);
}

// ============================================================================
// Toolbar Update
// ============================================================================

/**
 * Update toolbar
 */
function update() {
  if (!isInitialized) return;
  
  createToolbarContent();
}

/**
 * Refresh toolbar
 */
function refresh() {
  if (!isInitialized) return;
  
  // Recreate toolbar element
  if (toolbarElement) {
    toolbarElement.remove();
    toolbarElement = null;
  }
  
  createToolbarElement();
  setupEventListeners();
  
  if (TOOLBAR_CONFIG.ENABLE_SHORTCUTS) {
    setupKeyboardShortcuts();
  }
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up toolbar
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Remove toolbar element
  if (toolbarElement) {
    toolbarElement.remove();
    toolbarElement = null;
  }
  
  canvas = null;
  isVisible = true;
  isInitialized = false;
  selectedObjects = [];
  
  console.log('Toolbar cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  TOOLBAR_CONFIG,
  
  // Initialization
  init,
  
  // Toolbar actions
  show,
  hide,
  toggle,
  
  // Toolbar state
  isToolbarVisible,
  isToolbarInitialized,
  getToolbarConfig,
  
  // Toolbar layout
  setPosition,
  setHeight,
  updateStyles,
  
  // Toolbar update
  update,
  refresh,
  
  // Selection management
  updateSelection,
  clearSelection,
  
  // Cleanup
  cleanup
};
