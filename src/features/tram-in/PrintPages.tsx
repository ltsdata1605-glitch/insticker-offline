import React from 'react';
import type { TramInPreviewImage } from '../../../electron/contract';

/** Một tờ giấy với các ảnh đặt đúng vị trí như bản in */
export const PrintPage: React.FC<{ paper: readonly [number, number]; border: boolean; images: readonly TramInPreviewImage[]; className?: string }> = ({ paper, border, images, className = '' }) => (
    <div data-testid="to-in" className={`relative overflow-hidden bg-white ${className}`} style={{ aspectRatio: `${paper[0]} / ${paper[1]}` }}>
        {images.map((image, i) => (
            <img
                key={i}
                src={image.src}
                alt=""
                loading="lazy"
                draggable={false}
                className={`absolute max-w-none ${border ? 'outline outline-1 outline-slate-300' : ''}`}
                style={{
                    left: `${image.left}%`,
                    top: `${image.top}%`,
                    width: `${image.width}%`,
                    height: `${image.height}%`,
                    transform: `translate(-50%, -50%)${image.rotated ? ' rotate(-90deg)' : ''}`,
                }}
            />
        ))}
    </div>
);
