/**
 * Palette Component
 * Module palette for adding new modules to the canvas
 * 
 * @module editor/components/palette
 */

// ============================================================================
// Configuration
// ============================================================================

const PALETTE_CONFIG = {
  // Enable palette
  ENABLED: true,
  
  // Palette position
  POSITION: 'left',
  
  // Palette width
  WIDTH: 250,
  
  // Palette height
  HEIGHT: '100%',
  
  // Palette background color
  BACKGROUND_COLOR: '#f8f9fa',
  
  // Palette border color
  BORDER_COLOR: '#dee2e6',
  
  // Palette border width
  BORDER_WIDTH: 1,
  
  // Palette border radius
  BORDER_RADIUS: 8,
  
  // Palette padding
  PADDING: 12,
  
  // Palette margin
  MARGIN: 10,
  
  // Palette z-index
  Z_INDEX: 1000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200,
  
  // Module categories
  CATEGORIES: [
    {
      id: 'text',
      name: 'Text',
      icon: '📝',
      modules: [
        { id: 'heading', name: 'Heading', icon: '📌', description: 'Add a heading' },
        { id: 'paragraph', name: 'Paragraph', icon: '📄', description: 'Add a paragraph' },
        { id: 'list', name: 'List', icon: '📋', description: 'Add a list' },
        { id: 'foot', name: 'Footer', icon: '📑', description: 'Add a footer' }
      ]
    },
    {
      id: 'data',
      name: 'Data',
      icon: '📊',
      modules: [
        { id: 'kpiCards', name: 'KPI Cards', icon: '📈', description: 'Add KPI cards' },
        { id: 'chart', name: 'Chart', icon: '📉', description: 'Add a chart' },
        { id: 'table', name: 'Table', icon: '📊', description: 'Add a table' }
      ]
    },
    {
      id: 'layout',
      name: 'Layout',
      icon: '🏗️',
      modules: [
        { id: 'panel', name: 'Panel', icon: '🟦', description: 'Add a panel' },
        { id: 'grid2', name: 'Grid', icon: '🟨', description: 'Add a grid' }
      ]
    }
  ],
  
  // Module icons
  MODULE_ICONS: {
    heading: '📌',
    paragraph: '📄',
    list: '📋',
    foot: '📑',
    kpiCards: '📈',
    chart: '📉',
    table: '📊',
    panel: '🟦',
    grid2: '🟨'
  },
  
  // Module colors
  MODULE_COLORS: {
    heading: '#3498db',
    paragraph: '#2ecc71',
    list: '#e74c3c',
    foot: '#95a5a6',
    kpiCards: '#f39c12',
    chart: '#9b59b6',
    table: '#1abc9c',
    panel: '#34495e',
    grid2: '#e67e22'
  },
  
  // Enable search
  ENABLE_SEARCH: true,
  
  // Enable categories
  ENABLE_CATEGORIES: true,
  
  // Enable drag and drop
  ENABLE_DRAG_DROP: true,
  
  // Enable tooltips
  ENABLE_TOOLTIPS: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let paletteElement = null;
let isVisible = true;
let isInitialized = false;
let searchQuery = '';
let selectedCategory = null;
let dragStartHandler = null;
let dragEndHandler = null;

// Import modules at top level to avoid duplicate requires
const modules = require('../core/modules');

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize palette
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Palette is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create palette element
  createPaletteElement();
  
  // Set up event listeners
  setupEventListeners();
  
  // Set up drag and drop
  if (PALETTE_CONFIG.ENABLE_DRAG_DROP) {
    setupDragAndDrop();
  }
  
  isInitialized = true;
  console.log('Palette initialized');
}

/**
 * Create palette element
 */
function createPaletteElement() {
  if (typeof document === 'undefined') return;

  paletteElement = document.createElement('div');
  paletteElement.id = 'showkit-palette';
  paletteElement.className = 'showkit-palette';
  
  // Set styles
  updateStyles();
  
  // Create palette content
  createPaletteContent();
  
  // Add to document
  document.body.appendChild(paletteElement);
}

/**
 * Create palette content
 */
function createPaletteContent() {
  if (!paletteElement) return;

  // Clear existing content
  paletteElement.innerHTML = '';
  
  // Create header
  const header = createHeader();
  paletteElement.appendChild(header);
  
  // Create search
  if (PALETTE_CONFIG.ENABLE_SEARCH) {
    const search = createSearch();
    paletteElement.appendChild(search);
  }
  
  // Create categories
  if (PALETTE_CONFIG.ENABLE_CATEGORIES) {
    const categories = createCategories();
    paletteElement.appendChild(categories);
  } else {
    // Create modules list
    const modules = createModulesList();
    paletteElement.appendChild(modules);
  }
}

/**
 * Create header
 * @returns {HTMLElement} Header element
 */
function createHeader() {
  const header = document.createElement('div');
  header.className = 'showkit-palette-header';
  header.style.cssText = `
    padding: ${PALETTE_CONFIG.PADDING}px;
    border-bottom: 1px solid ${PALETTE_CONFIG.BORDER_COLOR};
    font-weight: bold;
    font-size: 16px;
    color: ${PALETTE_CONFIG.MODULE_COLORS.heading};
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;
  
  const title = document.createElement('span');
  title.textContent = 'Modules';
  header.appendChild(title);
  
  const toggle = document.createElement('button');
  toggle.className = 'showkit-palette-toggle';
  toggle.textContent = isVisible ? '◀' : '▶';
  toggle.style.cssText = `
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: ${PALETTE_CONFIG.MODULE_COLORS.heading};
    padding: 4px 8px;
  `;
  toggle.onclick = togglePalette;
  header.appendChild(toggle);
  
  return header;
}

/**
 * Create search
 * @returns {HTMLElement} Search element
 */
function createSearch() {
  const search = document.createElement('div');
  search.className = 'showkit-palette-search';
  search.style.cssText = `
    padding: ${PALETTE_CONFIG.PADDING}px;
    border-bottom: 1px solid ${PALETTE_CONFIG.BORDER_COLOR};
  `;
  
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Search modules...';
  input.value = searchQuery;
  input.style.cssText = `
    width: 100%;
    padding: 8px;
    border: 1px solid ${PALETTE_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 14px;
  `;
  input.oninput = (e) => {
    searchQuery = e.target.value.toLowerCase();
    createPaletteContent();
  };
  search.appendChild(input);
  
  return search;
}

/**
 * Create categories
 * @returns {HTMLElement} Categories element
 */
function createCategories() {
  const categories = document.createElement('div');
  categories.className = 'showkit-palette-categories';
  categories.style.cssText = `
    padding: ${PALETTE_CONFIG.PADDING}px;
  `;
  
  PALETTE_CONFIG.CATEGORIES.forEach(category => {
    const categoryElement = createCategory(category);
    categories.appendChild(categoryElement);
  });
  
  return categories;
}

/**
 * Create category
 * @param {Object} category - Category
 * @returns {HTMLElement} Category element
 */
function createCategory(category) {
  const categoryElement = document.createElement('div');
  categoryElement.className = 'showkit-palette-category';
  categoryElement.style.cssText = `
    margin-bottom: ${PALETTE_CONFIG.PADDING * 2}px;
  `;
  
  const header = document.createElement('div');
  header.className = 'showkit-palette-category-header';
  header.style.cssText = `
    display: flex;
    align-items: center;
    margin-bottom: ${PALETTE_CONFIG.PADDING}px;
    cursor: pointer;
    font-weight: bold;
    font-size: 14px;
    color: ${PALETTE_CONFIG.MODULE_COLORS.heading};
  `;
  header.onclick = () => {
    selectedCategory = selectedCategory === category.id ? null : category.id;
    createPaletteContent();
  };
  
  const icon = document.createElement('span');
  icon.textContent = category.icon;
  icon.style.marginRight = '8px';
  header.appendChild(icon);
  
  const name = document.createElement('span');
  name.textContent = category.name;
  header.appendChild(name);
  
  const toggle = document.createElement('span');
  toggle.textContent = selectedCategory === category.id ? '▼' : '▶';
  toggle.style.marginLeft = 'auto';
  header.appendChild(toggle);
  
  categoryElement.appendChild(header);
  
  // Add modules if category is selected or no category is selected
  if (selectedCategory === null || selectedCategory === category.id) {
    const modules = createModules(category.modules);
    categoryElement.appendChild(modules);
  }
  
  return categoryElement;
}

/**
 * Create modules list
 * @returns {HTMLElement} Modules list element
 */
function createModulesList() {
  const modules = document.createElement('div');
  modules.className = 'showkit-palette-modules';
  modules.style.cssText = `
    padding: ${PALETTE_CONFIG.PADDING}px;
  `;
  
  // Get all modules from all categories
  const allModules = PALETTE_CONFIG.CATEGORIES.flatMap(c => c.modules);
  const filteredModules = filterModules(allModules);
  
  filteredModules.forEach(module => {
    const moduleElement = createModule(module);
    modules.appendChild(moduleElement);
  });
  
  return modules;
}

/**
 * Create modules
 * @param {Array} modules - Modules
 * @returns {HTMLElement} Modules element
 */
function createModules(modules) {
  const modulesElement = document.createElement('div');
  modulesElement.className = 'showkit-palette-modules';
  modulesElement.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(60px, 1fr));
    gap: ${PALETTE_CONFIG.PADDING / 2}px;
  `;
  
  const filteredModules = filterModules(modules);
  
  filteredModules.forEach(module => {
    const moduleElement = createModule(module);
    modulesElement.appendChild(moduleElement);
  });
  
  return modulesElement;
}

/**
 * Filter modules based on search query
 * @param {Array} modules - Modules
 * @returns {Array} Filtered modules
 */
function filterModules(modules) {
  if (!searchQuery) return modules;
  
  return modules.filter(module => {
    const name = module.name.toLowerCase();
    const description = module.description ? module.description.toLowerCase() : '';
    return name.includes(searchQuery) || description.includes(searchQuery);
  });
}

/**
 * Create module
 * @param {Object} module - Module
 * @returns {HTMLElement} Module element
 */
function createModule(module) {
  const moduleElement = document.createElement('div');
  moduleElement.className = 'showkit-palette-module';
  moduleElement.dataset.moduleId = module.id;
  moduleElement.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: ${PALETTE_CONFIG.PADDING / 2}px;
    background-color: ${PALETTE_CONFIG.BACKGROUND_COLOR};
    border: 2px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    transition: all ${PALETTE_CONFIG.ANIMATION_DURATION}ms ease;
  `;
  
  // Add hover effect
  moduleElement.onmouseenter = () => {
    moduleElement.style.borderColor = PALETTE_CONFIG.MODULE_COLORS[module.id] || PALETTE_CONFIG.BORDER_COLOR;
    moduleElement.style.backgroundColor = '#ffffff';
  };
  
  moduleElement.onmouseleave = () => {
    moduleElement.style.borderColor = 'transparent';
    moduleElement.style.backgroundColor = PALETTE_CONFIG.BACKGROUND_COLOR;
  };
  
  // Add click handler
  moduleElement.onclick = () => {
    addModule(module.id);
  };
  
  // Add drag and drop
  if (PALETTE_CONFIG.ENABLE_DRAG_DROP) {
    moduleElement.draggable = true;
    moduleElement.on dragstart = handleDragStart;
    moduleElement.on dragend = handleDragEnd;
  }
  
  // Create icon
  const icon = document.createElement('div');
  icon.className = 'showkit-palette-module-icon';
  icon.textContent = module.icon || PALETTE_CONFIG.MODULE_ICONS[module.id] || '❓';
  icon.style.cssText = `
    font-size: 24px;
    margin-bottom: 4px;
    color: ${PALETTE_CONFIG.MODULE_COLORS[module.id] || PALETTE_CONFIG.MODULE_COLORS.heading};
  `;
  moduleElement.appendChild(icon);
  
  // Create name
  const name = document.createElement('div');
  name.className = 'showkit-palette-module-name';
  name.textContent = module.name;
  name.style.cssText = `
    font-size: 12px;
    text-align: center;
    color: ${PALETTE_CONFIG.TEXT_COLOR};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    width: 100%;
  `;
  moduleElement.appendChild(name);
  
  // Add tooltip
  if (PALETTE_CONFIG.ENABLE_TOOLTIPS && module.description) {
    moduleElement.title = module.description;
  }
  
  return moduleElement;
}

// ============================================================================
// Drag and Drop
// ============================================================================

/**
 * Set up drag and drop
 */
function setupDragAndDrop() {
  if (!canvas || typeof document === 'undefined') return;
  
  // Set up palette drop zone
  if (paletteElement) {
    paletteElement.addEventListener('dragover', handleDragOver);
  }
  
  // Set up canvas drop zone
  const canvasElement = canvas.getElement();
  if (canvasElement) {
    canvasElement.addEventListener('dragover', handleCanvasDragOver);
    canvasElement.addEventListener('dragenter', handleCanvasDragEnter);
    canvasElement.addEventListener('dragleave', handleCanvasDragLeave);
    canvasElement.addEventListener('drop', handleCanvasDrop);
  }
}

/**
 * Handle drag start
 * @param {Event} e - Event
 */
function handleDragStart(e) {
  const moduleId = e.target.dataset.moduleId;
  if (!moduleId) return;
  
  e.dataTransfer.setData('text/plain', moduleId);
  e.dataTransfer.effectAllowed = 'copy';
  
  // Add visual feedback
  e.target.style.opacity = '0.5';
  
  // Store drag start handler
  dragStartHandler = e.target;
}

/**
 * Handle drag end
 * @param {Event} e - Event
 */
function handleDragEnd(e) {
  if (dragStartHandler) {
    dragStartHandler.style.opacity = '1';
    dragStartHandler = null;
  }
}

/**
 * Handle drag over
 * @param {Event} e - Event
 */
function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'none';
}

/**
 * Handle canvas drag over
 * @param {Event} e - Event
 */
function handleCanvasDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
}

/**
 * Handle canvas drag enter
 * @param {Event} e - Event
 */
function handleCanvasDragEnter(e) {
  e.preventDefault();
  
  // Add visual feedback
  const canvasElement = canvas.getElement();
  if (canvasElement) {
    canvasElement.style.border = `2px dashed ${PALETTE_CONFIG.MODULE_COLORS.heading}`;
  }
}

/**
 * Handle canvas drag leave
 * @param {Event} e - Event
 */
function handleCanvasDragLeave(e) {
  e.preventDefault();
  
  // Remove visual feedback
  const canvasElement = canvas.getElement();
  if (canvasElement) {
    canvasElement.style.border = '';
  }
}

/**
 * Handle canvas drop
 * @param {Event} e - Event
 */
function handleCanvasDrop(e) {
  e.preventDefault();
  
  // Remove visual feedback
  const canvasElement = canvas.getElement();
  if (canvasElement) {
    canvasElement.style.border = '';
  }
  
  // Get module ID from data transfer
  const moduleId = e.dataTransfer.getData('text/plain');
  if (!moduleId) return;
  
  // Get pointer position
  const pointer = canvas.getPointer(e.e);
  
  // Add module at pointer position
  addModule(moduleId, pointer.x, pointer.y);
}

// ============================================================================
// Module Actions
// ============================================================================

/**
 * Add module to canvas
 * @param {string} moduleId - Module ID
 * @param {number} x - X position
 * @param {number} y - Y position
 */
function addModule(moduleId, x, y) {
  if (!canvas) return;
  
  // Create module
  const module = modules.createModule(moduleId, x, y);
  
  if (module) {
    // Add to canvas
    canvas.add(module);
    canvas.renderAll();
    
    // Select the new module
    canvas.setActiveObject(module);
    canvas.renderAll();
    
    // Notify
    console.log(`Added module: ${moduleId}`);
  }
}

// ============================================================================
// Palette Actions
// ============================================================================

/**
 * Show palette
 */
function show() {
  if (!paletteElement) return;
  
  paletteElement.style.display = 'block';
  isVisible = true;
  
  // Update toggle button
  const toggle = paletteElement.querySelector('.showkit-palette-toggle');
  if (toggle) {
    toggle.textContent = '◀';
  }
}

/**
 * Hide palette
 */
function hide() {
  if (!paletteElement) return;
  
  paletteElement.style.display = 'none';
  isVisible = false;
  
  // Update toggle button
  const toggle = paletteElement.querySelector('.showkit-palette-toggle');
  if (toggle) {
    toggle.textContent = '▶';
  }
}

/**
 * Toggle palette
 */
function toggle() {
  if (isVisible) {
    hide();
  } else {
    show();
  }
}

/**
 * Toggle palette
 */
function togglePalette() {
  toggle();
}

// ============================================================================
// Palette State
// ============================================================================

/**
 * Check if palette is visible
 * @returns {boolean} True if visible
 */
function isPaletteVisible() {
  return isVisible;
}

/**
 * Check if palette is initialized
 * @returns {boolean} True if initialized
 */
function isPaletteInitialized() {
  return isInitialized;
}

/**
 * Get palette configuration
 * @returns {Object} Palette configuration
 */
function getPaletteConfig() {
  return { ...PALETTE_CONFIG };
}

// ============================================================================
// Palette Layout
// ============================================================================

/**
 * Set palette position
 * @param {string} position - Position (left, right, top, bottom)
 */
function setPosition(position) {
  PALETTE_CONFIG.POSITION = position;
  updateStyles();
}

/**
 * Set palette width
 * @param {number} width - Width
 */
function setWidth(width) {
  PALETTE_CONFIG.WIDTH = width;
  updateStyles();
}

/**
 * Set palette height
 * @param {number} height - Height
 */
function setHeight(height) {
  PALETTE_CONFIG.HEIGHT = height;
  updateStyles();
}

/**
 * Update palette styles
 */
function updateStyles() {
  if (!paletteElement) return;
  
  const styles = {
    position: 'fixed',
    width: `${PALETTE_CONFIG.WIDTH}px`,
    height: PALETTE_CONFIG.HEIGHT,
    backgroundColor: PALETTE_CONFIG.BACKGROUND_COLOR,
    border: `${PALETTE_CONFIG.BORDER_WIDTH}px solid ${PALETTE_CONFIG.BORDER_COLOR}`,
    borderRadius: `${PALETTE_CONFIG.BORDER_RADIUS}px`,
    zIndex: PALETTE_CONFIG.Z_INDEX,
    overflow: 'auto'
  };
  
  // Set position-specific styles
  switch (PALETTE_CONFIG.POSITION) {
    case 'left':
      styles.left = `${PALETTE_CONFIG.MARGIN}px`;
      styles.top = `${PALETTE_CONFIG.MARGIN}px`;
      styles.bottom = `${PALETTE_CONFIG.MARGIN}px`;
      break;
    case 'right':
      styles.right = `${PALETTE_CONFIG.MARGIN}px`;
      styles.top = `${PALETTE_CONFIG.MARGIN}px`;
      styles.bottom = `${PALETTE_CONFIG.MARGIN}px`;
      break;
    case 'top':
      styles.left = `${PALETTE_CONFIG.MARGIN}px`;
      styles.right = `${PALETTE_CONFIG.MARGIN}px`;
      styles.top = `${PALETTE_CONFIG.MARGIN}px`;
      styles.height = 'auto';
      styles.maxHeight = '50%';
      break;
    case 'bottom':
      styles.left = `${PALETTE_CONFIG.MARGIN}px`;
      styles.right = `${PALETTE_CONFIG.MARGIN}px`;
      styles.bottom = `${PALETTE_CONFIG.MARGIN}px`;
      styles.height = 'auto';
      styles.maxHeight = '50%';
      break;
  }
  
  // Apply styles
  Object.assign(paletteElement.style, styles);
}

// ============================================================================
// Palette Update
// ============================================================================

/**
 * Update palette
 */
function update() {
  if (!isInitialized) return;
  
  createPaletteContent();
}

/**
 * Refresh palette
 */
function refresh() {
  if (!isInitialized) return;
  
  // Recreate palette element
  if (paletteElement) {
    paletteElement.remove();
    paletteElement = null;
  }
  
  createPaletteElement();
  setupEventListeners();
  
  if (PALETTE_CONFIG.ENABLE_DRAG_DROP) {
    setupDragAndDrop();
  }
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up palette
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Remove event listeners
  if (paletteElement) {
    paletteElement.removeEventListener('dragover', handleDragOver);
  }
  
  if (canvas) {
    const canvasElement = canvas.getElement();
    if (canvasElement) {
      canvasElement.removeEventListener('dragover', handleCanvasDragOver);
      canvasElement.removeEventListener('dragenter', handleCanvasDragEnter);
      canvasElement.removeEventListener('dragleave', handleCanvasDragLeave);
      canvasElement.removeEventListener('drop', handleCanvasDrop);
    }
  }
  
  // Remove palette element
  if (paletteElement) {
    paletteElement.remove();
    paletteElement = null;
  }
  
  canvas = null;
  isVisible = true;
  isInitialized = false;
  searchQuery = '';
  selectedCategory = null;
  dragStartHandler = null;
  
  console.log('Palette cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  PALETTE_CONFIG,
  
  // Initialization
  init,
  
  // Palette actions
  show,
  hide,
  toggle,
  togglePalette,
  
  // Palette state
  isPaletteVisible,
  isPaletteInitialized,
  getPaletteConfig,
  
  // Palette layout
  setPosition,
  setWidth,
  setHeight,
  updateStyles,
  
  // Palette update
  update,
  refresh,
  
  // Module actions
  addModule,
  
  // Cleanup
  cleanup
};
