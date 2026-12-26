/** Self-contained browser evaluator: dimensions and pointer coordinates are CSS pixels. */
export function measureUiControls({ ids, expectedMap, widthTarget, heightTarget }) {
    const runtime = window.GM.runtime;
    const canvas = runtime.scene.game.canvas;
    const canvasRect = canvas.getBoundingClientRect();
    // Camera/world transforms use the backing size. The facade keeps gameSize
    // in CSS units while baseSize includes render resolution.
    const baseSize = runtime.scene.scale.baseSize;
    const sx = canvasRect.width / baseSize.width;
    const sy = canvasRect.height / baseSize.height;
    const camera = runtime.scene.cameras.main;
    const origin = camera.getWorldPoint(0, 0);
    const axisX = camera.getWorldPoint(1, 0);
    const axisY = camera.getWorldPoint(0, 1);
    const a = axisX.x - origin.x, b = axisX.y - origin.y;
    const c = axisY.x - origin.x, d = axisY.y - origin.y;
    const determinant = a * d - b * c;
    const clip = {
        left: Math.max(0, canvasRect.left, canvasRect.left + camera.x * sx),
        top: Math.max(0, canvasRect.top, canvasRect.top + camera.y * sy),
        right: Math.min(innerWidth, canvasRect.right, canvasRect.left + (camera.x + camera.width) * sx),
        bottom: Math.min(innerHeight, canvasRect.bottom, canvasRect.top + (camera.y + camera.height) * sy)
    };
    let domVisible = true, unsupported = false;
    for (let node = canvas; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        domVisible &&= style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
        const transform = new DOMMatrixReadOnly(style.transform);
        unsupported ||= !transform.is2D || Math.abs(transform.b) > 1e-7 || Math.abs(transform.c) > 1e-7;
        const rect = node.getBoundingClientRect();
        if (node !== canvas && /(hidden|clip|auto|scroll)/.test(style.overflowX)) {
            clip.left = Math.max(clip.left, rect.left + node.clientLeft);
            clip.right = Math.min(clip.right, rect.left + node.clientLeft + node.clientWidth);
        }
        if (node !== canvas && /(hidden|clip|auto|scroll)/.test(style.overflowY)) {
            clip.top = Math.max(clip.top, rect.top + node.clientTop);
            clip.bottom = Math.min(clip.bottom, rect.top + node.clientTop + node.clientHeight);
        }
    }
    return ids.map((id) => {
        const button = runtime.state.uiButtons.get(id);
        if (!button) return null;
        const zone = button.hitZone;
        const hit = zone?.input?.hitArea;
        let visible = domVisible, supported = !unsupported && Boolean(hit && determinant);
        for (let node = zone; node; node = node.parentContainer) {
            visible &&= node.visible !== false && node.alpha !== 0 && !(node.cameraFilter & camera.id);
            // Arbitrary masks and non-rectangular callbacks need a dedicated proof.
            supported &&= !node.mask;
        }
        supported &&= hit?.type === 5; // Phaser.Geom.RECTANGLE
        const matrix = zone?.getWorldTransformMatrix();
        const corners = supported ? [[hit.x, hit.y], [hit.right, hit.y], [hit.right, hit.bottom], [hit.x, hit.bottom]].map(([x, y]) => {
            const world = matrix.transformPoint(x - zone.displayOriginX, y - zone.displayOriginY);
            const wx = world.x - camera.scrollX * zone.scrollFactorX + camera.scrollX - origin.x;
            const wy = world.y - camera.scrollY * zone.scrollFactorY + camera.scrollY - origin.y;
            return { x: canvasRect.left + (d * wx - c * wy) / determinant * sx,
                y: canvasRect.top + (a * wy - b * wx) / determinant * sy };
        }) : [];
        const left = Math.min(...corners.map(p => p.x)), right = Math.max(...corners.map(p => p.x));
        const top = Math.min(...corners.map(p => p.y)), bottom = Math.max(...corners.map(p => p.y));
        const cssWidth = supported ? right - left : 0, cssHeight = supported ? bottom - top : 0;
        const effectiveWidth = Math.max(0, Math.min(right, clip.right) - Math.max(left, clip.left));
        const effectiveHeight = Math.max(0, Math.min(bottom, clip.bottom) - Math.max(top, clip.top));
        const contained = supported && corners.every(p => p.x >= clip.left - .01 && p.x <= clip.right + .01 && p.y >= clip.top - .01 && p.y <= clip.bottom + .01);
        const edgeWidth = supported ? Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y) : 0;
        const edgeHeight = supported ? Math.hypot(corners[3].x - corners[0].x, corners[3].y - corners[0].y) : 0;
        const text = String(button.label?.text || "");
        const expected = expectedMap[id];
        return { id, visible, supported, contained, corners, cssWidth, cssHeight,
            logicalWidth: button.width, logicalHeight: button.height,
            width: cssWidth, height: cssHeight, effectiveWidth, effectiveHeight,
            clickX: supported ? (left + right) / 2 : 0, clickY: supported ? (top + bottom) / 2 : 0,
            x: button.x, y: button.y, text,
            roomX1: button.x - button.width / 2, roomY1: button.y - button.height / 2,
            roomX2: button.x + button.width / 2, roomY2: button.y + button.height / 2,
            roomWidth: runtime.roomWidth, roomHeight: runtime.roomHeight,
            isStable: Boolean(visible && contained && Math.min(effectiveWidth, edgeWidth) + .01 >= widthTarget &&
                Math.min(effectiveHeight, edgeHeight) + .01 >= heightTarget && (!expected || expected === text)) };
    });
}
