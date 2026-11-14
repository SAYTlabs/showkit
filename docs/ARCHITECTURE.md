# 🏗 WYSIWYG Editor Architecture

## 📁 Directory Structure

```
showkit/
├── src/
│   ├── editor-wysiwyg.js       # Legacy file (kept for reference)
│   └── editor/
│       ├── index.js            # Main editor entry point
│       ├── core/
│       │   ├── canvas.js       # Canvas management
│       │   ├── modules.js      # Module creation and management
│       │   ├── state.js        # Editor state and history
│       │   └── spec.js         # SPEC import/export
│       ├── ui/
│       │   ├── palette.js      # Module palette
│       │   ├── properties.js   # Properties panel
│       │   ├── toolbar.js      # Editor toolbar
│       │   └── dialogs.js      # Modal dialogs
│       └── utils/
│           ├── snapping.js     # Snapping logic
│           ├── zoom.js         # Zoom and pan
│           ├── dragdrop.js     # Drag and drop
│           └── helpers.js      # Utility functions
├── test/
│   ├── unit/
│   │   └── *.test.js           # Unit tests
│   └── e2e/
│       └── *.spec.js           # E2E tests
├── docs/
│   ├── PLAN.md                 # Development plan
│   ├── ARCHITECTURE.md         # This file
│   ├── TODO.md                 # Task list
│   └── CHANGELOG.md            # Change history
└── examples/
    └── test/
        └── deck-spec.json     # Test SPEC file
```

---

## 🔧 Core Components

### 1. Canvas Manager (`core/canvas.js`)
**Responsibilities:**
- Initialize and manage Fabric.js canvas
- Handle canvas resizing
- Manage viewport transformations (zoom/pan)
- Render all modules

**Key Functions:**
```javascript
function initCanvas(container, options)
function resizeCanvas(width, height)
function setZoom(level, centerPoint)
function panCanvas(dx, dy)
function renderAll()
```

### 2. Module Manager (`core/modules.js`)
**Responsibilities:**
- Create fabric objects for all module types
- Manage module lifecycle (add, remove, update)
- Handle module selection
- Manage module properties

**Key Functions:**
```javascript
function createModule(kind, options)
function addModule(module, x, y)
function removeModule(module)
function updateModule(module, properties)
function selectModule(module)
function getSelectedModules()
```

### 3. State Manager (`core/state.js`)
**Responsibilities:**
- Maintain editor state
- Implement undo/redo functionality
- Track changes for dirty state
- Save/load editor state

**Key Functions:**
```javascript
function saveState()
function undo()
function redo()
function canUndo()
function canRedo()
function markDirty()
function markClean()
function isDirty()
```

### 4. SPEC Manager (`core/spec.js`)
**Responsibilities:**
- Import SPEC files
- Export current state as SPEC
- Validate SPEC format
- Convert between SPEC and internal format

**Key Functions:**
```javascript
function importSPEC(spec)
function exportSPEC()
function validateSPEC(spec)
function specToEditor(spec)
function editorToSPEC()
```

---

## 🎨 UI Components

### 1. Palette (`ui/palette.js`)
**Responsibilities:**
- Display available module types
- Organize modules into categories
- Handle drag start for modules
- Provide search functionality

**Categories:**
- **Text:** heading, paragraph, list, foot
- **Data:** kpiCards, chart, table
- **Layout:** panel, grid2

**Key Functions:**
```javascript
function initPalette(container)
function addModuleType(kind, category, icon, label)
function getModuleTypes()
function searchModules(query)
```

### 2. Properties Panel (`ui/properties.js`)
**Responsibilities:**
- Display properties of selected module(s)
- Allow editing of module properties
- Show appropriate editors for each property type
- Handle property changes

**Property Types:**
- Text
- Number
- Boolean
- Color
- Select
- Array
- Object

**Key Functions:**
```javascript
function initPropertiesPanel(container)
function showProperties(module)
function hideProperties()
function updateProperty(module, key, value)
function renderPropertyEditor(module, key, value)
```

### 3. Toolbar (`ui/toolbar.js`)
**Responsibilities:**
- Provide quick access to common actions
- Show editor status (zoom level, etc.)
- Handle toolbar button clicks

**Default Buttons:**
- Undo
- Redo
- Save
- Export
- Zoom In
- Zoom Out
- Reset Zoom
- Snapping Toggle

**Key Functions:**
```javascript
function initToolbar(container)
function addButton(id, icon, label, callback)
function updateToolbarState()
```

### 4. Dialogs (`ui/dialogs.js`)
**Responsibilities:**
- Show modal dialogs for various purposes
- Handle dialog interactions
- Manage dialog lifecycle

**Dialog Types:**
- Save Confirmation
- Export Options
- Import File Select
- Error Messages
- Help/About

**Key Functions:**
```javascript
function showDialog(type, options)
function hideDialog()
function confirmSave()
function showExportDialog()
function showImportDialog()
```

---

## 🔌 Utility Modules

### 1. Snapping (`utils/snapping.js`)
**Responsibilities:**
- Calculate snap positions for modules
- Handle grid snapping
- Handle edge snapping (module to module)
- Provide visual snap indicators

**Configuration:**
```javascript
const SNAP_GRID = 20;      // Grid size in pixels
const SNAP_DISTANCE = 10;  // Max distance to snap
const SNAP_ENABLED = true; // Enable/disable snapping
```

**Key Functions:**
```javascript
function calculateSnapPosition(module, x, y)
function snapToGrid(x, y)
function snapToEdges(module, x, y)
function enableSnapping()
function disableSnapping()
function toggleSnapping()
```

### 2. Zoom (`utils/zoom.js`)
**Responsibilities:**
- Handle zoom in/out
- Manage zoom level and limits
- Handle panning
- Calculate viewport transformations

**Configuration:**
```javascript
const MIN_ZOOM = 0.1;      // Minimum zoom level
const MAX_ZOOM = 3.0;      // Maximum zoom level
const ZOOM_STEP = 0.1;     // Zoom increment
const DEFAULT_ZOOM = 1.0; // Default zoom level
```

**Key Functions:**
```javascript
function zoomIn(centerPoint)
function zoomOut(centerPoint)
function setZoom(level, centerPoint)
function getZoom()
function pan(dx, dy)
function resetZoom()
```

### 3. Drag & Drop (`utils/dragdrop.js`)
**Responsibilities:**
- Handle drag start from palette
- Handle drag over canvas
- Handle drop on canvas
- Provide visual feedback during drag

**Key Functions:**
```javascript
function setupDragStart(element, moduleType)
function setupDropZone(container, callback)
function handleDragOver(event)
function handleDrop(event, x, y)
```

### 4. Helpers (`utils/helpers.js`)
**Responsibilities:**
- Common utility functions
- Color manipulation
- Geometry calculations
- Event handling helpers

**Key Functions:**
```javascript
function clamp(value, min, max)
function throttle(func, delay)
function debounce(func, delay)
function parseColor(color)
function colorToHex(color)
function hexToRgb(hex)
function rgbToHex(r, g, b)
function generateId()
function deepClone(obj)
function deepMerge(target, source)
```

---

## 📊 Data Flow

### Module Creation Flow
```
User drags module from palette
    ↓
Palette: handleDragStart(moduleType)
    ↓
DragDrop: setupDragStart()
    ↓
User drops on canvas
    ↓
DragDrop: handleDrop(x, y)
    ↓
Canvas: calculateSnapPosition(x, y)
    ↓
ModuleManager: createModule(kind)
    ↓
ModuleManager: addModule(module, snappedX, snappedY)
    ↓
StateManager: saveState()
    ↓
Canvas: renderAll()
```

### Property Editing Flow
```
User selects module
    ↓
ModuleManager: selectModule(module)
    ↓
PropertiesPanel: showProperties(module)
    ↓
User changes property
    ↓
PropertiesPanel: updateProperty(module, key, value)
    ↓
ModuleManager: updateModule(module, {key: value})
    ↓
StateManager: saveState()
    ↓
Canvas: renderAll()
```

### Undo/Redo Flow
```
User presses Ctrl+Z
    ↓
Keyboard: handleKeyDown(event)
    ↓
StateManager: undo()
    ↓
StateManager: restorePreviousState()
    ↓
ModuleManager: restoreModules(state.modules)
    ↓
Canvas: restoreViewport(state.viewport)
    ↓
Canvas: renderAll()
```

---

## 🎯 Module Types

### Text Modules
| Kind | Description | Properties |
|------|-------------|------------|
| heading | Section heading | text, level (1-6), color, fontSize, fontFamily |
| paragraph | Text paragraph | text, color, fontSize, fontFamily, lineHeight |
| list | Bullet list | items (array), color, fontSize, fontFamily |
| foot | Footer text | text, color, fontSize, fontFamily |

### Data Modules
| Kind | Description | Properties |
|------|-------------|------------|
| kpiCards | KPI cards display | cards (array of {title, value, color, icon}) |
| chart | Data chart | chartType (gauge/serie/pie), data, colors, options |
| table | Data table | columns, rows, header, cellPadding, cellColor |

### Layout Modules
| Kind | Description | Properties |
|------|-------------|------------|
| panel | Container panel | backgroundColor, borderColor, borderWidth, padding |
| grid2 | 2-column grid | gap, columnWidths, backgroundColor |

---

## 🔄 State Management

### Editor State Structure
```javascript
{
  // Canvas state
  viewport: {
    zoom: 1.0,
    pan: { x: 0, y: 0 },
    width: 1920,
    height: 1080
  },
  
  // Module state
  modules: [
    {
      id: 'module-1',
      kind: 'heading',
      x: 100,
      y: 200,
      width: 300,
      height: 50,
      properties: {
        text: 'Welcome',
        level: 1,
        color: '#000000',
        fontSize: 24,
        fontFamily: 'Arial'
      }
    }
  ],
  
  // Selection state
  selected: ['module-1'],
  
  // History state
  history: {
    index: 2,
    states: [
      { /* state 0 */ },
      { /* state 1 */ },
      { /* state 2 */ }
    ]
  },
  
  // UI state
  ui: {
    paletteOpen: true,
    propertiesOpen: true,
    snappingEnabled: true,
    currentTool: 'select'
  },
  
  // Dirty state
  isDirty: true
}
```

### History Stack
- Maximum of 100 states stored
- States are compressed (only store diffs)
- Undo: move back in history
- Redo: move forward in history
- New action: truncate future states, add new state

---

## 🎨 Styling Conventions

### CSS Classes
```css
/* Container */
.editor-container {}
.editor-canvas-container {}
.editor-palette {}
.editor-properties {}
.editor-toolbar {}

/* Canvas */
.fabric-canvas {}
.fabric-module {}
.fabric-module-selected {}
.fabric-module-hover {}

/* Palette */
.palette-category {}
.palette-module {}
.palette-module-icon {}
.palette-module-label {}

/* Properties */
.properties-section {}
.properties-group {}
.properties-item {}
.properties-label {}
.properties-input {}

/* Toolbar */
.toolbar-button {}
.toolbar-button-active {}
.toolbar-button-disabled {}
```

### Color Scheme
```css
--primary-color: #4285f4;
--secondary-color: #34a853;
--accent-color: #ea4335;
--background-color: #f5f5f5;
--surface-color: #ffffff;
--text-primary: #202124;
--text-secondary: #5f6368;
--border-color: #dadce0;
--error-color: #d32f2f;
--success-color: #388e3c;
--warning-color: #f57c00;
```

---

## 🚀 Performance Considerations

### Optimization Strategies
1. **Lazy Loading:** Load Fabric.js only when needed
2. **Debouncing:** Debounce rapid events (resize, mousemove)
3. **Throttling:** Throttle expensive operations (rendering)
4. **Caching:** Cache module templates and configurations
5. **Virtualization:** Virtualize large lists (palette, properties)
6. **Batch Updates:** Batch multiple changes before rendering

### Performance Budgets
- **Initial Load:** < 2s
- **Module Add:** < 50ms
- **Module Move:** < 16ms (60fps)
- **Zoom/Pan:** < 16ms (60fps)
- **Property Update:** < 50ms
- **Memory Usage:** < 100MB

---

## ♿ Accessibility

### Keyboard Navigation
| Key | Action |
|-----|--------|
| Tab | Navigate between UI elements |
| Shift+Tab | Navigate backwards |
| Enter | Activate selected element |
| Space | Toggle selected element |
| Arrow Keys | Move selected module (1px) |
| Shift+Arrow | Move selected module (10px) |
| Ctrl+C | Copy selected modules |
| Ctrl+V | Paste copied modules |
| Ctrl+D | Duplicate selected modules |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
| Ctrl+S | Save |
| Ctrl+E | Export |
| Delete | Delete selected modules |

### Screen Reader Support
- All interactive elements have ARIA labels
- Live regions for dynamic updates
- Proper heading hierarchy
- Focus management for dialogs

### High Contrast Mode
- All colors have sufficient contrast
- Text remains readable in high contrast mode
- UI elements are clearly distinguishable

---

## 🌐 Browser Support

### Supported Browsers
| Browser | Version | Status |
|---------|---------|--------|
| Chrome | Latest 2 | ✅ Full |
| Firefox | Latest 2 | ✅ Full |
| Safari | Latest 2 | ✅ Full |
| Edge | Latest 2 | ✅ Full |
| Chrome Android | Latest | ✅ Full |
| Safari iOS | Latest | ✅ Full |

### Polyfills
- None required (Fabric.js handles compatibility)
- ES6+ features used (transpiled if needed)

---

## 📱 Mobile Support

### Touch Gestures
| Gesture | Action |
|---------|--------|
| Tap | Select module |
| Long Press | Show context menu |
| Drag | Move selected module |
| Pinch | Zoom in/out |
| Two-finger drag | Pan canvas |

### Touch-Specific Features
- Larger touch targets (minimum 48x48px)
- No hover states (replaced with tap interactions)
- Touch-friendly controls
- Virtual keyboard support

---

## 🔒 Security Considerations

### Data Validation
- Validate all SPEC imports
- Sanitize user input
- Prevent XSS attacks
- Validate file types on import

### Privacy
- No data sent to external servers
- All processing happens client-side
- No tracking or analytics

---

## 📝 Notes

### Zero-Dependency Principle
- No npm packages added
- Fabric.js loaded via CDN with local fallback
- All code runs in browser without build step
- No external API calls

### Error Handling
- Graceful degradation when Fabric.js fails to load
- User-friendly error messages
- Recovery options for all errors

### Debugging
- Comprehensive console logging (configurable)
- Visual debug indicators (optional)
- Error boundaries for all major operations