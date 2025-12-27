import { LightningElement, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class SchemaBuilder extends LightningElement {
    @track nodes = [];
    @track relations = [];
    @track availableComponents = [];
    @track workspaces = [];
    @track currentWorkspace = null;
    
    searchKey = '';
    showSidebar = true;
    showWorkspaceModal = false;
    newWorkspaceName = '';
    
    // Canvas state
    scale = 1;
    offsetX = 0;
    offsetY = 0;
    
    // Interaction Modes
    isPanning = false;
    isDraggingNode = false;
    isConnecting = false;

    // Panning vars
    panStartX = 0;
    panStartY = 0;

    // Node Drag vars
    movingNodeId = null;
    nodeOffsetX = 0;
    nodeOffsetY = 0;
    dragStartX = 0;
    dragStartY = 0;

    // Connection vars
    connectionStartId = null;
    @track tempConnection = { x1: 0, y1: 0, x2: 0, y2: 0 };
    
    autoSaveTimeout = null;

    SAMPLE_COMPONENTS = [
        { name: 'AppContainer', apexClasses: ['AppController', 'AppHelper'] },
        { name: 'AttendanceHistory', apexClasses: ['AttendanceHistoryController'] },
        { name: 'AttendanceModule', apexClasses: ['AttendanceModuleController'] },
        { name: 'EmployeeForm', apexClasses: ['EmployeeFormController'] },
        { name: 'EmployeeModule', apexClasses: ['EmployeeModuleController'] },
        { name: 'MessageChannelService', apexClasses: ['MessageChannelService'] },
        { name: 'DashboardContainer', apexClasses: ['DashboardController'] },
        { name: 'ReportGenerator', apexClasses: ['ReportService', 'ReportHelper'] }
    ];

    SAMPLE_RELATIONS = [
        { from: 'AppContainer', to: 'EmployeeModule', type: 'parent' },
        { from: 'EmployeeModule', to: 'EmployeeForm', type: 'parent' },
        { from: 'EmployeeModule', to: 'AttendanceModule', type: 'parent' },
        { from: 'EmployeeModule', to: 'MessageChannelService', type: 'publish' },
        { from: 'MessageChannelService', to: 'AttendanceModule', type: 'subscribe' }
    ];

    connectedCallback() {
        this.loadWorkspaces();
        // Mouse move and up are handled on the canvas container in HTML
        // to simplify event binding cleanup.
    }

    disconnectedCallback() {
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }
    }

    // --- WORKSPACE & DATA ---
    loadWorkspaces() {
        const stored = localStorage.getItem('lwc_workspaces');
        this.workspaces = stored ? JSON.parse(stored) : [];
        const lastId = localStorage.getItem('last_workspace_id');
        
        // Try to load last workspace, otherwise load first, otherwise init sample
        let workspaceToLoad = null;
        if (lastId) workspaceToLoad = this.workspaces.find(w => w.id === lastId);
        if (!workspaceToLoad && this.workspaces.length > 0) workspaceToLoad = this.workspaces[0];

        if (workspaceToLoad) {
            this.loadWorkspaceData(workspaceToLoad);
        } else {
            // Initialize with sample data if fresh
            this.availableComponents = [...this.SAMPLE_COMPONENTS];
            // We don't load SAMPLE_RELATIONS yet because there are no nodes on canvas.
        }
    }

    loadWorkspaceData(workspace) {
        this.currentWorkspace = workspace;
        this.nodes = workspace.nodes || [];
        this.relations = workspace.relations || [];
        
        const activeNames = this.nodes.map(n => n.label);
        this.availableComponents = (workspace.availableComponents || [...this.SAMPLE_COMPONENTS])
            .filter(c => !activeNames.includes(c.name));
            
        localStorage.setItem('last_workspace_id', workspace.id);
    }

    createNewWorkspace() {
        if (!this.newWorkspaceName.trim()) return;
        const workspace = {
            id: Date.now().toString(),
            name: this.newWorkspaceName,
            nodes: [],
            relations: [],
            availableComponents: [...this.SAMPLE_COMPONENTS],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        this.workspaces = [...this.workspaces, workspace];
        this.saveWorkspacesToStorage();
        this.loadWorkspaceData(workspace);
        this.closeWorkspaceModal();
        this.newWorkspaceName = '';
    }

    saveCurrentWorkspace() {
        if (!this.currentWorkspace) return;
        const updated = {
            ...this.currentWorkspace,
            nodes: this.nodes,
            relations: this.relations,
            availableComponents: this.availableComponents,
            nodeCount: this.nodes.length,
            updatedAt: new Date().toISOString()
        };
        this.workspaces = this.workspaces.map(w => w.id === updated.id ? updated : w);
        this.currentWorkspace = updated;
        this.saveWorkspacesToStorage();
        this.showToast('Success', 'Workspace saved successfully', 'success');
    }

    saveWorkspacesToStorage() {
        localStorage.setItem('lwc_workspaces', JSON.stringify(this.workspaces));
    }

    scheduleAutoSave() {
        if (this.autoSaveTimeout) clearTimeout(this.autoSaveTimeout);
        this.autoSaveTimeout = setTimeout(() => {
            if (this.currentWorkspace && this.nodes.length > 0) {
                this.saveCurrentWorkspace();
            }
        }, 2000);
    }

    loadWorkspace(event) {
        const id = event.currentTarget.dataset.id;
        const w = this.workspaces.find(x => x.id === id);
        if (w) { this.loadWorkspaceData(w); this.closeWorkspaceModal(); }
    }

    deleteWorkspace(event) {
        event.stopPropagation();
        const id = event.currentTarget.dataset.id;
        if (confirm('Delete workspace?')) {
            this.workspaces = this.workspaces.filter(w => w.id !== id);
            this.saveWorkspacesToStorage();
            if (this.currentWorkspace?.id === id) {
                if (this.workspaces.length > 0) this.loadWorkspaceData(this.workspaces[0]);
                else {
                    this.currentWorkspace = null;
                    this.nodes = [];
                    this.relations = [];
                    this.availableComponents = [...this.SAMPLE_COMPONENTS];
                }
            }
        }
    }

    // --- INTERACTION HANDLERS (UNIFIED) ---

    // 1. Mouse Down on Canvas (Start Pan)
    startPan(event) {
        // Only pan if we clicked the background (not a node or a port)
        if (event.target.closest('.schema-node') || event.target.closest('.node-port')) return;
        
        this.isPanning = true;
        this.panStartX = event.clientX - this.offsetX;
        this.panStartY = event.clientY - this.offsetY;
    }

    // 2. Mouse Down on Node (Start Drag)
    startNodeMove(event) {
        if (event.target.closest('lightning-button-icon') || event.target.closest('.node-port')) return;
        event.stopPropagation();
        
        const nodeEl = event.currentTarget;
        this.movingNodeId = nodeEl.dataset.id;
        const node = this.nodes.find(n => n.id === this.movingNodeId);
        
        const canvas = this.template.querySelector('.canvas-container').getBoundingClientRect();
        this.nodeOffsetX = (event.clientX - canvas.left - this.offsetX) / this.scale - node.x;
        this.nodeOffsetY = (event.clientY - canvas.top - this.offsetY) / this.scale - node.y;
        
        this.dragStartX = event.clientX;
        this.dragStartY = event.clientY;
        this.isDraggingNode = false;
    }

    // 3. Mouse Down on Port (Start Connection)
    startConnection(event) {
        event.stopPropagation(); // Stop node dragging
        const nodeId = event.target.dataset.id;
        const node = this.nodes.find(n => n.id === nodeId);
        
        this.isConnecting = true;
        this.connectionStartId = nodeId;
        
        // Start line at the port (Right side of the card)
        // Card width ~240, Port is at x+240, y+40 (approx center)
        const startX = node.x + 240;
        const startY = node.y + 40;
        
        this.tempConnection = { x1: startX, y1: startY, x2: startX, y2: startY };
    }

    // 4. Global Mouse Move (Handles Pan, Drag Node, and Drag Connection)
    handleGlobalMouseMove(event) {
        const canvas = this.template.querySelector('.canvas-container').getBoundingClientRect();
        
        // Panning
        if (this.isPanning) {
            this.offsetX = event.clientX - this.panStartX;
            this.offsetY = event.clientY - this.panStartY;
            return;
        }

        const mouseX = (event.clientX - canvas.left - this.offsetX) / this.scale;
        const mouseY = (event.clientY - canvas.top - this.offsetY) / this.scale;

        // Dragging Node
        if (this.movingNodeId) {
            const dx = Math.abs(event.clientX - this.dragStartX);
            const dy = Math.abs(event.clientY - this.dragStartY);
            
            if (!this.isDraggingNode && (dx > 5 || dy > 5)) {
                this.isDraggingNode = true;
            }

            if (this.isDraggingNode) {
                const x = mouseX - this.nodeOffsetX;
                const y = mouseY - this.nodeOffsetY;
                
                const index = this.nodes.findIndex(n => n.id === this.movingNodeId);
                if (index !== -1) {
                    const updated = { ...this.nodes[index], x, y, style: `left: ${x}px; top: ${y}px;` };
                    const newNodes = [...this.nodes];
                    newNodes[index] = updated;
                    this.nodes = newNodes;
                }
            }
        }

        // Dragging Connection Line
        if (this.isConnecting) {
            this.tempConnection = {
                ...this.tempConnection,
                x2: mouseX,
                y2: mouseY
            };
        }
    }

    // 5. Global Mouse Up (End All Interactions)
    handleGlobalMouseUp() {
        this.isPanning = false;
        
        if (this.movingNodeId) {
            this.scheduleAutoSave();
        }
        this.movingNodeId = null;
        this.isDraggingNode = false;

        // If we were connecting and let go over empty space
        if (this.isConnecting) {
            this.isConnecting = false;
            this.connectionStartId = null;
        }
    }

    // 6. Mouse Up on Node (Complete Connection)
    completeConnection(event) {
        if (!this.isConnecting || !this.connectionStartId) return;
        event.stopPropagation();

        const targetNodeId = event.currentTarget.dataset.id;
        
        // Don't connect to self
        if (targetNodeId === this.connectionStartId) return;

        const fromNode = this.nodes.find(n => n.id === this.connectionStartId);
        const toNode = this.nodes.find(n => n.id === targetNodeId);

        // Check if connection already exists
        const exists = this.relations.some(r => 
            (r.from === fromNode.label && r.to === toNode.label)
        );

        if (!exists) {
            this.relations = [...this.relations, {
                from: fromNode.label,
                to: toNode.label,
                type: 'uses' // Default type
            }];
            this.showToast('Connected', `Linked ${fromNode.label} to ${toNode.label}`, 'success');
            this.scheduleAutoSave();
        }

        this.isConnecting = false;
        this.connectionStartId = null;
    }

    // --- DRAG FROM SIDEBAR ---
    handleDragStart(event) {
        event.dataTransfer.setData('text/plain', event.target.dataset.name);
    }
    handleDragOver(event) { event.preventDefault(); }
    
    handleDrop(event) {
        event.preventDefault();
        const name = event.dataTransfer.getData('text/plain');
        const component = this.availableComponents.find(c => c.name === name);
        if (!component) return;

        const canvas = this.template.querySelector('.canvas-container').getBoundingClientRect();
        const x = (event.clientX - canvas.left - this.offsetX) / this.scale;
        const y = (event.clientY - canvas.top - this.offsetY) / this.scale;

        const newNode = {
            id: Date.now().toString(),
            label: component.name,
            x, y,
            apexClasses: component.apexClasses || [],
            hasApexClasses: (component.apexClasses || []).length > 0,
            style: `left: ${x}px; top: ${y}px;`
        };

        this.nodes = [...this.nodes, newNode];
        this.availableComponents = this.availableComponents.filter(c => c.name !== name);

        // CHECK FOR EXISTING SAMPLE RELATIONS
        // If we drop a node that has defined relations in SAMPLE_RELATIONS, add them.
        const relevantRelations = this.SAMPLE_RELATIONS.filter(r => 
            (r.from === name || r.to === name)
        );
        
        // Add relation if both nodes are now on canvas
        relevantRelations.forEach(rel => {
            const isFromOnCanvas = this.nodes.some(n => n.label === rel.from);
            const isToOnCanvas = this.nodes.some(n => n.label === rel.to);
            const alreadyExists = this.relations.some(existing => existing.from === rel.from && existing.to === rel.to);

            if (isFromOnCanvas && isToOnCanvas && !alreadyExists) {
                this.relations = [...this.relations, rel];
            }
        });

        this.scheduleAutoSave();
    }

    removeNode(event) {
        event.stopPropagation();
        const id = event.currentTarget.dataset.id;
        const label = event.currentTarget.dataset.label;
        
        this.nodes = this.nodes.filter(n => n.id !== id);
        this.relations = this.relations.filter(r => r.from !== label && r.to !== label);
        
        const comp = this.SAMPLE_COMPONENTS.find(c => c.name === label);
        if (comp) {
            this.availableComponents = [...this.availableComponents, comp].sort((a,b) => a.name.localeCompare(b.name));
        }
        this.scheduleAutoSave();
    }

    // --- HELPERS ---
    stopPropagation(e) { e.stopPropagation(); }
    zoomIn() { this.scale = Math.min(this.scale + 0.2, 2); }
    zoomOut() { this.scale = Math.max(this.scale - 0.2, 0.4); }
    handleCloseApp() { this.dispatchEvent(new CustomEvent('close')); }

    get worldStyle() { return `transform: translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale}); transform-origin: 0 0;`; }
    get zoomPercentage() { return Math.round(this.scale * 100); }
    get filteredComponents() {
        return this.availableComponents.filter(c => c.name.toLowerCase().includes(this.searchKey.toLowerCase()))
            .map(c => ({...c, hasApexClasses: (c.apexClasses||[]).length>0, apexClassCount: (c.apexClasses||[]).length}));
    }
    get noComponents() { return this.filteredComponents.length === 0; }
    get sidebarClass() { return `sidebar ${this.showSidebar?'sidebar-open':'sidebar-closed'}`; }
    get currentWorkspaceName() { return this.currentWorkspace?.name || 'No Workspace'; }
    get isDisableSave() { return !this.currentWorkspace; }
    get isCreateDisabled() { return !this.newWorkspaceName.trim(); }
    get hasWorkspaces() { return this.workspaces.length > 0; }
    get showEmptyState() { return this.nodes.length === 0 && this.currentWorkspace; }
    
    // UI Helpers
    toggleSidebar() { this.showSidebar = !this.showSidebar; }
    openWorkspaceModal() { this.showWorkspaceModal = true; }
    closeWorkspaceModal() { this.showWorkspaceModal = false; this.newWorkspaceName = ''; }
    handleWorkspaceNameChange(e) { this.newWorkspaceName = e.target.value; }
    handleSearch(e) { this.searchKey = e.target.value; }
    exportWorkspace() {
        if(!this.currentWorkspace) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(this.currentWorkspace,null,2)],{type:'application/json'}));
        a.download = `${this.currentWorkspace.name}.json`;
        a.click();
        this.showToast('Success','Exported','success');
    }
    triggerImport() { this.refs.fileInput.click(); }
    handleImport(e) {
        const file = e.target.files[0];
        if(!file) return;
        const r = new FileReader();
        r.onload = (ev) => {
            try {
                const d = JSON.parse(ev.target.result);
                d.id = Date.now().toString(); d.name += ' (Imported)';
                this.workspaces = [...this.workspaces, d];
                this.saveWorkspacesToStorage();
                this.loadWorkspaceData(d);
                this.showToast('Success','Imported','success');
            } catch(err) { this.showToast('Error','Invalid File','error'); }
        };
        r.readAsText(file);
        e.target.value = '';
    }

    get svgLines() {
        const lines = [];
        this.relations.forEach(rel => {
            const from = this.nodes.find(n => n.label === rel.from);
            const to = this.nodes.find(n => n.label === rel.to);
            if (!from || !to) return;

            let color = '#0176d3'; let marker = 'url(#arrowhead-parent)'; let dashArray = '0';
            if (rel.type === 'publish') { color = '#2e844a'; marker = 'url(#arrowhead-publish)'; dashArray = '6,4'; }
            if (rel.type === 'subscribe') { color = '#8b44ac'; marker = 'url(#arrowhead-subscribe)'; dashArray = '3,3'; }
            if (rel.type === 'uses') { color = '#fe9339'; marker = 'url(#arrowhead-uses)'; dashArray = '4,2'; }

            // Start from right of 'from' node, End at left of 'to' node?
            // For simplicity, let's keep the existing center-ish offsets 
            // but align them with the ports visually
            lines.push({
                key: `${from.id}-${to.id}`,
                x1: from.x + 240, // Output port location
                y1: from.y + 40,
                x2: to.x + 0,     // Input (left side)
                y2: to.y + 40,
                color, marker, dashArray
            });
        });
        return lines;
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}