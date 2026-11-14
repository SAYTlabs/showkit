/**
 * Module Manager
 * Handles creation, management, and rendering of editor modules
 * 
 * @module editor/core/modules
 */

const { generateId } = require('./spec');

// ============================================================================
// Configuration
// ============================================================================

const MODULE_CONFIG = {
  // Default module dimensions
  DEFAULT_DIMENSIONS: {
    heading: { width: 400, height: 50 },
    paragraph: { width: 400, height: 100 },
    list: { width: 400, height: 150 },
    foot: { width: 800, height: 30 },
    kpiCards: { width: 300, height: 200 },
    chart: { width: 400, height: 300 },
    table: { width: 500, height: 300 },
    panel: { width: 600, height: 400 },
    grid2: { width: 800, height: 400 }
  },
  
  // Default module positions
  DEFAULT_POSITIONS: {
    offsetX: 50,
    offsetY: 50
  },
  
  // Module colors
  COLORS: {
    text: '#000000',
    background: '#ffffff',
    border: '#cccccc',
    primary: '#4285f4',
    secondary: '#34a853',
    accent: '#ea4335'
  }
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let modules = new Map(); // Map of moduleId -> fabricObject
let moduleData = new Map(); // Map of moduleId -> moduleData
let nextPosition = { ...MODULE_CONFIG.DEFAULT_POSITIONS };

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize the module manager
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initModules(canvasInstance) {
  canvas = canvasInstance;
  modules.clear();
  moduleData.clear();
  nextPosition = { ...MODULE_CONFIG.DEFAULT_POSITIONS };
  
  // Set up canvas event listeners
  setupCanvasListeners();
}

/**
 * Set up canvas event listeners for modules
 */
function setupCanvasListeners() {
  if (!canvas) return;

  // Selection events
  canvas.on('selection:created', handleSelectionCreated);
  canvas.on('selection:updated', handleSelectionUpdated);
  canvas.on('selection:cleared', handleSelectionCleared);

  // Object events
  canvas.on('object:added', handleObjectAdded);
  canvas.on('object:removed', handleObjectRemoved);
  canvas.on('object:modified', handleObjectModified);
  canvas.on('object:moving', handleObjectMoving);
  canvas.on('object:scaling', handleObjectScaling);
  canvas.on('object:rotating', handleObjectRotating);
}

// ============================================================================
// Module Creation
// ============================================================================

/**
 * Create a fabric object for a module
 * @param {string} kind - Module kind
 * @param {Object} options - Module options
 * @returns {fabric.Object} Fabric object
 */
function createFabricModule(kind, options = {}) {
  if (!window.fabric) {
    throw new Error('Fabric.js is not loaded');
  }

  const normalizedKind = normalizeModuleKind(kind);
  const config = MODULE_TYPES[normalizedKind];
  
  if (!config) {
    console.warn(`Unknown module kind: ${kind}, using paragraph as fallback`);
    return createParagraphModule(options);
  }

  switch (normalizedKind) {
    case 'heading':
      return createHeadingModule(options);
    case 'paragraph':
      return createParagraphModule(options);
    case 'list':
      return createListModule(options);
    case 'foot':
      return createFootModule(options);
    case 'kpiCards':
      return createKpiCardsModule(options);
    case 'chart':
      return createChartModule(options);
    case 'table':
      return createTableModule(options);
    case 'panel':
      return createPanelModule(options);
    case 'grid2':
      return createGrid2Module(options);
    default:
      return createParagraphModule(options);
  }
}

/**
 * Normalize module kind (convert legacy types)
 * @param {string} kind - Module kind
 * @returns {string} Normalized kind
 */
function normalizeModuleKind(kind) {
  const map = {
    'title': 'heading',
    'text': 'paragraph',
    'kpi': 'kpiCards'
  };
  return map[kind] || kind;
}

/**
 * Create a heading module
 * @param {Object} options - Module options
 * @returns {fabric.Text} Fabric text object
 */
function createHeadingModule(options = {}) {
  const properties = {
    text: 'Heading',
    level: 1,
    color: '#000000',
    fontSize: 24,
    fontFamily: 'Arial',
    fontWeight: 'bold',
    ...options.properties
  };

  const level = properties.level || 1;
  const fontSize = getHeadingFontSize(level);

  const text = new fabric.Text(properties.text, {
    left: options.x || 0,
    top: options.y || 0,
    fill: properties.color,
    fontSize: fontSize,
    fontFamily: properties.fontFamily,
    fontWeight: properties.fontWeight,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  text.moduleKind = 'heading';
  text.moduleProperties = properties;

  return text;
}

/**
 * Get font size for heading level
 * @param {number} level - Heading level (1-6)
 * @returns {number} Font size
 */
function getHeadingFontSize(level) {
  const sizes = {
    1: 32,
    2: 28,
    3: 24,
    4: 20,
    5: 18,
    6: 16
  };
  return sizes[level] || 24;
}

/**
 * Create a paragraph module
 * @param {Object} options - Module options
 * @returns {fabric.Text} Fabric text object
 */
function createParagraphModule(options = {}) {
  const properties = {
    text: 'Paragraph text',
    color: '#000000',
    fontSize: 16,
    fontFamily: 'Arial',
    lineHeight: 1.5,
    ...options.properties
  };

  const text = new fabric.Text(properties.text, {
    left: options.x || 0,
    top: options.y || 0,
    fill: properties.color,
    fontSize: properties.fontSize,
    fontFamily: properties.fontFamily,
    lineHeight: properties.lineHeight,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  text.moduleKind = 'paragraph';
  text.moduleProperties = properties;

  return text;
}

/**
 * Create a list module
 * @param {Object} options - Module options
 * @returns {fabric.Group} Fabric group object
 */
function createListModule(options = {}) {
  const properties = {
    items: ['Item 1', 'Item 2', 'Item 3'],
    color: '#000000',
    fontSize: 16,
    fontFamily: 'Arial',
    ...options.properties
  };

  const items = properties.items || [];
  const textObjects = items.map((item, index) => {
    return new fabric.Text(`• ${item}`, {
      left: 0,
      top: index * (properties.fontSize * 1.5),
      fill: properties.color,
      fontSize: properties.fontSize,
      fontFamily: properties.fontFamily,
      originX: 'left',
      originY: 'top',
      selectable: false
    });
  });

  const group = new fabric.Group(textObjects, {
    left: options.x || 0,
    top: options.y || 0,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  group.moduleKind = 'list';
  group.moduleProperties = properties;

  return group;
}

/**
 * Create a footer module
 * @param {Object} options - Module options
 * @returns {fabric.Text} Fabric text object
 */
function createFootModule(options = {}) {
  const properties = {
    text: 'Footer text',
    color: '#666666',
    fontSize: 12,
    fontFamily: 'Arial',
    ...options.properties
  };

  const text = new fabric.Text(properties.text, {
    left: options.x || 0,
    top: options.y || 0,
    fill: properties.color,
    fontSize: properties.fontSize,
    fontFamily: properties.fontFamily,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  text.moduleKind = 'foot';
  text.moduleProperties = properties;

  return text;
}

/**
 * Create a KPI cards module
 * @param {Object} options - Module options
 * @returns {fabric.Group} Fabric group object
 */
function createKpiCardsModule(options = {}) {
  const properties = {
    cards: [],
    ...options.properties
  };

  const cards = properties.cards || [];
  
  // If no cards, create default ones
  if (cards.length === 0) {
    properties.cards = [
      { title: 'KPI 1', value: '100', color: '#4285f4', icon: '📊' },
      { title: 'KPI 2', value: '200', color: '#34a853', icon: '📈' },
      { title: 'KPI 3', value: '300', color: '#ea4335', icon: '💰' }
    ];
  }

  const cardWidth = 150;
  const cardHeight = 100;
  const gap = 10;

  const cardObjects = properties.cards.map((card, index) => {
    const cardGroup = new fabric.Group([
      // Card background
      new fabric.Rect({
        width: cardWidth,
        height: cardHeight,
        fill: card.color || '#4285f4',
        rx: 5,
        ry: 5,
        originX: 'left',
        originY: 'top'
      }),
      // Icon
      new fabric.Text(card.icon || '', {
        left: 10,
        top: 10,
        fill: '#ffffff',
        fontSize: 24,
        originX: 'left',
        originY: 'top'
      }),
      // Title
      new fabric.Text(card.title || 'KPI', {
        left: 10,
        top: 40,
        fill: '#ffffff',
        fontSize: 12,
        originX: 'left',
        originY: 'top'
      }),
      // Value
      new fabric.Text(card.value || '0', {
        left: 10,
        top: 60,
        fill: '#ffffff',
        fontSize: 18,
        fontWeight: 'bold',
        originX: 'left',
        originY: 'top'
      })
    ], {
      left: index * (cardWidth + gap),
      top: 0,
      originX: 'left',
      originY: 'top',
      selectable: false
    });

    return cardGroup;
  });

  const group = new fabric.Group(cardObjects, {
    left: options.x || 0,
    top: options.y || 0,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  group.moduleKind = 'kpiCards';
  group.moduleProperties = properties;

  return group;
}

/**
 * Create a chart module
 * @param {Object} options - Module options
 * @returns {fabric.Group} Fabric group object
 */
function createChartModule(options = {}) {
  const properties = {
    chartType: 'gauge',
    data: {},
    colors: [],
    options: {},
    ...options.properties
  };

  // Set default data based on chart type
  if (!properties.data || Object.keys(properties.data).length === 0) {
    properties.data = getDefaultChartData(properties.chartType || 'gauge');
  }

  const chart = createChartVisual(properties);

  const group = new fabric.Group([chart], {
    left: options.x || 0,
    top: options.y || 0,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  group.moduleKind = 'chart';
  group.moduleProperties = properties;

  return group;
}

/**
 * Get default chart data based on type
 * @param {string} chartType - Chart type
 * @returns {Object} Default data
 */
function getDefaultChartData(chartType) {
  switch (chartType) {
    case 'gauge':
      return { value: 75, min: 0, max: 100, label: 'Performance' };
    case 'serie':
      return { 
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
        values: [10, 20, 30, 40, 50]
      };
    case 'pie':
      return {
        labels: ['A', 'B', 'C', 'D'],
        values: [25, 25, 25, 25]
      };
    default:
      return { value: 50, min: 0, max: 100 };
  }
}

/**
 * Create visual representation of chart
 * @param {Object} properties - Chart properties
 * @returns {fabric.Object} Chart visual
 */
function createChartVisual(properties) {
  const chartType = properties.chartType || 'gauge';
  const data = properties.data || {};
  const colors = properties.colors || ['#4285f4', '#34a853', '#ea4335', '#fbbc05'];

  switch (chartType) {
    case 'gauge':
      return createGaugeChart(data, colors[0]);
    case 'serie':
      return createSerieChart(data, colors);
    case 'pie':
      return createPieChart(data, colors);
    default:
      return createGaugeChart(data, colors[0]);
  }
}

/**
 * Create a gauge chart
 * @param {Object} data - Gauge data
 * @param {string} color - Gauge color
 * @returns {fabric.Group} Gauge chart
 */
function createGaugeChart(data, color) {
  const width = 200;
  const height = 100;
  const value = data.value || 50;
  const min = data.min || 0;
  const max = data.max || 100;
  const label = data.label || 'Value';

  const percentage = (value - min) / (max - min);

  // Background
  const bg = new fabric.Rect({
    width: width,
    height: height,
    fill: '#f0f0f0',
    rx: 5,
    ry: 5,
    originX: 'left',
    originY: 'top'
  });

  // Gauge bar
  const barWidth = width * percentage;
  const bar = new fabric.Rect({
    width: barWidth,
    height: height * 0.6,
    fill: color,
    rx: 5,
    ry: 5,
    originX: 'left',
    originY: 'top',
    top: height * 0.2
  });

  // Label
  const labelText = new fabric.Text(label, {
    left: width * 0.5,
    top: height * 0.7,
    fill: '#333333',
    fontSize: 12,
    originX: 'center',
    originY: 'top'
  });

  // Value
  const valueText = new fabric.Text(`${Math.round(value)}%`, {
    left: width * 0.5,
    top: height * 0.85,
    fill: '#333333',
    fontSize: 14,
    fontWeight: 'bold',
    originX: 'center',
    originY: 'top'
  });

  return new fabric.Group([bg, bar, labelText, valueText], {
    originX: 'left',
    originY: 'top'
  });
}

/**
 * Create a serie chart (bar chart)
 * @param {Object} data - Serie data
 * @param {Array} colors - Colors for bars
 * @returns {fabric.Group} Serie chart
 */
function createSerieChart(data, colors) {
  const width = 300;
  const height = 200;
  const labels = data.labels || [];
  const values = data.values || [];

  const barWidth = width / labels.length / 1.5;
  const maxValue = Math.max(...values, 1);

  const chartObjects = [];

  // Bars
  values.forEach((value, index) => {
    const barHeight = (value / maxValue) * height * 0.8;
    const color = colors[index % colors.length];
    
    const bar = new fabric.Rect({
      width: barWidth,
      height: barHeight,
      fill: color,
      originX: 'left',
      originY: 'bottom',
      left: (width / labels.length) * (index + 0.5) - barWidth / 2,
      top: height - barHeight
    });

    chartObjects.push(bar);
  });

  return new fabric.Group(chartObjects, {
    originX: 'left',
    originY: 'top'
  });
}

/**
 * Create a pie chart
 * @param {Object} data - Pie data
 * @param {Array} colors - Colors for slices
 * @returns {fabric.Group} Pie chart
 */
function createPieChart(data, colors) {
  const width = 200;
  const height = 200;
  const labels = data.labels || [];
  const values = data.values || [];

  const total = values.reduce((sum, value) => sum + value, 0);
  let startAngle = -90; // Start at top

  const chartObjects = [];

  values.forEach((value, index) => {
    const percentage = value / total;
    const angle = percentage * 360;
    const color = colors[index % colors.length];

    const slice = new fabric.Wedge({
      left: width / 2,
      top: height / 2,
      radius: Math.min(width, height) / 2 - 10,
      startAngle: startAngle,
      endAngle: startAngle + angle,
      fill: color,
      originX: 'center',
      originY: 'center'
    });

    chartObjects.push(slice);
    startAngle += angle;
  });

  return new fabric.Group(chartObjects, {
    originX: 'left',
    originY: 'top'
  });
}

/**
 * Create a table module
 * @param {Object} options - Module options
 * @returns {fabric.Group} Fabric group object
 */
function createTableModule(options = {}) {
  const properties = {
    columns: [],
    rows: [],
    header: true,
    cellPadding: 5,
    cellColor: '#ffffff',
    ...options.properties
  };

  // If no columns or rows, create defaults
  if (properties.columns.length === 0) {
    properties.columns = ['Column 1', 'Column 2', 'Column 3'];
  }
  if (properties.rows.length === 0) {
    properties.rows = [
      ['Row 1, Col 1', 'Row 1, Col 2', 'Row 1, Col 3'],
      ['Row 2, Col 1', 'Row 2, Col 2', 'Row 2, Col 3'],
      ['Row 3, Col 1', 'Row 3, Col 2', 'Row 3, Col 3']
    ];
  }

  const cellWidth = 100;
  const cellHeight = 30;

  const tableObjects = [];

  // Create cells
  for (let rowIndex = 0; rowIndex < properties.rows.length; rowIndex++) {
    for (let colIndex = 0; colIndex < properties.columns.length; colIndex++) {
      const cellValue = properties.rows[rowIndex][colIndex] || '';
      const isHeader = properties.header && rowIndex === 0;
      
      const cell = new fabric.Rect({
        width: cellWidth,
        height: cellHeight,
        fill: isHeader ? '#4285f4' : properties.cellColor,
        stroke: '#cccccc',
        strokeWidth: 1,
        originX: 'left',
        originY: 'top',
        left: colIndex * cellWidth,
        top: rowIndex * cellHeight
      });

      const text = new fabric.Text(cellValue, {
        left: colIndex * cellWidth + properties.cellPadding,
        top: rowIndex * cellHeight + properties.cellPadding,
        fill: isHeader ? '#ffffff' : '#000000',
        fontSize: 12,
        originX: 'left',
        originY: 'top'
      });

      tableObjects.push(cell, text);
    }
  }

  const group = new fabric.Group(tableObjects, {
    left: options.x || 0,
    top: options.y || 0,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  group.moduleKind = 'table';
  group.moduleProperties = properties;

  return group;
}

/**
 * Create a panel module
 * @param {Object} options - Module options
 * @returns {fabric.Rect} Fabric rect object
 */
function createPanelModule(options = {}) {
  const properties = {
    backgroundColor: '#ffffff',
    borderColor: '#cccccc',
    borderWidth: 1,
    padding: 10,
    ...options.properties
  };

  const dimensions = MODULE_CONFIG.DEFAULT_DIMENSIONS.panel;

  const rect = new fabric.Rect({
    width: dimensions.width,
    height: dimensions.height,
    fill: properties.backgroundColor,
    stroke: properties.borderColor,
    strokeWidth: properties.borderWidth,
    rx: 5,
    ry: 5,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: properties.padding
  });

  // Set custom properties
  rect.moduleKind = 'panel';
  rect.moduleProperties = properties;

  return rect;
}

/**
 * Create a 2-column grid module
 * @param {Object} options - Module options
 * @returns {fabric.Group} Fabric group object
 */
function createGrid2Module(options = {}) {
  const properties = {
    gap: 10,
    columnWidths: ['50%', '50%'],
    backgroundColor: 'transparent',
    ...options.properties
  };

  const dimensions = MODULE_CONFIG.DEFAULT_DIMENSIONS.grid2;
  const width = dimensions.width;
  const height = dimensions.height;

  // Calculate column widths
  const col1Width = parsePercentage(properties.columnWidths[0], width);
  const col2Width = width - col1Width - properties.gap;

  // Create columns
  const col1 = new fabric.Rect({
    width: col1Width,
    height: height,
    fill: properties.backgroundColor,
    stroke: '#cccccc',
    strokeWidth: 1,
    originX: 'left',
    originY: 'top'
  });

  const col2 = new fabric.Rect({
    width: col2Width,
    height: height,
    fill: properties.backgroundColor,
    stroke: '#cccccc',
    strokeWidth: 1,
    originX: 'left',
    originY: 'top',
    left: col1Width + properties.gap
  });

  const group = new fabric.Group([col1, col2], {
    left: options.x || 0,
    top: options.y || 0,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    padding: 5
  });

  // Set custom properties
  group.moduleKind = 'grid2';
  group.moduleProperties = properties;

  return group;
}

/**
 * Parse percentage string to number
 * @param {string|number} value - Percentage or number
 * @param {number} total - Total value
 * @returns {number} Parsed value
 */
function parsePercentage(value, total) {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && value.endsWith('%')) {
    const percent = parseFloat(value) / 100;
    return total * percent;
  }
  return total / 2;
}

// ============================================================================
// Module Management
// ============================================================================

/**
 * Add a module to the canvas
 * @param {string} kind - Module kind
 * @param {number} x - X position
 * @param {number} y - Y position
 * @param {Object} options - Additional options
 * @returns {Object} Module data
 */
function addModule(kind, x, y, options = {}) {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  // Use next position if x and y are not provided
  if (x === undefined || y === undefined) {
    x = nextPosition.offsetX;
    y = nextPosition.offsetY;
    
    // Update next position
    const dimensions = MODULE_CONFIG.DEFAULT_DIMENSIONS[kind] || 
                       MODULE_CONFIG.DEFAULT_DIMENSIONS.paragraph;
    nextPosition.offsetX += dimensions.width + 20;
    
    // Wrap to next line if needed
    if (nextPosition.offsetX > canvas.getWidth() - 200) {
      nextPosition.offsetX = 50;
      nextPosition.offsetY += dimensions.height + 20;
    }
  }

  // Create fabric object
  const fabricObj = createFabricModule(kind, {
    x,
    y,
    properties: options.properties
  });

  // Generate module ID
  const moduleId = options.id || generateId();

  // Store module data
  const moduleDataItem = {
    id: moduleId,
    kind: normalizeModuleKind(kind),
    x,
    y,
    width: fabricObj.width || 100,
    height: fabricObj.height || 50,
    properties: fabricObj.moduleProperties || {}
  };

  // Set module ID on fabric object
  fabricObj.id = moduleId;

  // Add to canvas
  canvas.add(fabricObj);

  // Store references
  modules.set(moduleId, fabricObj);
  moduleData.set(moduleId, moduleDataItem);

  // Select the new module
  canvas.setActiveObject(fabricObj);
  canvas.renderAll();

  return { ...moduleDataItem };
}

/**
 * Remove a module from the canvas
 * @param {string} moduleId - Module ID
 * @returns {Object|null} Removed module data or null
 */
function removeModule(moduleId) {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  const fabricObj = modules.get(moduleId);
  
  if (!fabricObj) {
    return null;
  }

  // Remove from canvas
  canvas.remove(fabricObj);

  // Remove from maps
  modules.delete(moduleId);
  const moduleDataItem = moduleData.get(moduleId);
  moduleData.delete(moduleId);

  canvas.renderAll();

  return moduleDataItem ? { ...moduleDataItem } : null;
}

/**
 * Remove selected modules
 * @returns {Array} Array of removed module data
 */
function removeSelectedModules() {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  const activeObjects = canvas.getActiveObjects();
  const removed = [];

  activeObjects.forEach(obj => {
    if (obj.id) {
      const result = removeModule(obj.id);
      if (result) {
        removed.push(result);
      }
    }
  });

  return removed;
}

/**
 * Update a module's properties
 * @param {string} moduleId - Module ID
 * @param {Object} updates - Properties to update
 * @returns {Object|null} Updated module data or null
 */
function updateModule(moduleId, updates) {
  const fabricObj = modules.get(moduleId);
  const data = moduleData.get(moduleId);

  if (!fabricObj || !data) {
    return null;
  }

  // Update fabric object based on kind
  const kind = data.kind;
  const properties = { ...data.properties, ...updates };

  switch (kind) {
    case 'heading':
      updateHeadingModule(fabricObj, properties);
      break;
    case 'paragraph':
      updateParagraphModule(fabricObj, properties);
      break;
    case 'list':
      updateListModule(fabricObj, properties);
      break;
    case 'foot':
      updateFootModule(fabricObj, properties);
      break;
    case 'kpiCards':
      updateKpiCardsModule(fabricObj, properties);
      break;
    case 'chart':
      updateChartModule(fabricObj, properties);
      break;
    case 'table':
      updateTableModule(fabricObj, properties);
      break;
    case 'panel':
      updatePanelModule(fabricObj, properties);
      break;
    case 'grid2':
      updateGrid2Module(fabricObj, properties);
      break;
  }

  // Update data
  data.properties = properties;
  fabricObj.moduleProperties = properties;

  canvas.renderAll();

  return { ...data };
}

/**
 * Update heading module
 * @param {fabric.Text} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateHeadingModule(fabricObj, properties) {
  fabricObj.set({
    text: properties.text || fabricObj.text,
    fill: properties.color || fabricObj.fill,
    fontSize: getHeadingFontSize(properties.level || 1),
    fontFamily: properties.fontFamily || fabricObj.fontFamily,
    fontWeight: properties.fontWeight || fabricObj.fontWeight
  });
}

/**
 * Update paragraph module
 * @param {fabric.Text} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateParagraphModule(fabricObj, properties) {
  fabricObj.set({
    text: properties.text || fabricObj.text,
    fill: properties.color || fabricObj.fill,
    fontSize: properties.fontSize || fabricObj.fontSize,
    fontFamily: properties.fontFamily || fabricObj.fontFamily,
    lineHeight: properties.lineHeight || fabricObj.lineHeight
  });
}

/**
 * Update list module
 * @param {fabric.Group} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateListModule(fabricObj, properties) {
  // Recreate the list with new properties
  const newList = createListModule({
    x: fabricObj.left,
    y: fabricObj.top,
    properties
  });

  // Replace on canvas
  const index = canvas.getObjects().indexOf(fabricObj);
  if (index !== -1) {
    canvas.insertAt(newList, index);
    canvas.remove(fabricObj);
  }

  // Update references
  newList.id = fabricObj.id;
  modules.set(fabricObj.id, newList);
}

/**
 * Update foot module
 * @param {fabric.Text} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateFootModule(fabricObj, properties) {
  fabricObj.set({
    text: properties.text || fabricObj.text,
    fill: properties.color || fabricObj.fill,
    fontSize: properties.fontSize || fabricObj.fontSize,
    fontFamily: properties.fontFamily || fabricObj.fontFamily
  });
}

/**
 * Update KPI cards module
 * @param {fabric.Group} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateKpiCardsModule(fabricObj, properties) {
  // Recreate the KPI cards with new properties
  const newKpiCards = createKpiCardsModule({
    x: fabricObj.left,
    y: fabricObj.top,
    properties
  });

  // Replace on canvas
  const index = canvas.getObjects().indexOf(fabricObj);
  if (index !== -1) {
    canvas.insertAt(newKpiCards, index);
    canvas.remove(fabricObj);
  }

  // Update references
  newKpiCards.id = fabricObj.id;
  modules.set(fabricObj.id, newKpiCards);
}

/**
 * Update chart module
 * @param {fabric.Group} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateChartModule(fabricObj, properties) {
  // Recreate the chart with new properties
  const newChart = createChartModule({
    x: fabricObj.left,
    y: fabricObj.top,
    properties
  });

  // Replace on canvas
  const index = canvas.getObjects().indexOf(fabricObj);
  if (index !== -1) {
    canvas.insertAt(newChart, index);
    canvas.remove(fabricObj);
  }

  // Update references
  newChart.id = fabricObj.id;
  modules.set(fabricObj.id, newChart);
}

/**
 * Update table module
 * @param {fabric.Group} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateTableModule(fabricObj, properties) {
  // Recreate the table with new properties
  const newTable = createTableModule({
    x: fabricObj.left,
    y: fabricObj.top,
    properties
  });

  // Replace on canvas
  const index = canvas.getObjects().indexOf(fabricObj);
  if (index !== -1) {
    canvas.insertAt(newTable, index);
    canvas.remove(fabricObj);
  }

  // Update references
  newTable.id = fabricObj.id;
  modules.set(fabricObj.id, newTable);
}

/**
 * Update panel module
 * @param {fabric.Rect} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updatePanelModule(fabricObj, properties) {
  fabricObj.set({
    fill: properties.backgroundColor || fabricObj.fill,
    stroke: properties.borderColor || fabricObj.stroke,
    strokeWidth: properties.borderWidth || fabricObj.strokeWidth
  });
}

/**
 * Update grid2 module
 * @param {fabric.Group} fabricObj - Fabric object
 * @param {Object} properties - New properties
 */
function updateGrid2Module(fabricObj, properties) {
  // Recreate the grid with new properties
  const newGrid = createGrid2Module({
    x: fabricObj.left,
    y: fabricObj.top,
    properties
  });

  // Replace on canvas
  const index = canvas.getObjects().indexOf(fabricObj);
  if (index !== -1) {
    canvas.insertAt(newGrid, index);
    canvas.remove(fabricObj);
  }

  // Update references
  newGrid.id = fabricObj.id;
  modules.set(fabricObj.id, newGrid);
}

// ============================================================================
// Module Selection
// ============================================================================

/**
 * Select a module
 * @param {string} moduleId - Module ID
 */
function selectModule(moduleId) {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  const fabricObj = modules.get(moduleId);
  
  if (fabricObj) {
    canvas.setActiveObject(fabricObj);
    canvas.renderAll();
  }
}

/**
 * Select multiple modules
 * @param {Array} moduleIds - Array of module IDs
 */
function selectModules(moduleIds) {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  const objects = moduleIds
    .map(id => modules.get(id))
    .filter(obj => obj !== undefined);

  if (objects.length > 0) {
    const activeSelection = new fabric.ActiveSelection(objects, {
      canvas: canvas
    });
    canvas.setActiveObject(activeSelection);
    canvas.renderAll();
  }
}

/**
 * Get selected modules
 * @returns {Array} Array of selected module data
 */
function getSelectedModules() {
  if (!canvas) {
    return [];
  }

  const activeObjects = canvas.getActiveObjects();
  
  return activeObjects
    .map(obj => obj.id)
    .filter(id => id !== undefined)
    .map(id => moduleData.get(id))
    .filter(data => data !== undefined)
    .map(data => ({ ...data }));
}

/**
 * Get all modules
 * @returns {Array} Array of all module data
 */
function getAllModules() {
  return Array.from(moduleData.values()).map(data => ({ ...data }));
}

/**
 * Get module by ID
 * @param {string} moduleId - Module ID
 * @returns {Object|null} Module data or null
 */
function getModule(moduleId) {
  const data = moduleData.get(moduleId);
  return data ? { ...data } : null;
}

/**
 * Clear selection
 */
function clearSelection() {
  if (!canvas) {
    throw new Error('Canvas not initialized');
  }

  canvas.discardActiveObject();
  canvas.renderAll();
}

// ============================================================================
// Module Positioning
// ============================================================================

/**
 * Move a module to a new position
 * @param {string} moduleId - Module ID
 * @param {number} x - New X position
 * @param {number} y - New Y position
 */
function moveModule(moduleId, x, y) {
  const fabricObj = modules.get(moduleId);
  const data = moduleData.get(moduleId);

  if (!fabricObj || !data) {
    return;
  }

  fabricObj.set({
    left: x,
    top: y
  });

  data.x = x;
  data.y = y;

  canvas.renderAll();
}

/**
 * Resize a module
 * @param {string} moduleId - Module ID
 * @param {number} width - New width
 * @param {number} height - New height
 */
function resizeModule(moduleId, width, height) {
  const fabricObj = modules.get(moduleId);
  const data = moduleData.get(moduleId);

  if (!fabricObj || !data) {
    return;
  }

  // For groups, we need to scale the entire group
  if (fabricObj.type === 'group') {
    const scaleX = width / fabricObj.width;
    const scaleY = height / fabricObj.height;
    fabricObj.scaleToWidth(width);
    fabricObj.scaleToHeight(height);
  } else {
    fabricObj.set({
      width: width,
      height: height
    });
  }

  data.width = width;
  data.height = height;

  canvas.renderAll();
}

/**
 * Bring module to front
 * @param {string} moduleId - Module ID
 */
function bringToFront(moduleId) {
  const fabricObj = modules.get(moduleId);

  if (fabricObj) {
    fabricObj.bringToFront();
    canvas.renderAll();
  }
}

/**
 * Send module to back
 * @param {string} moduleId - Module ID
 */
function sendToBack(moduleId) {
  const fabricObj = modules.get(moduleId);

  if (fabricObj) {
    fabricObj.sendToBack();
    canvas.renderAll();
  }
}

/**
 * Bring module forward
 * @param {string} moduleId - Module ID
 */
function bringForward(moduleId) {
  const fabricObj = modules.get(moduleId);

  if (fabricObj) {
    fabricObj.bringForward();
    canvas.renderAll();
  }
}

/**
 * Send module backward
 * @param {string} moduleId - Module ID
 */
function sendBackward(moduleId) {
  const fabricObj = modules.get(moduleId);

  if (fabricObj) {
    fabricObj.sendBackwards();
    canvas.renderAll();
  }
}

// ============================================================================
// Copy/Paste/Duplicate
// ============================================================================

let clipboard = null;

/**
 * Copy selected modules to clipboard
 */
function copySelected() {
  const selected = getSelectedModules();
  
  if (selected.length === 0) {
    return;
  }

  clipboard = selected.map(module => ({ ...module }));
}

/**
 * Cut selected modules to clipboard
 */
function cutSelected() {
  const selected = getSelectedModules();
  
  if (selected.length === 0) {
    return;
  }

  clipboard = selected.map(module => ({ ...module }));
  
  // Remove selected modules
  selected.forEach(module => {
    removeModule(module.id);
  });
}

/**
 * Paste modules from clipboard
 * @param {number} x - X position for paste
 * @param {number} y - Y position for paste
 * @returns {Array} Array of pasted module data
 */
function pasteModules(x, y) {
  if (!clipboard || clipboard.length === 0) {
    return [];
  }

  const pasted = [];
  const offsetX = x !== undefined ? x : 20;
  const offsetY = y !== undefined ? y : 20;

  clipboard.forEach((module, index) => {
    const newModule = addModule(module.kind, 
      module.x + offsetX + (index * 20), 
      module.y + offsetY + (index * 20),
      {
        id: generateId(),
        properties: { ...module.properties }
      }
    );
    pasted.push(newModule);
  });

  return pasted;
}

/**
 * Duplicate selected modules
 * @returns {Array} Array of duplicated module data
 */
function duplicateSelected() {
  const selected = getSelectedModules();
  
  if (selected.length === 0) {
    return [];
  }

  const duplicated = [];

  selected.forEach((module, index) => {
    const newModule = addModule(module.kind,
      module.x + 20 + (index * 20),
      module.y + 20 + (index * 20),
      {
        id: generateId(),
        properties: { ...module.properties }
      }
    );
    duplicated.push(newModule);
  });

  return duplicated;
}

/**
 * Clear clipboard
 */
function clearClipboard() {
  clipboard = null;
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle selection created
 * @param {Event} e - Event
 */
function handleSelectionCreated(e) {
  const activeObjects = e.selected || [];
  const selectedIds = activeObjects
    .map(obj => obj.id)
    .filter(id => id !== undefined);

  if (window.editorEvents) {
    window.editorEvents.emit('modules:selected', { ids: selectedIds });
  }
}

/**
 * Handle selection updated
 * @param {Event} e - Event
 */
function handleSelectionUpdated(e) {
  const activeObjects = e.selected || [];
  const selectedIds = activeObjects
    .map(obj => obj.id)
    .filter(id => id !== undefined);

  if (window.editorEvents) {
    window.editorEvents.emit('modules:selected', { ids: selectedIds });
  }
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  if (window.editorEvents) {
    window.editorEvents.emit('modules:selected', { ids: [] });
  }
}

/**
 * Handle object added
 * @param {Event} e - Event
 */
function handleObjectAdded(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    if (window.editorEvents) {
      window.editorEvents.emit('module:added', { id: obj.id });
    }
  }
}

/**
 * Handle object removed
 * @param {Event} e - Event
 */
function handleObjectRemoved(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    modules.delete(obj.id);
    moduleData.delete(obj.id);
    
    if (window.editorEvents) {
      window.editorEvents.emit('module:removed', { id: obj.id });
    }
  }
}

/**
 * Handle object modified
 * @param {Event} e - Event
 */
function handleObjectModified(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    const data = moduleData.get(obj.id);
    
    if (data) {
      data.x = obj.left;
      data.y = obj.top;
      data.width = obj.width;
      data.height = obj.height;
      
      if (window.editorEvents) {
        window.editorEvents.emit('module:modified', { 
          id: obj.id,
          changes: { x: obj.left, y: obj.top, width: obj.width, height: obj.height }
        });
      }
    }
  }
}

/**
 * Handle object moving
 * @param {Event} e - Event
 */
function handleObjectMoving(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    if (window.editorEvents) {
      window.editorEvents.emit('module:moving', { 
        id: obj.id,
        x: obj.left,
        y: obj.top
      });
    }
  }
}

/**
 * Handle object scaling
 * @param {Event} e - Event
 */
function handleObjectScaling(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    if (window.editorEvents) {
      window.editorEvents.emit('module:scaling', { 
        id: obj.id,
        width: obj.width * obj.scaleX,
        height: obj.height * obj.scaleY
      });
    }
  }
}

/**
 * Handle object rotating
 * @param {Event} e - Event
 */
function handleObjectRotating(e) {
  const obj = e.target;
  
  if (obj && obj.id) {
    if (window.editorEvents) {
      window.editorEvents.emit('module:rotating', { 
        id: obj.id,
        angle: obj.angle
      });
    }
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Generate a unique ID
 * @returns {string} Unique ID
 */
function generateId() {
  return `module-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Reset next position
 */
function resetNextPosition() {
  nextPosition = { ...MODULE_CONFIG.DEFAULT_POSITIONS };
}

/**
 * Get module type configuration
 * @param {string} kind - Module kind
 * @returns {Object|null} Module configuration or null
 */
function getModuleConfig(kind) {
  const normalizedKind = normalizeModuleKind(kind);
  return MODULE_TYPES[normalizedKind] || null;
}

// ============================================================================
// Module Types
// ============================================================================

const MODULE_TYPES = {
  heading: {
    type: 'text',
    defaultProperties: {
      text: 'Heading',
      level: 1,
      color: '#000000',
      fontSize: 24,
      fontFamily: 'Arial',
      fontWeight: 'bold'
    }
  },
  paragraph: {
    type: 'text',
    defaultProperties: {
      text: 'Paragraph text',
      color: '#000000',
      fontSize: 16,
      fontFamily: 'Arial',
      lineHeight: 1.5
    }
  },
  list: {
    type: 'text',
    defaultProperties: {
      items: ['Item 1', 'Item 2', 'Item 3'],
      color: '#000000',
      fontSize: 16,
      fontFamily: 'Arial'
    }
  },
  foot: {
    type: 'text',
    defaultProperties: {
      text: 'Footer text',
      color: '#666666',
      fontSize: 12,
      fontFamily: 'Arial'
    }
  },
  kpiCards: {
    type: 'data',
    defaultProperties: {
      cards: []
    }
  },
  chart: {
    type: 'data',
    defaultProperties: {
      chartType: 'gauge',
      data: {},
      colors: [],
      options: {}
    }
  },
  table: {
    type: 'data',
    defaultProperties: {
      columns: [],
      rows: [],
      header: true,
      cellPadding: 5,
      cellColor: '#ffffff'
    }
  },
  panel: {
    type: 'layout',
    defaultProperties: {
      backgroundColor: '#ffffff',
      borderColor: '#cccccc',
      borderWidth: 1,
      padding: 10
    }
  },
  grid2: {
    type: 'layout',
    defaultProperties: {
      gap: 10,
      columnWidths: ['50%', '50%'],
      backgroundColor: 'transparent'
    }
  }
};

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Initialization
  initModules,
  
  // Configuration
  MODULE_CONFIG,
  MODULE_TYPES,
  
  // Module Creation
  createFabricModule,
  normalizeModuleKind,
  
  // Module Management
  addModule,
  removeModule,
  removeSelectedModules,
  updateModule,
  getAllModules,
  getModule,
  
  // Module Selection
  selectModule,
  selectModules,
  getSelectedModules,
  clearSelection,
  
  // Module Positioning
  moveModule,
  resizeModule,
  bringToFront,
  sendToBack,
  bringForward,
  sendBackward,
  
  // Copy/Paste/Duplicate
  copySelected,
  cutSelected,
  pasteModules,
  duplicateSelected,
  clearClipboard,
  
  // Utility
  generateId,
  resetNextPosition,
  getModuleConfig
};
