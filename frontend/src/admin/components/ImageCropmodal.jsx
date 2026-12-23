import { useEffect, useRef, useState } from 'react';
import { X, Check } from 'lucide-react';
import './ImageCropModal.css';

const TARGET_W = 800;
const TARGET_H = 1000;

function ImageCropModal({ file, onCancel, onConfirm }) {
    const canvasRef = useRef(null);
    const imgRef = useRef(null);

    const [zoom, setZoom] = useState(1);
    const [offsetX, setOffsetX] = useState(0);
    const [offsetY, setOffsetY] = useState(0);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        if (!file) return;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            imgRef.current = img;
            setReady(true);
        };
        img.src = url;
        return () => URL.revokeObjectURL(url);
    }, [file]);

    useEffect(() => {
        if (!ready || !imgRef.current || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const img = imgRef.current;

        ctx.fillStyle = '#FFF9F0';
        ctx.fillRect(0, 0, TARGET_W, TARGET_H);

        const baseScale = Math.max(TARGET_W / img.width, TARGET_H / img.height);
        const scale = baseScale * zoom;
        const drawW = img.width * scale;
        const drawH = img.height * scale;

        const x = (TARGET_W - drawW) / 2 + offsetX;
        const y = (TARGET_H - drawH) / 2 + offsetY;

        ctx.drawImage(img, x, y, drawW, drawH);
    }, [ready, zoom, offsetX, offsetY]);

    const handleSave = () => {
        if (!canvasRef.current) return;
        canvasRef.current.toBlob(
            (blob) => {
                if (!blob) return;
                const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
                const croppedFile = new File([blob], cleanName, { type: 'image/jpeg' });
                onConfirm(croppedFile);
            },
            'image/jpeg',
            0.88
        );
    };

    return (
        <div className="crop-modal-backdrop">
            <div className="crop-modal">
                <div className="crop-modal-head">
                    <h3>Crop &amp; Resize Image (800 × 1000)</h3>
                    <button type="button" onClick={onCancel}><X size={18} /></button>
                </div>

                <div className="crop-preview-wrap">
                    <canvas ref={canvasRef} width={TARGET_W} height={TARGET_H} />
                </div>

                <div className="crop-controls">
                    <label>
                        Zoom ({zoom.toFixed(2)}x)
                        <input
                            type="range"
                            min="1"
                            max="2.5"
                            step="0.05"
                            value={zoom}
                            onChange={(e) => setZoom(parseFloat(e.target.value))}
                        />
                    </label>
                    <label>
                        Horizontal ({offsetX}px)
                        <input
                            type="range"
                            min="-300"
                            max="300"
                            step="5"
                            value={offsetX}
                            onChange={(e) => setOffsetX(parseInt(e.target.value, 10))}
                        />
                    </label>
                    <label>
                        Vertical ({offsetY}px)
                        <input
                            type="range"
                            min="-300"
                            max="300"
                            step="5"
                            value={offsetY}
                            onChange={(e) => setOffsetY(parseInt(e.target.value, 10))}
                        />
                    </label>
                </div>

                <div className="crop-modal-actions">
                    <button type="button" className="crop-cancel-btn" onClick={onCancel}>
                        Cancel
                    </button>
                    <button type="button" className="crop-save-btn" onClick={handleSave}>
                        <Check size={15} /> Apply &amp; Queue Image
                    </button>
                </div>
            </div>
        </div>
    );
}

export default ImageCropModal;