/**
 * @file editor-wysiwyg.js: PowerPoint-like WYSIWYG Editor
 * 
 * Full-featured canvas editor with:
 * - Drag & Drop from palette to canvas
 * - Toolbar with all PowerPoint-like functions
 * - Properties panel for module editing
 * - Canvas size selection (1080p, 4K, custom)
 * - Grid subdivision
 * - Dark/Light theme toggle
 * - Responsive design
 * - Undo/Redo
 * - Copy/Paste
 * - Zoom/Pan
 * - Save/Export
 * 
 * Activation: /edit or ?edit=2
 * SPEC available as window.SHOWKIT_SPEC
 */

(function() {
'use strict';

// ============================================================================
// Configuration
// ============================================================================

const CONFIG = {
  // Canvas sizes
  CANVAS_SIZES: {
    '1080p': { width: 1920, height: 1080, label: '1080p (1920x1080)' },
    '720p': { width: 1280, height: 720, label: '720p (1280x720)' },
    '4K': { width: 3840, height: 2160, label: '4K (3840x2160)' },
    'A4': { width: 2480, height: 3508, label: 'A4 (2480x3508)' },
    'custom': { width: 1920, height: 1080, label: 'Custom' }
  },
  
  // Grid settings
  GRID_SIZE: 20,
  SNAP_DISTANCE: 10,
  
  // Zoom settings
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 3,
  ZOOM_STEP: 0.1,
  
  // Default module sizes
  DEFAULT_MODULE_WIDTH: 200,
  DEFAULT_MODULE_HEIGHT: 100,
  
  // Colors
  COLORS: {
    light: {
      bg: '#f5f5f5',
      toolbar: '#ffffff',
      palette: '#ffffff',
      properties: '#ffffff',
      text: '#333333',
      border: '#cccccc',
      canvas: '#ffffff'
    },
    dark: {
      bg: '#1a1a1a',
      toolbar: '#2d2d2d',
      palette: '#2d2d2d',
      properties: '#2d2d2d',
      text: '#e0e0e0',
      border: '#444444',
      canvas: '#2a2a2a'
    }
  }
};

// ============================================================================
// State
// ============================================================================

let state = {
  canvas: null,
  spec: null,
  theme: 'light',
  canvasSize: '1080p',
  zoomLevel: 1,
  panOffset: { x: 0, y: 0 },
  selectedObjects: [],
  clipboard: null,
  history: [],
  historyIndex: -1,
  isDragging: false,
  dragStart: null,
  gridEnabled: true,
  snapEnabled: true
};

// ============================================================================
// Module Registry
// ============================================================================

const MODULE_TYPES = {
  heading: { 
    name: 'Heading', 
    icon: '📝', 
    category: 'Text',
    color: '#4CAF50',
    default: { text: 'New Heading', size: 24, bold: true }
  },
  paragraph: { 
    name: 'Paragraph', 
    icon: '📄', 
    category: 'Text',
    color: '#2196F3',
    default: { text: 'New Paragraph', size: 16 }
  },
  list: { 
    name: 'List', 
    icon: '📋', 
    category: 'Text',
    color: '#FF9800',
    default: { items: ['Item 1', 'Item 2', 'Item 3'] }
  },
  foot: { 
    name: 'Footer', 
    icon: '👣', 
    category: 'Text',
    color: '#607D8B',
    default: { text: 'Footer text', size: 12 }
  },
  kpiCards: { 
    name: 'KPI Cards', 
    icon: '📊', 
    category: 'Data',
    color: '#9C27B0',
    default: { cards: [{ title: 'KPI 1', value: '100' }] }
  },
  chart: { 
    name: 'Chart', 
    icon: '📈', 
    category: 'Data',
    color: '#F44336',
    default: { type: 'bar', data: [1, 2, 3, 4, 5] }
  },
  table: { 
    name: 'Table', 
    icon: '📑', 
    category: 'Data',
    color: '#00BCD4',
    default: { rows: 3, cols: 3, data: [['A1', 'B1', 'C1'], ['A2', 'B2', 'C2'], ['A3', 'B3', 'C3']] }
  },
  panel: { 
    name: 'Panel', 
    icon: '🟦', 
    category: 'Layout',
    color: '#8BC34A',
    default: { title: 'Panel', children: [] }
  },
  grid2: { 
    name: 'Grid 2x2', 
    icon: '🟨', 
    category: 'Layout',
    color: '#FFEB3B',
    default: { rows: 2, cols: 2, children: [] }
  },
  image: { 
    name: 'Image', 
    icon: '🖼️', 
    category: 'Media',
    color: '#795548',
    default: { src: '', alt: 'Image' }
  }
};

// ============================================================================
// Utility Functions
// ============================================================================

function getColors() {
  return CONFIG.COLORS[state.theme];
}

function createElement(tag, options = {}) {
  const el = document.createElement(tag);
  Object.assign(el.style, options.style || {});
  if (options.className) el.className = options.className;
  if (options.id) el.id = options.id;
  if (options.text) el.textContent = options.text;
  if (options.html) el.innerHTML = options.html;
  if (options.onclick) el.onclick = options.onclick;
  if (options.onchange) el.onchange = options.onchange;
  if (options.oninput) el.oninput = options.oninput;
  return el;
}

function createButton(label, onclick, icon = '') {
  return createElement('button', {
    text: icon + ' ' + label,
    onclick: onclick,
    style: {
      padding: '8px 12px',
      margin: '2px',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      backgroundColor: getColors().toolbar,
      color: getColors().text,
      fontSize: '14px'
    }
  });
}

function createIconButton(icon, onclick, title = '') {
  const btn = createElement('button', {
    html: icon,
    onclick: onclick,
    style: {
      width: '32px',
      height: '32px',
      padding: '0',
      margin: '2px',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      backgroundColor: getColors().toolbar,
      color: getColors().text,
      fontSize: '18px',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  });
  if (title) btn.title = title;
  return btn;
}

// ============================================================================
// Fabric.js Loader
// ============================================================================

let fabricLoaded = false;
const fabricReady = new Promise((resolve, reject) => {
  const checkFabric = () => {
    if (typeof window.fabric !== 'undefined') {
      fabricLoaded = true;
      resolve(window.fabric);
      return true;
    }
    return false;
  };
  
  if (checkFabric()) return;

  console.log('Loading Fabric.js from CDN...');
  const script = document.createElement('script');
  script.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
  script.onload = () => {
    fabricLoaded = true;
    console.log('Fabric.js loaded successfully');
    resolve(window.fabric);
  };
  script.onerror = () => {
    console.error('Failed to load Fabric.js from CDN');
    reject(new Error('Fabric.js failed to load'));
  };
  document.head.appendChild(script);
});

// ============================================================================
// Initialize Editor
// ============================================================================

async function initEditor() {
  try {
    // Wait for Fabric.js
    await fabricReady;
    
    // Get SPEC from window
    state.spec = window.SHOWKIT_SPEC || { topics: [], brand: 'New Presentation' };
    
    console.log('Initializing WYSIWYG editor...');
    
    // Create main container
    createMainContainer();
    
    // Create UI
    createToolbar();
    createPalette();
    createPropertiesPanel();
    createStatusBar();
    createCanvas();
    
    // Load SPEC
    loadSpec(state.spec);
    
    console.log('WYSIWYG editor initialized successfully');
    
  } catch (error) {
    console.error('Failed to initialize WYSIWYG editor:', error);
  }
}

// ============================================================================
// Create Main Container
// ============================================================================

function createMainContainer() {
  // Get the show container
  const showContainer = document.getElementById('show');
  if (!showContainer) {
    console.error('Show container not found');
    return;
  }
  
  // Clear it
  showContainer.innerHTML = '';
  
  // Set styles for full editor mode
  showContainer.style.position = 'relative';
  showContainer.style.width = '100vw';
  showContainer.style.height = '100vh';
  showContainer.style.margin = '0';
  showContainer.style.padding = '0';
  showContainer.style.overflow = 'hidden';
  showContainer.style.backgroundColor = getColors().bg;
  
  // Create editor container
  const editorContainer = createElement('div', {
    id: 'showkit-editor',
    style: {
      position: 'absolute',
      top: '0',
      left: '0',
      right: '0',
      bottom: '0',
      display: 'flex',
      flexDirection: 'column'
    }
  });
  
  showContainer.appendChild(editorContainer);
  
  // Store reference
  state.editorContainer = editorContainer;
}

// ============================================================================
// Create Toolbar
// ============================================================================

function createToolbar() {
  const toolbar = createElement('div', {
    id: 'showkit-toolbar',
    style: {
      backgroundColor: getColors().toolbar,
      borderBottom: `1px solid ${getColors().border}`,
      padding: '8px 16px',
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: '8px'
    }
  });
  
  // Logo/Brand
  const brand = createElement('span', {
    text: 'ShowKit Editor',
    style: {
      fontWeight: 'bold',
      fontSize: '16px',
      color: getColors().text,
      marginRight: '16px'
    }
  });
  toolbar.appendChild(brand);
  
  // File group
  const fileGroup = createElement('div', {
    style: { display: 'flex', alignItems: 'center', marginRight: '16px' }
  });
  fileGroup.appendChild(createButton('New', () => newDeck(), '📄'));
  fileGroup.appendChild(createButton('Open', () => openDeck(), '📂'));
  fileGroup.appendChild(createButton('Save', () => saveDeck(), '💾'));
  fileGroup.appendChild(createButton('Export', () => exportDeck(), '📤'));
  toolbar.appendChild(fileGroup);
  
  // Divider
  toolbar.appendChild(createElement('div', {
    style: { width: '1px', height: '24px', backgroundColor: getColors().border }
  }));
  
  // Edit group
  const editGroup = createElement('div', {
    style: { display: 'flex', alignItems: 'center', margin: '0 16px' }
  });
  editGroup.appendChild(createIconButton('↩️', () => undo(), 'Undo (Ctrl+Z)'));
  editGroup.appendChild(createIconButton('↪️', () => redo(), 'Redo (Ctrl+Y)'));
  editGroup.appendChild(createIconButton('📋', () => copySelected(), 'Copy (Ctrl+C)'));
  editGroup.appendChild(createIconButton('🖌️', () => pasteModule(), 'Paste (Ctrl+V)'));
  editGroup.appendChild(createIconButton('🗑️', () => deleteSelected(), 'Delete'));
  toolbar.appendChild(editGroup);
  
  // Divider
  toolbar.appendChild(createElement('div', {
    style: { width: '1px', height: '24px', backgroundColor: getColors().border }
  }));
  
  // View group
  const viewGroup = createElement('div', {
    style: { display: 'flex', alignItems: 'center', margin: '0 16px' }
  });
  viewGroup.appendChild(createIconButton('+', () => zoomIn(), 'Zoom In'));
  viewGroup.appendChild(createIconButton('-', () => zoomOut(), 'Zoom Out'));
  viewGroup.appendChild(createIconButton('🔍', () => resetZoom(), 'Reset Zoom'));
  viewGroup.appendChild(createIconButton('📐', () => toggleGrid(), 'Toggle Grid'));
  viewGroup.appendChild(createIconButton('🧲', () => toggleSnap(), 'Toggle Snap'));
  toolbar.appendChild(viewGroup);
  
  // Divider
  toolbar.appendChild(createElement('div', {
    style: { width: '1px', height: '24px', backgroundColor: getColors().border }
  }));
  
  // Canvas size selector
  const sizeGroup = createElement('div', {
    style: { display: 'flex', alignItems: 'center', margin: '0 16px' }
  });
  const sizeSelect = createElement('select', {
    onchange: (e) => setCanvasSize(e.target.value),
    style: {
      padding: '6px 10px',
      borderRadius: '4px',
      border: `1px solid ${getColors().border}`,
      backgroundColor: getColors().toolbar,
      color: getColors().text,
      fontSize: '14px'
    }
  });
  Object.entries(CONFIG.CANVAS_SIZES).forEach(([key, size]) => {
    const option = createElement('option', {
      text: size.label,
      value: key
    });
    if (key === state.canvasSize) option.selected = true;
    sizeSelect.appendChild(option);
  });
  sizeGroup.appendChild(createElement('span', {
    text: 'Canvas: ',
    style: { marginRight: '8px', color: getColors().text }
  }));
  sizeGroup.appendChild(sizeSelect);
  toolbar.appendChild(sizeGroup);
  
  // Theme toggle
  const themeGroup = createElement('div', {
    style: { display: 'flex', alignItems: 'center', marginLeft: 'auto' }
  });
  const themeToggle = createElement('button', {
    text: state.theme === 'light' ? '🌙 Dark' : '☀️ Light',
    onclick: () => toggleTheme(),
    style: {
      padding: '8px 12px',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      backgroundColor: getColors().toolbar,
      color: getColors().text,
      fontSize: '14px'
    }
  });
  themeGroup.appendChild(themeToggle);
  toolbar.appendChild(themeGroup);
  
  state.editorContainer.appendChild(toolbar);
  state.toolbar = toolbar;
}

// ============================================================================
// Create Palette
// ============================================================================

function createPalette() {
  const palette = createElement('div', {
    id: 'showkit-palette',
    style: {
      position: 'absolute',
      top: '48px',
      left: '16px',
      width: '200px',
      backgroundColor: getColors().palette,
      border: `1px solid ${getColors().border}`,
      borderRadius: '8px',
      padding: '12px',
      zIndex: '1000',
      maxHeight: 'calc(100vh - 60px)',
      overflowY: 'auto'
    }
  });
  
  // Title
  const title = createElement('div', {
    text: '🎨 Modules',
    style: {
      fontWeight: 'bold',
      fontSize: '16px',
      color: getColors().text,
      marginBottom: '12px',
      paddingBottom: '8px',
      borderBottom: `1px solid ${getColors().border}`
    }
  });
  palette.appendChild(title);
  
  // Search box
  const searchBox = createElement('input', {
    type: 'text',
    placeholder: 'Search modules...',
    oninput: (e) => filterPalette(e.target.value),
    style: {
      width: '100%',
      padding: '8px',
      marginBottom: '12px',
      borderRadius: '4px',
      border: `1px solid ${getColors().border}`,
      backgroundColor: getColors().toolbar,
      color: getColors().text,
      fontSize: '14px'
    }
  });
  palette.appendChild(searchBox);
  state.paletteSearch = searchBox;
  
  // Module buttons by category
  const categories = {};
  Object.entries(MODULE_TYPES).forEach(([key, module]) => {
    if (!categories[module.category]) {
      categories[module.category] = [];
    }
    categories[module.category].push({ key, module });
  });
  
  Object.entries(categories).forEach(([category, modules]) => {
    // Category header
    const categoryHeader = createElement('div', {
      text: category,
      style: {
        fontWeight: 'bold',
        fontSize: '14px',
        color: getColors().text,
        margin: '12px 0 8px 0',
        paddingBottom: '4px',
        borderBottom: `1px solid ${getColors().border}`
      }
    });
    palette.appendChild(categoryHeader);
    
    // Module buttons
    modules.forEach(({ key, module }) => {
      const btn = createElement('button', {
        html: `${module.icon} ${module.name}`,
        onclick: () => addModule(key),
        style: {
          width: '100%',
          padding: '10px 12px',
          margin: '4px 0',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          backgroundColor: module.color,
          color: '#fff',
          fontSize: '14px',
          textAlign: 'left',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          // Drag & Drop
          draggable: true
        }
      });
      btn.dataset.category = category;
      btn.dataset.key = key;
      
      // Drag & Drop event handlers
      btn.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', key);
        e.dataTransfer.effectAllowed = 'copy';
        state.draggedModule = key;
        btn.style.opacity = '0.5';
      });
      
      btn.addEventListener('dragend', () => {
        state.draggedModule = null;
        btn.style.opacity = '1';
      });
      
      palette.appendChild(btn);
    });
  });
  
  state.editorContainer.appendChild(palette);
  state.palette = palette;
}

// ============================================================================
// Filter Palette
// ============================================================================

function filterPalette(searchTerm) {
  const buttons = state.palette.querySelectorAll('button[data-key]');
  const lowerSearch = searchTerm.toLowerCase();
  
  buttons.forEach(btn => {
    const text = btn.textContent.toLowerCase();
    if (text.includes(lowerSearch)) {
      btn.style.display = 'flex';
    } else {
      btn.style.display = 'none';
    }
  });
}

// ============================================================================
// Create Properties Panel
// ============================================================================

function createPropertiesPanel() {
  const properties = createElement('div', {
    id: 'showkit-properties',
    style: {
      position: 'absolute',
      top: '48px',
      right: '16px',
      width: '280px',
      backgroundColor: getColors().properties,
      border: `1px solid ${getColors().border}`,
      borderRadius: '8px',
      padding: '12px',
      zIndex: '1000',
      maxHeight: 'calc(100vh - 60px)',
      overflowY: 'auto'
    }
  });
  
  // Title
  const title = createElement('div', {
    text: '⚙️ Properties',
    style: {
      fontWeight: 'bold',
      fontSize: '16px',
      color: getColors().text,
      marginBottom: '12px',
      paddingBottom: '8px',
      borderBottom: `1px solid ${getColors().border}`
    }
  });
  properties.appendChild(title);
  
  // Content area
  const content = createElement('div', {
    id: 'showkit-properties-content',
    style: {
      color: getColors().text,
      fontSize: '14px'
    }
  });
  content.textContent = 'Select a module to edit its properties';
  properties.appendChild(content);
  
  state.editorContainer.appendChild(properties);
  state.propertiesPanel = properties;
  state.propertiesContent = content;
}

// ============================================================================
// Create Status Bar
// ============================================================================

function createStatusBar() {
  const statusBar = createElement('div', {
    id: 'showkit-status-bar',
    style: {
      position: 'absolute',
      bottom: '16px',
      left: '16px',
      right: '16px',
      backgroundColor: getColors().toolbar,
      border: `1px solid ${getColors().border}`,
      borderRadius: '8px',
      padding: '8px 16px',
      zIndex: '1000',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: '12px',
      color: getColors().text
    }
  });
  
  // Left side
  const leftSide = createElement('div', {});
  leftSide.id = 'showkit-status-left';
  leftSide.textContent = 'Ready';
  statusBar.appendChild(leftSide);
  
  // Right side
  const rightSide = createElement('div', {});
  rightSide.id = 'showkit-status-right';
  rightSide.textContent = 'Zoom: 100% | Modules: 0';
  statusBar.appendChild(rightSide);
  
  state.editorContainer.appendChild(statusBar);
  state.statusBar = statusBar;
  state.statusLeft = leftSide;
  state.statusRight = rightSide;
}

// ============================================================================
// Create Canvas
// ============================================================================

function createCanvas() {
  const canvasContainer = createElement('div', {
    id: 'showkit-canvas-container',
    style: {
      position: 'absolute',
      top: '48px',
      left: '224px',  // palette width + margin
      right: '304px', // properties width + margin
      bottom: '60px', // status bar height + margin
      backgroundColor: getColors().canvas,
      border: `1px solid ${getColors().border}`,
      borderRadius: '8px',
      overflow: 'hidden'
    }
  });
  
  // Add drop zone for drag & drop
  canvasContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    canvasContainer.style.borderColor = '#4CAF50';
    canvasContainer.style.borderWidth = '2px';
  });
  
  canvasContainer.addEventListener('dragleave', () => {
    canvasContainer.style.borderColor = getColors().border;
    canvasContainer.style.borderWidth = '1px';
  });
  
  canvasContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    canvasContainer.style.borderColor = getColors().border;
    canvasContainer.style.borderWidth = '1px';
    
    const moduleKey = e.dataTransfer.getData('text/plain');
    if (moduleKey && MODULE_TYPES[moduleKey]) {
      // Get mouse position relative to canvas
      const rect = canvasContainer.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      // Convert to canvas coordinates
      const pointer = state.canvas.getPointer({ x, y });
      
      // Add module at drop position
      addModuleAtPosition(moduleKey, pointer.x, pointer.y);
    }
  });
  
  state.editorContainer.appendChild(canvasContainer);
  
  // Create Fabric.js canvas
  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  state.canvas = new fabric.Canvas('showkit-canvas', {
    container: canvasContainer,
    width: size.width,
    height: size.height,
    selection: true,
    preserveObjectStacking: true,
    backgroundColor: getColors().canvas
  });
  
  // Enable grid
  enableGrid();
  
  // Center canvas
  centerCanvas();
  
  // Setup canvas event listeners
  setupCanvasListeners();
  
  state.canvasContainer = canvasContainer;
}

// ============================================================================
// Enable Grid
// ============================================================================

function enableGrid() {
  if (!state.canvas || !state.gridEnabled) return;
  
  const gridSize = CONFIG.GRID_SIZE;
  const canvasWidth = state.canvas.width;
  const canvasHeight = state.canvas.height;
  
  // Create grid lines
  const grid = [];
  
  // Vertical lines
  for (let x = 0; x <= canvasWidth; x += gridSize) {
    grid.push(new fabric.Line([x, 0, x, canvasHeight], {
      stroke: '#cccccc',
      strokeWidth: 1,
      selectable: false,
      evented: false
    }));
  }
  
  // Horizontal lines
  for (let y = 0; y <= canvasHeight; y += gridSize) {
    grid.push(new fabric.Line([0, y, canvasWidth, y], {
      stroke: '#cccccc',
      strokeWidth: 1,
      selectable: false,
      evented: false
    }));
  }
  
  state.gridGroup = new fabric.Group(grid, {
    selectable: false,
    evented: false
  });
  
  state.canvas.add(state.gridGroup);
  state.canvas.sendToBack(state.gridGroup);
}

// ============================================================================
// Disable Grid
// ============================================================================

function disableGrid() {
  if (state.gridGroup) {
    state.canvas.remove(state.gridGroup);
    state.gridGroup = null;
  }
}

// ============================================================================
// Toggle Grid
// ============================================================================

function toggleGrid() {
  state.gridEnabled = !state.gridEnabled;
  if (state.gridEnabled) {
    enableGrid();
  } else {
    disableGrid();
  }
  state.canvas.renderAll();
}

// ============================================================================
// Toggle Snap
// ============================================================================

function toggleSnap() {
  state.snapEnabled = !state.snapEnabled;
  updateStatus();
}

// ============================================================================
// Center Canvas
// ============================================================================

function centerCanvas() {
  if (!state.canvas || !state.canvasContainer) return;
  
  const containerWidth = state.canvasContainer.clientWidth;
  const containerHeight = state.canvasContainer.clientHeight;
  const canvasWidth = state.canvas.width;
  const canvasHeight = state.canvas.height;
  
  const scaleX = containerWidth / canvasWidth;
  const scaleY = containerHeight / canvasHeight;
  const scale = Math.min(scaleX, scaleY) * 0.9;
  
  state.canvas.setZoom(scale);
  
  const offsetX = (containerWidth - canvasWidth * scale) / 2;
  const offsetY = (containerHeight - canvasHeight * scale) / 2;
  
  state.canvas.setViewportTransform([scale, 0, 0, scale, offsetX, offsetY]);
  state.canvas.renderAll();
}

// ============================================================================
// Set Canvas Size
// ============================================================================

function setCanvasSize(sizeKey) {
  state.canvasSize = sizeKey;
  const size = CONFIG.CANVAS_SIZES[sizeKey];
  
  if (state.canvas) {
    state.canvas.setWidth(size.width);
    state.canvas.setHeight(size.height);
    
    // Recreate grid
    if (state.gridEnabled) {
      disableGrid();
      enableGrid();
    }
    
    centerCanvas();
    updateStatus();
  }
}

// ============================================================================
// Toggle Theme
// ============================================================================

function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  
  // Update all UI elements
  const colors = getColors();
  
  // Update body background
  document.body.style.backgroundColor = colors.bg;
  
  // Update editor container
  if (state.editorContainer) {
    state.editorContainer.style.backgroundColor = colors.bg;
  }
  
  // Update toolbar
  if (state.toolbar) {
    state.toolbar.style.backgroundColor = colors.toolbar;
    state.toolbar.style.borderBottomColor = colors.border;
  }
  
  // Update palette
  if (state.palette) {
    state.palette.style.backgroundColor = colors.palette;
    state.palette.style.borderColor = colors.border;
  }
  
  // Update properties
  if (state.propertiesPanel) {
    state.propertiesPanel.style.backgroundColor = colors.properties;
    state.propertiesPanel.style.borderColor = colors.border;
  }
  
  // Update status bar
  if (state.statusBar) {
    state.statusBar.style.backgroundColor = colors.toolbar;
    state.statusBar.style.borderColor = colors.border;
    state.statusBar.style.color = colors.text;
  }
  
  // Update canvas
  if (state.canvas) {
    state.canvas.setBackgroundColor(colors.canvas, state.canvas.renderAll.bind(state.canvas));
  }
  
  // Update all buttons
  const buttons = document.querySelectorAll('button');
  buttons.forEach(btn => {
    btn.style.backgroundColor = colors.toolbar;
    btn.style.color = colors.text;
    btn.style.borderColor = colors.border;
  });
  
  // Update all inputs
  const inputs = document.querySelectorAll('input, select');
  inputs.forEach(input => {
    input.style.backgroundColor = colors.toolbar;
    input.style.color = colors.text;
    input.style.borderColor = colors.border;
  });
  
  // Update theme toggle button
  const themeToggle = document.querySelector('#showkit-toolbar button:last-child');
  if (themeToggle) {
    themeToggle.textContent = state.theme === 'light' ? '🌙 Dark' : '☀️ Light';
  }
  
  // Recreate palette (to update colors)
  if (state.palette) {
    const oldPalette = state.palette;
    const parent = oldPalette.parentNode;
    const index = Array.from(parent.children).indexOf(oldPalette);
    parent.removeChild(oldPalette);
    createPalette();
    parent.insertBefore(state.palette, parent.children[index]);
  }
  
  updateStatus();
}

// ============================================================================
// Setup Canvas Listeners
// ============================================================================

function setupCanvasListeners() {
  if (!state.canvas) return;
  
  // Selection events
  state.canvas.on('selection:created', onSelectionChanged);
  state.canvas.on('selection:updated', onSelectionChanged);
  state.canvas.on('selection:cleared', onSelectionCleared);
  
  // Object events
  state.canvas.on('object:added', onObjectAdded);
  state.canvas.on('object:removed', onObjectRemoved);
  state.canvas.on('object:moving', onObjectMoving);
  state.canvas.on('object:scaling', onObjectScaling);
  
  // Mouse events for drag & drop
  state.canvas.on('mouse:down', onMouseDown);
  state.canvas.on('mouse:move', onMouseMove);
  state.canvas.on('mouse:up', onMouseUp);
  
  // Keyboard events
  document.addEventListener('keydown', onKeyDown);
}

// ============================================================================
// Event Handlers
// ============================================================================

function onSelectionChanged(e) {
  state.selectedObjects = e.selected || [];
  updatePropertiesPanel();
  updateStatus();
}

function onSelectionCleared() {
  state.selectedObjects = [];
  updatePropertiesPanel();
  updateStatus();
}

function onObjectAdded(e) {
  const obj = e.target;
  if (obj.moduleData) {
    // Save to history
    saveToHistory();
  }
  updateStatus();
}

function onObjectRemoved(e) {
  saveToHistory();
  updateStatus();
}

function onObjectMoving(e) {
  const obj = e.target;
  if (state.snapEnabled) {
    snapToGrid(obj);
  }
}

function onObjectScaling(e) {
  const obj = e.target;
  if (state.snapEnabled) {
    snapToGrid(obj);
  }
}

function onMouseDown(e) {
  if (e.e.ctrlKey || e.e.metaKey) {
    // Start pan
    state.isPanning = true;
    state.panStart = { x: e.e.clientX, y: e.e.clientY };
    state.panOffsetStart = { ...state.panOffset };
  }
}

function onMouseMove(e) {
  if (state.isPanning) {
    const dx = e.e.clientX - state.panStart.x;
    const dy = e.e.clientY - state.panStart.y;
    state.panOffset.x = state.panOffsetStart.x + dx;
    state.panOffset.y = state.panOffsetStart.y + dy;
    applyPan();
  }
}

function onMouseUp() {
  state.isPanning = false;
}

function onKeyDown(e) {
  // Undo
  if (e.ctrlKey && e.key === 'z') {
    e.preventDefault();
    undo();
  }
  // Redo
  if (e.ctrlKey && e.key === 'y') {
    e.preventDefault();
    redo();
  }
  // Copy
  if (e.ctrlKey && e.key === 'c') {
    e.preventDefault();
    copySelected();
  }
  // Paste
  if (e.ctrlKey && e.key === 'v') {
    e.preventDefault();
    pasteModule();
  }
  // Delete
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelected();
  }
  // Zoom with +
  if (e.ctrlKey && (e.key === '+' || e.key === '=')) {
    e.preventDefault();
    zoomIn();
  }
  // Zoom with -
  if (e.ctrlKey && e.key === '-') {
    e.preventDefault();
    zoomOut();
  }
  // Reset zoom
  if (e.key === '0') {
    e.preventDefault();
    resetZoom();
  }
}

// ============================================================================
// Snap to Grid
// ============================================================================

function snapToGrid(obj) {
  if (!obj || !state.canvas) return;
  
  const gridSize = CONFIG.GRID_SIZE;
  const snapDistance = CONFIG.SNAP_DISTANCE;
  
  // Get object center
  const center = obj.getCenterPoint();
  
  // Snap to grid
  const snappedX = Math.round(center.x / gridSize) * gridSize;
  const snappedY = Math.round(center.y / gridSize) * gridSize;
  
  // Check if close enough to snap
  if (Math.abs(center.x - snappedX) <= snapDistance) {
    center.x = snappedX;
  }
  if (Math.abs(center.y - snappedY) <= snapDistance) {
    center.y = snappedY;
  }
  
  // Also snap to other objects
  state.canvas.getObjects().forEach(other => {
    if (other === obj || !other.moduleData) return;
    
    const otherCenter = other.getCenterPoint();
    const otherBounds = other.getBoundingRect();
    
    // Snap to edges
    const edges = [
      { x: otherBounds.left, y: center.y },  // left
      { x: otherBounds.right, y: center.y }, // right
      { x: center.x, y: otherBounds.top },   // top
      { x: center.x, y: otherBounds.bottom } // bottom
    ];
    
    edges.forEach(edge => {
      if (Math.abs(center.x - edge.x) <= snapDistance) {
        center.x = edge.x;
      }
      if (Math.abs(center.y - edge.y) <= snapDistance) {
        center.y = edge.y;
      }
    });
  });
  
  // Apply snapped position
  obj.setPositionByOrigin(center, 'center', 'center');
  obj.setCoords();
  state.canvas.renderAll();
}

// ============================================================================
// Apply Pan
// ============================================================================

function applyPan() {
  if (!state.canvas) return;
  
  const vpt = state.canvas.viewportTransform;
  vpt[4] = state.panOffset.x;
  vpt[5] = state.panOffset.y;
  state.canvas.setViewportTransform(vpt);
  state.canvas.renderAll();
}

// ============================================================================
// Zoom Functions
// ============================================================================

function zoomIn() {
  if (!state.canvas) return;
  const zoom = state.canvas.getZoom();
  const newZoom = Math.min(CONFIG.MAX_ZOOM, zoom + CONFIG.ZOOM_STEP);
  state.canvas.setZoom(newZoom);
  state.zoomLevel = newZoom;
  updateStatus();
}

function zoomOut() {
  if (!state.canvas) return;
  const zoom = state.canvas.getZoom();
  const newZoom = Math.max(CONFIG.MIN_ZOOM, zoom - CONFIG.ZOOM_STEP);
  state.canvas.setZoom(newZoom);
  state.zoomLevel = newZoom;
  updateStatus();
}

function resetZoom() {
  if (!state.canvas) return;
  state.canvas.setZoom(1);
  state.zoomLevel = 1;
  state.panOffset = { x: 0, y: 0 };
  centerCanvas();
  updateStatus();
}

// ============================================================================
// History Functions
// ============================================================================

function saveToHistory() {
  if (!state.canvas) return;
  
  // Remove redo history
  state.history = state.history.slice(0, state.historyIndex + 1);
  
  // Save current state
  const stateObj = {
    objects: state.canvas.getObjects().map(obj => obj.toJSON()),
    zoom: state.canvas.getZoom(),
    viewport: state.canvas.viewportTransform
  };
  
  state.history.push(stateObj);
  state.historyIndex = state.history.length - 1;
  
  // Limit history
  if (state.history.length > 100) {
    state.history.shift();
    state.historyIndex--;
  }
}

function undo() {
  if (state.historyIndex <= 0) return;
  
  state.historyIndex--;
  restoreFromHistory();
}

function redo() {
  if (state.historyIndex >= state.history.length - 1) return;
  
  state.historyIndex++;
  restoreFromHistory();
}

function restoreFromHistory() {
  if (state.historyIndex < 0 || state.historyIndex >= state.history.length) return;
  
  const historyState = state.history[state.historyIndex];
  
  state.canvas.clear();
  
  // Restore objects
  historyState.objects.forEach(objJson => {
    fabric.util.enlivenObjects([objJson], (objects) => {
      objects.forEach(obj => state.canvas.add(obj));
    });
  });
  
  // Restore zoom and viewport
  state.canvas.setZoom(historyState.zoom);
  state.canvas.setViewportTransform(historyState.viewport);
  
  state.canvas.renderAll();
  updateStatus();
}

// ============================================================================
// Module Functions
// ============================================================================

function addModule(kind, x, y) {
  if (!state.canvas) return;
  
  const moduleType = MODULE_TYPES[kind];
  if (!moduleType) return;
  
  // Use provided position or default
  const posX = x !== undefined ? x : 100;
  const posY = y !== undefined ? y : 100;
  
  // Create rectangle for module
  const rect = new fabric.Rect({
    left: posX,
    top: posY,
    width: CONFIG.DEFAULT_MODULE_WIDTH,
    height: CONFIG.DEFAULT_MODULE_HEIGHT,
    fill: moduleType.color,
    stroke: '#333',
    strokeWidth: 1,
    rx: 4,
    ry: 4,
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true
  });
  
  // Add text label
  const text = new fabric.Text(kind, {
    left: rect.left + 10,
    top: rect.top + 10,
    fill: '#fff',
    fontSize: 14,
    selectable: false,
    hasControls: false
  });
  
  // Group them
  const group = new fabric.Group([rect, text], {
    selectable: true,
    hasControls: true,
    lockRotation: true
  });
  
  // Store module data
  group.moduleData = {
    kind: kind,
    type: moduleType.category,
    ...moduleType.default
  };
  
  // Add to canvas
  state.canvas.add(group);
  state.canvas.setActiveObject(group);
  state.canvas.renderAll();
  
  // Save to history
  saveToHistory();
  
  updateStatus();
}

// Add module at specific position (for drag & drop)
function addModuleAtPosition(kind, x, y) {
  addModule(kind, x, y);
}

function deleteSelected() {
  if (!state.canvas) return;
  
  const active = state.canvas.getActiveObjects();
  if (active && active.length > 0) {
    saveToHistory();
    state.canvas.remove(...active);
    state.canvas.renderAll();
    updateStatus();
  }
}

function copySelected() {
  if (!state.canvas) return;
  
  const active = state.canvas.getActiveObject();
  if (active) {
    active.clone((cloned) => {
      state.clipboard = cloned;
      updateStatus();
    });
  }
}

function pasteModule() {
  if (!state.canvas || !state.clipboard) return;
  
  state.clipboard.clone((cloned) => {
    // Offset position
    cloned.left += 20;
    cloned.top += 20;
    
    state.canvas.add(cloned);
    state.canvas.setActiveObject(cloned);
    state.canvas.renderAll();
    
    saveToHistory();
    updateStatus();
  });
}

// ============================================================================
// Properties Panel
// ============================================================================

function updatePropertiesPanel() {
  if (!state.propertiesContent) return;
  
  const active = state.canvas.getActiveObject();
  
  if (!active || !active.moduleData) {
    state.propertiesContent.innerHTML = '<p>Select a module to edit its properties</p>';
    return;
  }
  
  const moduleData = active.moduleData;
  const moduleType = MODULE_TYPES[moduleData.kind];
  
  let html = `<h3 style="margin: 0 0 12px 0; color: ${getColors().text}">${moduleType.icon} ${moduleType.name}</h3>`;
  
  // Position
  const center = active.getCenterPoint();
  html += `<p style="margin: 4px 0; color: ${getColors().text}"><strong>Position:</strong> (${Math.round(center.x)}, ${Math.round(center.y)})</p>`;
  
  // Size
  const bounds = active.getBoundingRect();
  html += `<p style="margin: 4px 0; color: ${getColors().text}"><strong>Size:</strong> ${Math.round(bounds.width)} × ${Math.round(bounds.height)}</p>`;
  
  // Module-specific properties
  if (moduleData.text) {
    html += `<p style="margin: 4px 0; color: ${getColors().text}"><strong>Text:</strong> ${moduleData.text}</p>`;
  }
  
  if (moduleData.size) {
    html += `<p style="margin: 4px 0; color: ${getColors().text}"><strong>Size:</strong> ${moduleData.size}px</p>`;
  }
  
  state.propertiesContent.innerHTML = html;
}

// ============================================================================
// Status Bar
// ============================================================================

function updateStatus() {
  if (!state.statusLeft || !state.statusRight) return;
  
  const zoomPercent = Math.round(state.zoomLevel * 100);
  const objectCount = state.canvas ? state.canvas.getObjects().length - (state.gridGroup ? 1 : 0) : 0;
  const selectedCount = state.selectedObjects ? state.selectedObjects.length : 0;
  
  state.statusLeft.textContent = selectedCount > 0 
    ? `${selectedCount} module(s) selected` 
    : 'Ready';
  
  state.statusRight.textContent = `Zoom: ${zoomPercent}% | Modules: ${objectCount} | Grid: ${state.gridEnabled ? 'ON' : 'OFF'} | Snap: ${state.snapEnabled ? 'ON' : 'OFF'}`;
}

// ============================================================================
// Deck Functions
// ============================================================================

function newDeck() {
  if (confirm('Create new deck? All unsaved changes will be lost.')) {
    state.spec = { topics: [], brand: 'New Presentation' };
    state.canvas.clear();
    enableGrid();
    centerCanvas();
    updateStatus();
  }
}

function openDeck() {
  // For now, just reload
  if (state.spec) {
    loadSpec(state.spec);
  }
}

function saveDeck() {
  if (!state.canvas) return;
  
  // Convert canvas objects to SPEC
  const spec = convertCanvasToSpec();
  state.spec = spec;
  
  // In a real app, this would save to a file or server
  console.log('Deck saved:', spec);
  alert('Deck saved! (Check console for SPEC)');
}

function exportDeck() {
  if (!state.canvas) return;
  
  const spec = convertCanvasToSpec();
  const dataStr = JSON.stringify(spec, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = 'deck-export.json';
  link.click();
  
  URL.revokeObjectURL(url);
}

// ============================================================================
// Convert Canvas to SPEC
// ============================================================================

function convertCanvasToSpec() {
  const objects = state.canvas.getObjects().filter(obj => obj.moduleData);
  
  const modules = objects.map(obj => {
    const bounds = obj.getBoundingRect();
    return {
      kind: obj.moduleData.kind,
      x: Math.round(bounds.left),
      y: Math.round(bounds.top),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      ...obj.moduleData
    };
  });
  
  return {
    brand: state.spec.brand || 'ShowKit Presentation',
    menuTitle: state.spec.menuTitle || 'Inhaltsverzeichnis',
    topics: [
      {
        name: 'Slide 1',
        slides: [
          {
            title: 'Slide 1',
            modules: modules
          }
        ]
      }
    ]
  };
}

// ============================================================================
// Load SPEC
// ============================================================================

function loadSpec(spec) {
  if (!state.canvas) return;
  
  state.spec = spec;
  
  // Clear canvas
  state.canvas.clear();
  
  // Recreate grid
  if (state.gridEnabled) {
    enableGrid();
  }
  
  // Load all modules from all slides
  if (spec.topics) {
    spec.topics.forEach(topic => {
      if (topic.slides) {
        topic.slides.forEach(slide => {
          if (slide.modules) {
            slide.modules.forEach(module => {
              createModuleFromSpec(module);
            });
          }
        });
      }
    });
  }
  
  centerCanvas();
  updateStatus();
}

// ============================================================================
// Create Module from SPEC
// ============================================================================

function createModuleFromSpec(module) {
  if (!state.canvas) return;
  
  const moduleType = MODULE_TYPES[module.kind];
  if (!moduleType) return;
  
  // Create rectangle
  const rect = new fabric.Rect({
    left: module.x || 100,
    top: module.y || 100,
    width: module.width || CONFIG.DEFAULT_MODULE_WIDTH,
    height: module.height || CONFIG.DEFAULT_MODULE_HEIGHT,
    fill: moduleType.color,
    stroke: '#333',
    strokeWidth: 1,
    rx: 4,
    ry: 4,
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true
  });
  
  // Add text label
  const text = new fabric.Text(module.kind, {
    left: rect.left + 10,
    top: rect.top + 10,
    fill: '#fff',
    fontSize: 14,
    selectable: false,
    hasControls: false
  });
  
  // Group them
  const group = new fabric.Group([rect, text], {
    selectable: true,
    hasControls: true,
    lockRotation: true
  });
  
  // Store module data
  group.moduleData = {
    kind: module.kind,
    type: moduleType.category,
    ...moduleType.default,
    ...module
  };
  
  // Add to canvas
  state.canvas.add(group);
}

// ============================================================================
// Auto-initialize
// ============================================================================

// Check if we should initialize
const urlParams = new URLSearchParams(window.location.search);
const editMode = urlParams.get('edit');
const path = window.location.pathname;

// Initialize if /edit or ?edit=2
if (path.includes('/edit') || editMode === '2') {
  // Mark edit mode
  window.__SHOWKIT_EDIT = true;
  
  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEditor);
  } else {
    initEditor();
  }
}

// Also support ?edit=1 for DOM editor (fallback)
if (editMode === '1') {
  window.__SHOWKIT_EDIT = true;
  // For now, redirect to ?edit=2
  window.location.search = '?edit=2';
}

})();
