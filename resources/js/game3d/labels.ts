import {
    CanvasTexture,
    LinearFilter,
    Sprite,
    SpriteMaterial,
    SRGBColorSpace,
} from 'three';

/** Texturi desenate pe canvas: numere, bannere, etichete cu nume. */

function makeCanvas(
    width: number,
    height: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error('Canvas 2D indisponibil');
    }

    return [canvas, context];
}

function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;

    return texture;
}

const FONT = '"Instrument Sans", system-ui, "Segoe UI", sans-serif';

/** Număr mare, alb cu contur, pentru pietre. */
export function numberTexture(text: string): CanvasTexture {
    const [canvas, ctx] = makeCanvas(128, 128);
    ctx.font = `900 ${text.length > 1 ? 78 : 92}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.strokeText(text, 64, 70);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 64, 70);

    return toTexture(canvas);
}

/** Banner cu text (START / FINISH). */
export function bannerTexture(
    text: string,
    background: string,
    color: string,
): CanvasTexture {
    const [canvas, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 128);
    ctx.font = `900 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 70);

    return toTexture(canvas);
}

/** Tablă de șah (steagul de finish). */
export function checkerTexture(cells = 8, size = 256): CanvasTexture {
    const [canvas, ctx] = makeCanvas(size, size);
    const step = size / cells;

    for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
            ctx.fillStyle = (x + y) % 2 === 0 ? '#111827' : '#ffffff';
            ctx.fillRect(x * step, y * step, step, step);
        }
    }

    return toTexture(canvas);
}

function contrast(hex: string): string {
    const v = hex.replace('#', '');
    const lin = (c: number) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const r = lin(parseInt(v.slice(0, 2), 16) / 255);
    const g = lin(parseInt(v.slice(2, 4), 16) / 255);
    const b = lin(parseInt(v.slice(4, 6), 16) / 255);

    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111827' : '#ffffff';
}

function roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

/** Eticheta cu numele echipei, care plutește deasupra piesei. */
export function nameTag(name: string, color: string): Sprite {
    const label = name.length > 16 ? `${name.slice(0, 15)}…` : name;
    const [measure, measureCtx] = makeCanvas(8, 8);
    measureCtx.font = `800 60px ${FONT}`;
    const textWidth = Math.ceil(measureCtx.measureText(label).width);
    measure.width = 0;

    const width = Math.max(140, textWidth + 64);
    const height = 104;
    const [canvas, ctx] = makeCanvas(width, height);

    roundRect(ctx, 5, 5, width - 10, height - 10, 40);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.font = `800 60px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = contrast(color);
    ctx.fillText(label, width / 2, height / 2 + 4);

    const material = new SpriteMaterial({
        map: toTexture(canvas),
        transparent: true,
        depthTest: false,
        depthWrite: false,
    });
    const sprite = new Sprite(material);
    const worldHeight = 1.05;
    sprite.scale.set((width / height) * worldHeight, worldHeight, 1);
    sprite.renderOrder = 10;

    return sprite;
}
