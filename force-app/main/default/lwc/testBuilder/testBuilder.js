import { LightningElement, track } from 'lwc';

export default class TestBuilder extends LightningElement {
    @track nodes = [];
    searchKey = '';
    draggedItem = null;
    movingNodeId = null;
    offsetX = 0;
    offsetY = 0;
    isDraggingNode = false;

    @track availableComponents = [
        {
            id: 1,
            name: 'AppContainer',
            apexClasses: ['AppController', 'AppHelper']
        },
        {
            id: 2,
            name: 'AttendanceHistory',
            apexClasses: ['AttendanceHistoryController']
        },
        {
            id: 3,
            name: 'AttendanceModule',
            apexClasses: ['AttendanceModuleController']
        },
        {
            id: 4,
            name: 'EmployeeForm',
            apexClasses: ['EmployeeFormController']
        },
        {
            id: 5,
            name: 'EmployeeModule',
            apexClasses: ['EmployeeModuleController']
        },
        {
            id: 6,
            name: 'MessageChannelService',
            apexClasses: ['MessageChannelService']
        },
        {
            id: 7,
            name: 'TESTTESTTEST11111111111111111111111111'
        },
        {
            id: 13,
            name: 'TESTTESTTEST11111111111111111111111111'
        },
        {
            id: 8,
            name: 'TESTTESTTEST22222222222222222222222222'
        },
        {
            id: 9,
            name: 'TESTTESTTEST3333333333333333333333333333'
        },
        {
            id: 10,
            name: 'TESTTESTTEST4444444444444444444444444'
        },
        {
            id: 11,
            name: 'TESTTESTTEST5555555555555555555555555555'
        },
        {
            id: 12,
            name: 'TESTTESTTEST666666666666666666666666666'
        }
    ];

    @track relations = [
        { from: 'AppContainer', to: 'EmployeeModule', type: 'parent' },

        { from: 'EmployeeModule', to: 'EmployeeForm', type: 'parent' },
        { from: 'EmployeeModule', to: 'c', type: 'parent' },

        // Message Channel (Publisher → Channel → Subscriber)
        { from: 'EmployeeModule', to: 'MessageChannelService', type: 'publish' },
        { from: 'MessageChannelService', to: 'AttendanceModule', type: 'subscribe' }
    ];

    get filteredComponents() {
        return this.availableComponents.filter(cmp =>
            cmp.name.toLowerCase().includes(this.searchKey.toLowerCase())
        );
    }

    handleSearch(event) {
        this.searchKey = event.target.value;
    }

    // ===== LEFT PANEL DRAG =====
    handleDragStart(event) {
        event.dataTransfer.setData(
            'text/plain',
            event.target.dataset.name
        );
    }

    // ===== CANVAS DROP =====
    handleDragOver(event) {
        event.preventDefault();
    }

    handleDrop(event) {
        event.preventDefault();

        const label = event.dataTransfer.getData('text/plain');

        // 🚫 Prevent duplicate components
        // const alreadyExists = this.nodes.some(
        //     node => node.label === label
        // );
        // if (alreadyExists) {
        //     return; // silently ignore
        // }

        const canvas = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - canvas.left;
        const y = event.clientY - canvas.top;

        this.nodes = [
            ...this.nodes,
            {
                id: Date.now(),
                label,
                x,
                y,
                style: `left:${x}px; top:${y}px;`,
                apexClasses: this.availableComponents.find(c => c.name === label)?.apexClasses || []
            }
        ];

        this.availableComponents = this.availableComponents.filter(
            item => item.name !== label
        );
    }

    removeNode(event) {
        const label = event.currentTarget.dataset.name;
        const id = event.currentTarget.dataset.id;
        const apexClasses = event.currentTarget.dataset.apexclasses;

        // Remove node from canvas
        this.nodes = this.nodes.filter(n => n.id != id);

        // Add back to available components
        this.availableComponents = [
            ...this.availableComponents,
            {
                name: label,
                apexClasses: apexClasses ? apexClasses.split(',') : []
            }
        ];

        this.availableComponents.sort((a, b) => a.name.localeCompare(b.name));

    }

    // ===== MOVE NODE INSIDE CANVAS =====
    startMove(event) {
        event.stopPropagation();
        event.preventDefault();

        this.isDraggingNode = true;
        this.isPanning = false;

        const nodeEl = event.currentTarget;
        this.movingNodeId = nodeEl.dataset.id;

        const rect = nodeEl.getBoundingClientRect();
        this.offsetX = event.clientX - rect.left;
        this.offsetY = event.clientY - rect.top;

        document.addEventListener('mousemove', this.moveNode);
        document.addEventListener('mouseup', this.stopMove);
    }


    moveNode = (event) => {
        if (!this.movingNodeId) return;
        const canvas = this.template.querySelector('.canvas').getBoundingClientRect();

        const x = event.clientX - canvas.left - this.offsetX;
        const y = event.clientY - canvas.top - this.offsetY;

        this.nodes = this.nodes.map(node => {
            if (node.id == this.movingNodeId) {
                return {
                    ...node,
                    x,
                    y,
                    style: `left:${x}px; top:${y}px;`
                };
            }
            return node;
        });
    };

    stopMove = () => {
        this.movingNodeId = null;
        this.isDraggingNode = false;

        document.removeEventListener('mousemove', this.moveNode);
        document.removeEventListener('mouseup', this.stopMove);
    };

    get svgLines() {
        const allLines = [];

        this.relations.forEach(rel => {
            const fromNode = this.nodes.find(n => n.label === rel.from);
            const toNode = this.nodes.find(n => n.label === rel.to);
            if (!fromNode || !toNode) return;

            let color = '#1e88e5';
            switch (rel.type) {
                case 'parent': color = '#1e88e5'; break;
                case 'publish': color = '#43a047'; break;
                case 'subscribe': color = '#f4511e'; break;
                case 'uses': color = '#9e9e9e'; break;
                case 'sibling': color = '#ffb300'; break;
            }

            const x1 = fromNode.x + 70;
            const y1 = fromNode.y + 30;
            const x2 = toNode.x + 70;
            const y2 = toNode.y + 30;

            // Main line
            allLines.push({
                key: `${fromNode.label}_${toNode.label}_line`,
                x1, y1, x2, y2,
                color,
                width: 2
            });

            // Arrowhead calculation
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const arrowLength = 15; // increased for better visibility
            const arrowAngle = Math.PI / 6; // 30 degrees

            // Arrowhead at end
            allLines.push({
                key: `${fromNode.label}_${toNode.label}_arrow1`,
                x1: x2,
                y1: y2,
                x2: x2 - arrowLength * Math.cos(angle - arrowAngle),
                y2: y2 - arrowLength * Math.sin(angle - arrowAngle),
                color,
                width: 2
            });
            allLines.push({
                key: `${fromNode.label}_${toNode.label}_arrow2`,
                x1: x2,
                y1: y2,
                x2: x2 - arrowLength * Math.cos(angle + arrowAngle),
                y2: y2 - arrowLength * Math.sin(angle + arrowAngle),
                color,
                width: 2
            });

            // For sibling (bidirectional), add arrow at start
            if (rel.type === 'sibling') {
                const revAngle = angle + Math.PI;
                allLines.push({
                    key: `${fromNode.label}_${toNode.label}_arrow_rev1`,
                    x1: x1,
                    y1: y1,
                    x2: x1 - arrowLength * Math.cos(revAngle - arrowAngle),
                    y2: y1 - arrowLength * Math.sin(revAngle - arrowAngle),
                    color,
                    width: 2
                });
                allLines.push({
                    key: `${fromNode.label}_${toNode.label}_arrow_rev2`,
                    x1: x1,
                    y1: y1,
                    x2: x1 - arrowLength * Math.cos(revAngle + arrowAngle),
                    y2: y1 - arrowLength * Math.sin(revAngle + arrowAngle),
                    color,
                    width: 2
                });
            }
        });

        return allLines;
    }

    getLineClass(type) {
        switch (type) {
            case 'publish':
                return 'line-publish';
            case 'subscribe':
                return 'line-subscribe';
            case 'uses':
                return 'line-uses';
            default:
                return 'line-parent';
        }
    }

    scale = 1;
    isPanning = false;
    startX = 0;
    startY = 0;

    get worldStyle() {
        return `
        transform: translate(${this.offsetX}px, ${this.offsetY}px)
                   scale(${this.scale});
        `;
    }
    startPan(event) {
        // 🔥 Shadow-DOM safe check
        const path = event.composedPath();

        const clickedOnNode = path.some(el =>
            el?.classList?.contains('canvas-object')
        );

        if (clickedOnNode) {
            return; // 🚫 NEVER start pan when clicking a node
        }

        this.isPanning = true;
        this.startX = event.clientX - this.offsetX;
        this.startY = event.clientY - this.offsetY;
    }


    panMove(event) {
        if (!this.isPanning || this.isDraggingNode) return;

        this.offsetX = event.clientX - this.startX;
        this.offsetY = event.clientY - this.startY;
    }


    endPan() {
        this.isPanning = false;
    }

    zoomAtCenter(delta) {
        const canvas = this.template.querySelector('.canvas');
        const rect = canvas.getBoundingClientRect();

        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const prevScale = this.scale;
        const nextScale = Math.min(1.6, Math.max(0.6, this.scale + delta));

        // World coords before zoom
        const worldX = (centerX - this.offsetX) / prevScale;
        const worldY = (centerY - this.offsetY) / prevScale;

        // Update scale
        this.scale = nextScale;

        // Recalculate offset to keep center fixed
        this.offsetX = centerX - worldX * nextScale;
        this.offsetY = centerY - worldY * nextScale;
    }

    increase() {
        this.zoomAtCenter(0.2);
    }

    decrease() {
        this.zoomAtCenter(-0.2);
    }
}