import { LightningElement, api } from 'lwc';

export default class MiniMap extends LightningElement {
    @api nodes = [];
    @api offsetX = 0;
    @api offsetY = 0;
    @api scale = 1;
    @api canvasWidth = 0;
    @api canvasHeight = 0;

    isDraggingViewport = false;
    
    // Mini map dimensions
    miniMapWidth = 200;
    miniMapHeight = 150;
    padding = 10;

    get miniMapNodes() {
        if (!this.nodes || this.nodes.length === 0) return [];

        const bounds = this.calculateBounds();
        if (!bounds) return [];

        const { minX, minY, maxX, maxY, worldWidth, worldHeight } = bounds;
        
        // Calculate scale to fit all nodes in minimap
        const scaleX = (this.miniMapWidth - 2 * this.padding) / worldWidth;
        const scaleY = (this.miniMapHeight - 2 * this.padding) / worldHeight;
        const miniScale = Math.min(scaleX, scaleY, 0.1); // Max scale of 0.1

        return this.nodes.map(node => {
            const x = (node.x - minX) * miniScale + this.padding;
            const y = (node.y - minY) * miniScale + this.padding;
            const width = 200 * miniScale; // Node width
            const height = 120 * miniScale; // Approximate node height

            return {
                id: node.id,
                style: `left: ${x}px; top: ${y}px; width: ${width}px; height: ${height}px;`,
                label: node.label
            };
        });
    }

    get viewportStyle() {
        if (!this.nodes || this.nodes.length === 0) return 'display: none;';

        const bounds = this.calculateBounds();
        if (!bounds) return 'display: none;';

        const { minX, minY, worldWidth, worldHeight } = bounds;
        
        // Calculate scale
        const scaleX = (this.miniMapWidth - 2 * this.padding) / worldWidth;
        const scaleY = (this.miniMapHeight - 2 * this.padding) / worldHeight;
        const miniScale = Math.min(scaleX, scaleY, 0.1);

        // Calculate viewport position and size in minimap coordinates
        const viewportWorldX = -this.offsetX / this.scale;
        const viewportWorldY = -this.offsetY / this.scale;
        const viewportWorldWidth = this.canvasWidth / this.scale;
        const viewportWorldHeight = this.canvasHeight / this.scale;

        const x = (viewportWorldX - minX) * miniScale + this.padding;
        const y = (viewportWorldY - minY) * miniScale + this.padding;
        const width = viewportWorldWidth * miniScale;
        const height = viewportWorldHeight * miniScale;

        return `left: ${x}px; top: ${y}px; width: ${width}px; height: ${height}px;`;
    }

    calculateBounds() {
        if (!this.nodes || this.nodes.length === 0) return null;

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        this.nodes.forEach(node => {
            minX = Math.min(minX, node.x);
            minY = Math.min(minY, node.y);
            maxX = Math.max(maxX, node.x + 200); // Node width
            maxY = Math.max(maxY, node.y + 120); // Approximate node height
        });

        // Add padding around nodes
        const extraPadding = 100;
        minX -= extraPadding;
        minY -= extraPadding;
        maxX += extraPadding;
        maxY += extraPadding;

        const worldWidth = maxX - minX;
        const worldHeight = maxY - minY;

        return { minX, minY, maxX, maxY, worldWidth, worldHeight };
    }

    handleViewportMouseDown(event) {
        event.preventDefault();
        event.stopPropagation();
        this.isDraggingViewport = true;
        
        document.addEventListener('mousemove', this.handleViewportMove);
        document.addEventListener('mouseup', this.handleViewportMouseUp);
    }

    handleViewportMove = (event) => {
        if (!this.isDraggingViewport) return;

        const bounds = this.calculateBounds();
        if (!bounds) return;

        const { minX, minY, worldWidth, worldHeight } = bounds;
        
        const scaleX = (this.miniMapWidth - 2 * this.padding) / worldWidth;
        const scaleY = (this.miniMapHeight - 2 * this.padding) / worldHeight;
        const miniScale = Math.min(scaleX, scaleY, 0.1);

        const miniMapRect = this.template.querySelector('.minimap-container').getBoundingClientRect();
        
        const miniMapX = event.clientX - miniMapRect.left;
        const miniMapY = event.clientY - miniMapRect.top;

        // Convert minimap coordinates to world coordinates
        const worldX = (miniMapX - this.padding) / miniScale + minX;
        const worldY = (miniMapY - this.padding) / miniScale + minY;

        // Dispatch event to parent to update pan
        this.dispatchEvent(new CustomEvent('viewportmove', {
            detail: {
                worldX,
                worldY
            }
        }));
    }

    handleViewportMouseUp = () => {
        this.isDraggingViewport = false;
        document.removeEventListener('mousemove', this.handleViewportMove);
        document.removeEventListener('mouseup', this.handleViewportMouseUp);
    }

    handleMiniMapClick(event) {
        // Only handle clicks directly on the minimap, not on viewport
        if (event.target.classList.contains('minimap-viewport')) return;

        const bounds = this.calculateBounds();
        if (!bounds) return;

        const { minX, minY, worldWidth, worldHeight } = bounds;
        
        const scaleX = (this.miniMapWidth - 2 * this.padding) / worldWidth;
        const scaleY = (this.miniMapHeight - 2 * this.padding) / worldHeight;
        const miniScale = Math.min(scaleX, scaleY, 0.1);

        const miniMapRect = event.currentTarget.getBoundingClientRect();
        
        const miniMapX = event.clientX - miniMapRect.left;
        const miniMapY = event.clientY - miniMapRect.top;

        // Convert to world coordinates
        const worldX = (miniMapX - this.padding) / miniScale + minX;
        const worldY = (miniMapY - this.padding) / miniScale + minY;

        // Dispatch event to center viewport at this position
        this.dispatchEvent(new CustomEvent('minimapclick', {
            detail: {
                worldX,
                worldY
            }
        }));
    }
}