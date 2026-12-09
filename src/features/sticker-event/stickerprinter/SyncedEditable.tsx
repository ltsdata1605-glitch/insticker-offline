import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';

type SyncedEditableProps = Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> & {
    /** Chữ hiện tại của ô (không có thẻ). */
    text?: string;
    /** Nội dung HTML của ô (dùng khi ô có màu/cỡ riêng, ví dụ phần trăm giảm). */
    html?: string;
};

/**
 * Ô sửa trực tiếp trên tem.
 *
 * Không để React giữ node con bên trong ô này. Thanh định dạng và trình duyệt tự bọc/tách chữ
 * trong ô, nên node React đang giữ không còn là con nữa. Khi React cập nhật chữ sẽ gọi
 * removeChild lên node đó và app báo "Đã xảy ra lỗi tại MainContent".
 * Thay vào đó, ô tự đặt chữ vào DOM và chỉ đặt lại khi ô không được focus.
 */
export const SyncedEditable = forwardRef<HTMLDivElement, SyncedEditableProps>(function SyncedEditable(
    { text, html, ...rest },
    forwardedRef,
) {
    const ref = useRef<HTMLDivElement>(null);
    const appliedRef = useRef<string | null>(null);
    useImperativeHandle(forwardedRef, () => ref.current as HTMLDivElement);

    // Chỉ đặt lại chữ khi giá trị nguồn đổi, để chữ người dùng vừa gõ (chưa lưu) không bị ghi đè khi render lại.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || document.activeElement === el) return;
        const next = html !== undefined ? `h:${html}` : `t:${text ?? ''}`;
        if (appliedRef.current === next) return;
        if (html !== undefined) el.innerHTML = html;
        else el.innerText = text ?? '';
        appliedRef.current = next;
    }, [text, html]);

    return <div ref={ref} contentEditable suppressContentEditableWarning {...rest} />;
});
