/**
 * Properties Component
 * Module properties editor
 * 
 * @module editor/components/properties
 */

// ============================================================================
// Configuration
// ============================================================================

const PROPERTIES_CONFIG = {
  // Enable properties
  ENABLED: true,
  
  // Properties position
  POSITION: 'right',
  
  // Properties width
  WIDTH: 300,
  
  // Properties height
  HEIGHT: '100%',
  
  // Properties background color
  BACKGROUND_COLOR: '#f8f9fa',
  
  // Properties border color
  BORDER_COLOR: '#dee2e6',
  
  // Properties border width
  BORDER_WIDTH: 1,
  
  // Properties border radius
  BORDER_RADIUS: 8,
  
  // Properties padding
  PADDING: 12,
  
  // Properties margin
  MARGIN: 10,
  
  // Properties z-index
  Z_INDEX: 1000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200,
  
  // Property sections
  SECTIONS: [
    {
      id: 'position',
      name: 'Position',
      icon: '📍',
      properties: ['left', 'top', 'width', 'height', 'angle', 'scaleX', 'scaleY']
    },
    {
      id: 'appearance',
      name: 'Appearance',
      icon: '🎨',
      properties: ['fill', 'stroke', 'strokeWidth', 'opacity', 'visible']
    },
    {
      id: 'text',
      name: 'Text',
      icon: '📝',
      properties: ['text', 'fontSize', 'fontFamily', 'fontWeight', 'textAlign', 'lineHeight']
    },
    {
      id: 'data',
      name: 'Data',
      icon: '📊',
      properties: ['data', 'chartType', 'series', 'labels']
    }
  ],
  
  // Property types
  PROPERTY_TYPES: {
    string: 'string',
    number: 'number',
    boolean: 'boolean',
    color: 'color',
    select: 'select',
    array: 'array',
    object: 'object'
  },
  
  // Property editors
  PROPERTY_EDITORS: {
    string: 'text',
    number: 'number',
    boolean: 'checkbox',
    color: 'color',
    select: 'select',
    array: 'array',
    object: 'object'
  },
  
  // Enable sections
  ENABLE_SECTIONS: true,
  
  // Enable search
  ENABLE_SEARCH: true,
  
  // Enable collapse
  ENABLE_COLLAPSE: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let propertiesElement = null;
let isVisible = true;
let isInitialized = false;
let selectedObject = null;
let searchQuery = '';
let collapsedSections = {};

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize properties
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Properties is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create properties element
  createPropertiesElement();
  
  // Set up event listeners
  setupEventListeners();
  
  isInitialized = true;
  console.log('Properties initialized');
}

/**
 * Create properties element
 */
function createPropertiesElement() {
  if (typeof document === 'undefined') return;

  propertiesElement = document.createElement('div');
  propertiesElement.id = 'showkit-properties';
  propertiesElement.className = 'showkit-properties';
  
  // Set styles
  updateStyles();
  
  // Create properties content
  createPropertiesContent();
  
  // Add to document
  document.body.appendChild(propertiesElement);
}

/**
 * Create properties content
 */
function createPropertiesContent() {
  if (!propertiesElement) return;
  
  // Clear existing content
  propertiesElement.innerHTML = '';
  
  // Create header
  const header = createHeader();
  propertiesElement.appendChild(header);
  
  // Create search
  if (PROPERTIES_CONFIG.ENABLE_SEARCH) {
    const search = createSearch();
    propertiesElement.appendChild(search);
  }
  
  // Create content
  const content = createContent();
  propertiesElement.appendChild(content);
}

/**
 * Create header
 * @returns {HTMLElement} Header element
 */
function createHeader() {
  const header = document.createElement('div');
  header.className = 'showkit-properties-header';
  header.style.cssText = `
    padding: ${PROPERTIES_CONFIG.PADDING}px;
    border-bottom: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    font-weight: bold;
    font-size: 16px;
    color: ${PROPERTIES_CONFIG.BORDER_COLOR};
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;
  
  const title = document.createElement('span');
  title.textContent = 'Properties';
  header.appendChild(title);
  
  const toggle = document.createElement('button');
  toggle.className = 'showkit-properties-toggle';
  toggle.textContent = isVisible ? '▶' : '◀';
  toggle.style.cssText = `
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: ${PROPERTIES_CONFIG.BORDER_COLOR};
    padding: 4px 8px;
  `;
  toggle.onclick = toggleProperties;
  header.appendChild(toggle);
  
  return header;
}

/**
 * Create search
 * @returns {HTMLElement} Search element
 */
function createSearch() {
  const search = document.createElement('div');
  search.className = 'showkit-properties-search';
  search.style.cssText = `
    padding: ${PROPERTIES_CONFIG.PADDING}px;
    border-bottom: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
  `;
  
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Search properties...';
  input.value = searchQuery;
  input.style.cssText = `
    width: 100%;
    padding: 8px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 14px;
  `;
  input.oninput = (e) => {
    searchQuery = e.target.value.toLowerCase();
    createPropertiesContent();
  };
  search.appendChild(input);
  
  return search;
}

/**
 * Create content
 * @returns {HTMLElement} Content element
 */
function createContent() {
  const content = document.createElement('div');
  content.className = 'showkit-properties-content';
  content.style.cssText = `
    padding: ${PROPERTIES_CONFIG.PADDING}px;
    overflow-y: auto;
    height: calc(100% - ${PROPERTIES_CONFIG.PADDING * 2 + (PROPERTIES_CONFIG.ENABLE_SEARCH ? 40 : 0)}px);
  `;
  
  if (!selectedObject) {
    const noSelection = createNoSelection();
    content.appendChild(noSelection);
    return content;
  }
  
  if (PROPERTIES_CONFIG.ENABLE_SECTIONS) {
    const sections = createSections();
    content.appendChild(sections);
  } else {
    const properties = createPropertiesList();
    content.appendChild(properties);
  }
  
  return content;
}

/**
 * Create no selection message
 * @returns {HTMLElement} No selection element
 */
function createNoSelection() {
  const noSelection = document.createElement('div');
  noSelection.className = 'showkit-properties-no-selection';
  noSelection.style.cssText = `
    text-align: center;
    padding: ${PROPERTIES_CONFIG.PADDING * 2}px;
    color: #999999;
    font-size: 14px;
  `;
  noSelection.textContent = 'No object selected';
  return noSelection;
}

// ============================================================================
// Sections
// ============================================================================

/**
 * Create sections
 * @returns {HTMLElement} Sections element
 */
function createSections() {
  const sections = document.createElement('div');
  sections.className = 'showkit-properties-sections';
  
  // Get properties for selected object
  const properties = getObjectProperties(selectedObject);
  
  // Group properties by section
  const groupedProperties = groupPropertiesBySection(properties);
  
  // Create sections
  PROPERTIES_CONFIG.SECTIONS.forEach(section => {
    const sectionProperties = groupedProperties[section.id] || [];
    
    if (sectionProperties.length === 0) return;
    
    const sectionElement = createSection(section, sectionProperties);
    sections.appendChild(sectionElement);
  });
  
  return sections;
}

/**
 * Create section
 * @param {Object} section - Section
 * @param {Array} properties - Properties
 * @returns {HTMLElement} Section element
 */
function createSection(section, properties) {
  const sectionElement = document.createElement('div');
  sectionElement.className = 'showkit-properties-section';
  sectionElement.style.cssText = `
    margin-bottom: ${PROPERTIES_CONFIG.PADDING * 2}px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 6px;
    overflow: hidden;
  `;
  
  const header = document.createElement('div');
  header.className = 'showkit-properties-section-header';
  header.style.cssText = `
    display: flex;
    align-items: center;
    padding: ${PROPERTIES_CONFIG.PADDING}px;
    background-color: ${PROPERTIES_CONFIG.BACKGROUND_COLOR};
    cursor: pointer;
    font-weight: bold;
    font-size: 14px;
    color: ${PROPERTIES_CONFIG.BORDER_COLOR};
  `;
  header.onclick = () => {
    collapsedSections[section.id] = !collapsedSections[section.id];
    createPropertiesContent();
  };
  
  const icon = document.createElement('span');
  icon.textContent = section.icon;
  icon.style.marginRight = '8px';
  header.appendChild(icon);
  
  const name = document.createElement('span');
  name.textContent = section.name;
  header.appendChild(name);
  
  const toggle = document.createElement('span');
  toggle.textContent = collapsedSections[section.id] ? '▶' : '▼';
  toggle.style.marginLeft = 'auto';
  header.appendChild(toggle);
  
  sectionElement.appendChild(header);
  
  // Add properties if section is not collapsed
  if (!collapsedSections[section.id]) {
    const propertiesElement = createProperties(properties);
    sectionElement.appendChild(propertiesElement);
  }
  
  return sectionElement;
}

/**
 * Group properties by section
 * @param {Array} properties - Properties
 * @returns {Object} Grouped properties
 */
function groupPropertiesBySection(properties) {
  const grouped = {};
  
  PROPERTIES_CONFIG.SECTIONS.forEach(section => {
    grouped[section.id] = properties.filter(prop => 
      section.properties.includes(prop.name)
    );
  });
  
  return grouped;
}

// ============================================================================
// Properties
// ============================================================================

/**
 * Create properties list
 * @returns {HTMLElement} Properties list element
 */
function createPropertiesList() {
  const properties = document.createElement('div');
  properties.className = 'showkit-properties-list';
  
  if (!selectedObject) return properties;
  
  const objectProperties = getObjectProperties(selectedObject);
  const filteredProperties = filterProperties(objectProperties);
  
  filteredProperties.forEach(prop => {
    const propertyElement = createProperty(prop);
    properties.appendChild(propertyElement);
  });
  
  return properties;
}

/**
 * Create properties
 * @param {Array} properties - Properties
 * @returns {HTMLElement} Properties element
 */
function createProperties(properties) {
  const propertiesElement = document.createElement('div');
  propertiesElement.className = 'showkit-properties-list';
  propertiesElement.style.cssText = `
    padding: ${PROPERTIES_CONFIG.PADDING}px;
  `;
  
  const filteredProperties = filterProperties(properties);
  
  filteredProperties.forEach(prop => {
    const propertyElement = createProperty(prop);
    propertiesElement.appendChild(propertyElement);
  });
  
  return propertiesElement;
}

/**
 * Create property
 * @param {Object} property - Property
 * @returns {HTMLElement} Property element
 */
function createProperty(property) {
  const propertyElement = document.createElement('div');
  propertyElement.className = 'showkit-properties-property';
  propertyElement.dataset.propertyName = property.name;
  propertyElement.style.cssText = `
    margin-bottom: ${PROPERTIES_CONFIG.PADDING}px;
    display: flex;
    flex-direction: column;
  `;
  
  // Create label
  const label = document.createElement('label');
  label.className = 'showkit-properties-property-label';
  label.textContent = property.displayName || property.name;
  label.style.cssText = `
    font-size: 12px;
    font-weight: bold;
    margin-bottom: 4px;
    color: ${PROPERTIES_CONFIG.BORDER_COLOR};
  `;
  propertyElement.appendChild(label);
  
  // Create editor based on property type
  const editor = createPropertyEditor(property);
  propertyElement.appendChild(editor);
  
  return propertyElement;
}

/**
 * Create property editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Property editor element
 */
function createPropertyEditor(property) {
  const editorType = PROPERTIES_CONFIG.PROPERTY_EDITORS[property.type] || 'text';
  
  switch (editorType) {
    case 'text':
      return createTextEditor(property);
    case 'number':
      return createNumberEditor(property);
    case 'checkbox':
      return createCheckboxEditor(property);
    case 'color':
      return createColorEditor(property);
    case 'select':
      return createSelectEditor(property);
    case 'array':
      return createArrayEditor(property);
    case 'object':
      return createObjectEditor(property);
    default:
      return createTextEditor(property);
  }
}

/**
 * Create text editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Text editor element
 */
function createTextEditor(property) {
  const editor = document.createElement('input');
  editor.type = 'text';
  editor.value = property.value || '';
  editor.style.cssText = `
    padding: 6px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 12px;
  `;
  editor.onchange = (e) => {
    updateProperty(property.name, e.target.value);
  };
  return editor;
}

/**
 * Create number editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Number editor element
 */
function createNumberEditor(property) {
  const editor = document.createElement('input');
  editor.type = 'number';
  editor.value = property.value || 0;
  editor.step = property.step || 1;
  editor.min = property.min || -Infinity;
  editor.max = property.max || Infinity;
  editor.style.cssText = `
    padding: 6px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 12px;
  `;
  editor.onchange = (e) => {
    updateProperty(property.name, parseFloat(e.target.value) || 0);
  };
  return editor;
}

/**
 * Create checkbox editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Checkbox editor element
 */
function createCheckboxEditor(property) {
  const editor = document.createElement('input');
  editor.type = 'checkbox';
  editor.checked = property.value || false;
  editor.style.cssText = `
    margin: 4px 0;
  `;
  editor.onchange = (e) => {
    updateProperty(property.name, e.target.checked);
  };
  return editor;
}

/**
 * Create color editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Color editor element
 */
function createColorEditor(property) {
  const editor = document.createElement('input');
  editor.type = 'color';
  editor.value = property.value || '#000000';
  editor.style.cssText = `
    padding: 6px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 12px;
    width: 100%;
  `;
  editor.onchange = (e) => {
    updateProperty(property.name, e.target.value);
  };
  return editor;
}

/**
 * Create select editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Select editor element
 */
function createSelectEditor(property) {
  const editor = document.createElement('select');
  editor.style.cssText = `
    padding: 6px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 12px;
  `;
  
  // Add options
  (property.options || []).forEach(option => {
    const optionElement = document.createElement('option');
    optionElement.value = option.value || option;
    optionElement.textContent = option.label || option.value || option;
    if (optionElement.value === property.value) {
      optionElement.selected = true;
    }
    editor.appendChild(optionElement);
  });
  
  editor.onchange = (e) => {
    updateProperty(property.name, e.target.value);
  };
  
  return editor;
}

/**
 * Create array editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Array editor element
 */
function createArrayEditor(property) {
  const editor = document.createElement('div');
  editor.className = 'showkit-properties-array-editor';
  editor.style.cssText = `
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    padding: ${PROPERTIES_CONFIG.PADDING / 2}px;
  `;
  
  const value = property.value || [];
  
  value.forEach((item, index) => {
    const itemEditor = createArrayItemEditor(property, index, item);
    editor.appendChild(itemEditor);
  });
  
  // Add button
  const addButton = document.createElement('button');
  addButton.textContent = '+ Add';
  addButton.style.cssText = `
    margin-top: ${PROPERTIES_CONFIG.PADDING / 2}px;
    padding: 4px 8px;
    background-color: ${PROPERTIES_CONFIG.BACKGROUND_COLOR};
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
  `;
  addButton.onclick = () => {
    const newValue = [...value, getDefaultArrayItem(property)];
    updateProperty(property.name, newValue);
  };
  editor.appendChild(addButton);
  
  return editor;
}

/**
 * Create array item editor
 * @param {Object} property - Property
 * @param {number} index - Index
 * @param {*} item - Item
 * @returns {HTMLElement} Array item editor element
 */
function createArrayItemEditor(property, index, item) {
  const itemEditor = document.createElement('div');
  itemEditor.className = 'showkit-properties-array-item';
  itemEditor.style.cssText = `
    display: flex;
    align-items: center;
    margin-bottom: ${PROPERTIES_CONFIG.PADDING / 2}px;
    padding: 4px;
    background-color: #ffffff;
    border-radius: 4px;
  `;
  
  // Create editor based on item type
  const itemProperty = {
    ...property,
    name: `${property.name}[${index}]`,
    value: item
  };
  
  const editor = createPropertyEditor(itemProperty);
  editor.style.flex = '1';
  editor.style.marginRight = '8px';
  itemEditor.appendChild(editor);
  
  // Remove button
  const removeButton = document.createElement('button');
  removeButton.textContent = '×';
  removeButton.style.cssText = `
    padding: 2px 6px;
    background-color: #ff4444;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
  `;
  removeButton.onclick = () => {
    const value = property.value || [];
    const newValue = [...value.slice(0, index), ...value.slice(index + 1)];
    updateProperty(property.name, newValue);
  };
  itemEditor.appendChild(removeButton);
  
  return itemEditor;
}

/**
 * Get default array item
 * @param {Object} property - Property
 * @returns {*} Default item
 */
function getDefaultArrayItem(property) {
  switch (property.itemType) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'string':
    default:
      return '';
  }
}

/**
 * Create object editor
 * @param {Object} property - Property
 * @returns {HTMLElement} Object editor element
 */
function createObjectEditor(property) {
  const editor = document.createElement('div');
  editor.className = 'showkit-properties-object-editor';
  editor.style.cssText = `
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    padding: ${PROPERTIES_CONFIG.PADDING / 2}px;
  `;
  
  const value = property.value || {};
  
  Object.entries(value).forEach(([key, val]) => {
    const itemEditor = createObjectItemEditor(property, key, val);
    editor.appendChild(itemEditor);
  });
  
  return editor;
}

/**
 * Create object item editor
 * @param {Object} property - Property
 * @param {string} key - Key
 * @param {*} value - Value
 * @returns {HTMLElement} Object item editor element
 */
function createObjectItemEditor(property, key, value) {
  const itemEditor = document.createElement('div');
  itemEditor.className = 'showkit-properties-object-item';
  itemEditor.style.cssText = `
    margin-bottom: ${PROPERTIES_CONFIG.PADDING / 2}px;
    padding: 4px;
    background-color: #ffffff;
    border-radius: 4px;
  `;
  
  // Create key editor
  const keyEditor = document.createElement('input');
  keyEditor.type = 'text';
  keyEditor.value = key;
  keyEditor.style.cssText = `
    padding: 4px;
    border: 1px solid ${PROPERTIES_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    font-size: 12px;
    margin-bottom: 4px;
  `;
  itemEditor.appendChild(keyEditor);
  
  // Create value editor based on type
  const valueProperty = {
    ...property,
    name: `${property.name}.${key}`,
    value: value
  };
  
  const valueEditor = createPropertyEditor(valueProperty);
  valueEditor.style.flex = '1';
  itemEditor.appendChild(valueEditor);
  
  return itemEditor;
}

// ============================================================================
// Property Management
// ============================================================================

/**
 * Get object properties
 * @param {fabric.Object} object - Fabric object
 * @returns {Array} Properties
 */
function getObjectProperties(object) {
  if (!object) return [];
  
  const properties = [];
  
  // Get all properties from object
  const allProperties = Object.keys(object.toObject ? object.toObject() : object);
  
  // Filter and map properties
  allProperties.forEach(name => {
    const property = getPropertyInfo(object, name);
    if (property) {
      properties.push(property);
    }
  });
  
  return properties;
}

/**
 * Get property info
 * @param {fabric.Object} object - Fabric object
 * @param {string} name - Property name
 * @returns {Object|null} Property info or null
 */
function getPropertyInfo(object, name) {
  // Skip internal properties
  if (name.startsWith('_') || name.startsWith('canvas') || name === 'toObject') {
    return null;
  }
  
  const value = object[name];
  const type = getPropertyType(value);
  
  // Get display name
  const displayName = getDisplayName(name);
  
  // Get property options
  const options = getPropertyOptions(object, name);
  
  return {
    name,
    displayName,
    value,
    type,
    options
  };
}

/**
 * Get property type
 * @param {*} value - Property value
 * @returns {string} Property type
 */
function getPropertyType(value) {
  if (value === null || value === undefined) {
    return PROPERTIES_CONFIG.PROPERTY_TYPES.string;
  }
  
  if (typeof value === 'boolean') {
    return PROPERTIES_CONFIG.PROPERTY_TYPES.boolean;
  }
  
  if (typeof value === 'number') {
    return PROPERTIES_CONFIG.PROPERTY_TYPES.number;
  }
  
  if (typeof value === 'string') {
    // Check if it's a color
    if (/^#[0-9A-Fa-f]{3,6}$/.test(value) || /^rgba?\(/.test(value)) {
      return PROPERTIES_CONFIG.PROPERTY_TYPES.color;
    }
    return PROPERTIES_CONFIG.PROPERTY_TYPES.string;
  }
  
  if (Array.isArray(value)) {
    return PROPERTIES_CONFIG.PROPERTY_TYPES.array;
  }
  
  if (typeof value === 'object') {
    return PROPERTIES_CONFIG.PROPERTY_TYPES.object;
  }
  
  return PROPERTIES_CONFIG.PROPERTY_TYPES.string;
}

/**
 * Get display name
 * @param {string} name - Property name
 * @returns {string} Display name
 */
function getDisplayName(name) {
  // Convert camelCase to Title Case
  return name.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
}

/**
 * Get property options
 * @param {fabric.Object} object - Fabric object
 * @param {string} name - Property name
 * @returns {Array} Property options
 */
function getPropertyOptions(object, name) {
  // Define options for specific properties
  const propertyOptions = {
    textAlign: ['left', 'center', 'right', 'justify'],
    fontWeight: ['normal', 'bold', 'bolder', 'lighter'],
    fontFamily: ['Arial', 'Helvetica', 'Times New Roman', 'Courier New', 'Verdana'],
    type: ['rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path', 'text', 'image']
  };
  
  return propertyOptions[name] || [];
}

/**
 * Filter properties
 * @param {Array} properties - Properties
 * @returns {Array} Filtered properties
 */
function filterProperties(properties) {
  if (!searchQuery) return properties;
  
  return properties.filter(property => {
    const name = property.name.toLowerCase();
    const displayName = property.displayName ? property.displayName.toLowerCase() : '';
    return name.includes(searchQuery) || displayName.includes(searchQuery);
  });
}

/**
 * Update property
 * @param {string} name - Property name
 * @param {*} value - Property value
 */
function updateProperty(name, value) {
  if (!selectedObject || !canvas) return;
  
  // Handle nested properties
  if (name.includes('[') || name.includes('.')) {
    updateNestedProperty(selectedObject, name, value);
  } else {
    selectedObject[name] = value;
  }
  
  // Update canvas
  canvas.renderAll();
  
  // Notify
  console.log(`Updated property: ${name} = ${value}`);
}

/**
 * Update nested property
 * @param {Object} object - Object
 * @param {string} path - Property path
 * @param {*} value - Property value
 */
function updateNestedProperty(object, path, value) {
  const parts = path.split(/[\.\[\]]/).filter(part => part !== '');
  
  let current = object;
  
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    
    if (current[part] === undefined) {
      current[part] = {};
    }
    
    current = current[part];
  }
  
  current[parts[parts.length - 1]] = value;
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
    selectedObject = selection[0];
  } else {
    selectedObject = selection;
  }
  
  createPropertiesContent();
}

/**
 * Clear selection
 */
function clearSelection() {
  selectedObject = null;
  createPropertiesContent();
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
  
  // Object modified
  canvas.on('object:modified', (e) => {
    if (selectedObject === e.target) {
      createPropertiesContent();
    }
  });
}

// ============================================================================
// Properties Actions
// ============================================================================

/**
 * Show properties
 */
function show() {
  if (!propertiesElement) return;
  
  propertiesElement.style.display = 'block';
  isVisible = true;
  
  // Update toggle button
  const toggle = propertiesElement.querySelector('.showkit-properties-toggle');
  if (toggle) {
    toggle.textContent = '▶';
  }
}

/**
 * Hide properties
 */
function hide() {
  if (!propertiesElement) return;
  
  propertiesElement.style.display = 'none';
  isVisible = false;
  
  // Update toggle button
  const toggle = propertiesElement.querySelector('.showkit-properties-toggle');
  if (toggle) {
    toggle.textContent = '◀';
  }
}

/**
 * Toggle properties
 */
function toggle() {
  if (isVisible) {
    hide();
  } else {
    show();
  }
}

/**
 * Toggle properties
 */
function toggleProperties() {
  toggle();
}

// ============================================================================
// Properties State
// ============================================================================

/**
 * Check if properties is visible
 * @returns {boolean} True if visible
 */
function isPropertiesVisible() {
  return isVisible;
}

/**
 * Check if properties is initialized
 * @returns {boolean} True if initialized
 */
function isPropertiesInitialized() {
  return isInitialized;
}

/**
 * Get properties configuration
 * @returns {Object} Properties configuration
 */
function getPropertiesConfig() {
  return { ...PROPERTIES_CONFIG };
}

// ============================================================================
// Properties Layout
// ============================================================================

/**
 * Set properties position
 * @param {string} position - Position (left, right, top, bottom)
 */
function setPosition(position) {
  PROPERTIES_CONFIG.POSITION = position;
  updateStyles();
}

/**
 * Set properties width
 * @param {number} width - Width
 */
function setWidth(width) {
  PROPERTIES_CONFIG.WIDTH = width;
  updateStyles();
}

/**
 * Set properties height
 * @param {number} height - Height
 */
function setHeight(height) {
  PROPERTIES_CONFIG.HEIGHT = height;
  updateStyles();
}

/**
 * Update properties styles
 */
function updateStyles() {
  if (!propertiesElement) return;
  
  const styles = {
    position: 'fixed',
    width: `${PROPERTIES_CONFIG.WIDTH}px`,
    height: PROPERTIES_CONFIG.HEIGHT,
    backgroundColor: PROPERTIES_CONFIG.BACKGROUND_COLOR,
    border: `${PROPERTIES_CONFIG.BORDER_WIDTH}px solid ${PROPERTIES_CONFIG.BORDER_COLOR}`,
    borderRadius: `${PROPERTIES_CONFIG.BORDER_RADIUS}px`,
    zIndex: PROPERTIES_CONFIG.Z_INDEX,
    overflow: 'hidden'
  };
  
  // Set position-specific styles
  switch (PROPERTIES_CONFIG.POSITION) {
    case 'left':
      styles.left = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.top = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.bottom = `${PROPERTIES_CONFIG.MARGIN}px`;
      break;
    case 'right':
      styles.right = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.top = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.bottom = `${PROPERTIES_CONFIG.MARGIN}px`;
      break;
    case 'top':
      styles.left = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.right = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.top = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.height = 'auto';
      styles.maxHeight = '50%';
      break;
    case 'bottom':
      styles.left = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.right = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.bottom = `${PROPERTIES_CONFIG.MARGIN}px`;
      styles.height = 'auto';
      styles.maxHeight = '50%';
      break;
  }
  
  // Apply styles
  Object.assign(propertiesElement.style, styles);
}

// ============================================================================
// Properties Update
// ============================================================================

/**
 * Update properties
 */
function update() {
  if (!isInitialized) return;
  
  createPropertiesContent();
}

/**
 * Refresh properties
 */
function refresh() {
  if (!isInitialized) return;
  
  // Recreate properties element
  if (propertiesElement) {
    propertiesElement.remove();
    propertiesElement = null;
  }
  
  createPropertiesElement();
  setupEventListeners();
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up properties
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Remove properties element
  if (propertiesElement) {
    propertiesElement.remove();
    propertiesElement = null;
  }
  
  canvas = null;
  isVisible = true;
  isInitialized = false;
  selectedObject = null;
  searchQuery = '';
  collapsedSections = {};
  
  console.log('Properties cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  PROPERTIES_CONFIG,
  
  // Initialization
  init,
  
  // Properties actions
  show,
  hide,
  toggle,
  toggleProperties,
  
  // Properties state
  isPropertiesVisible,
  isPropertiesInitialized,
  getPropertiesConfig,
  
  // Properties layout
  setPosition,
  setWidth,
  setHeight,
  updateStyles,
  
  // Properties update
  update,
  refresh,
  
  // Selection management
  updateSelection,
  clearSelection,
  
  // Cleanup
  cleanup
};
