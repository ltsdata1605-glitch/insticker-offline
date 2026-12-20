import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSetting, saveSetting } from '../services/dbService';
import { DEFAULT_PRINT_SETTINGS, STICKER_STYLES, restorePrintSettings } from '../services/printService';
import type { PrintSettings } from '../services/printService';

/** Người in của tab Sticker, riêng với tab Event. Có trong file sao lưu. */
export const STICKER_TAG_EMPLOYEE_KEY = 'stickerTagEmployeeName';
/** Kiểu tem của tab Sticker, riêng với tab Event. Chưa chọn lần nào thì là Kiểu hiện đại. Có trong file sao lưu. */
export const STICKER_TAG_STYLE_KEY = 'stickerTagStyle';
/** Tiêu đề và dòng phụ của kiểu Giá sốc cuối tuần ở tab Sticker. Có trong file sao lưu. */
export const STICKER_TAG_TITLE_KEY = 'stickerTagTitle';
export const STICKER_TAG_SUBTITLE_KEY = 'stickerTagSubtitle';
export const DEFAULT_STICKER_TAG_STYLE: PrintSettings['stickerStyle'] = 'modern';

const tagStyleOf = (value: unknown): PrintSettings['stickerStyle'] =>
    STICKER_STYLES.some((style) => style.id === value) ? value as PrintSettings['stickerStyle'] : DEFAULT_STICKER_TAG_STYLE;

/**
 * Cài đặt tem của tab Sticker: phông và bố cục lần in trước lưu chung khoá printSettings với tab Event; kiểu tem lưu riêng.
 * Người in nhập ngay ở tab Sticker, không lấy từ tab Event; để trống thì tem không in tên.
 */
export function useTagPrintSettings(active: boolean) {
    const [saved, setSaved] = useState<PrintSettings>(DEFAULT_PRINT_SETTINGS);
    const [employeeName, setEmployeeNameState] = useState('');
    const [tagStyle, setTagStyle] = useState<PrintSettings['stickerStyle']>(DEFAULT_STICKER_TAG_STYLE);
    // Chưa nhập lần nào thì để undefined: tem dùng tiêu đề, dòng phụ mặc định
    const [title, setTitleState] = useState<string | undefined>(undefined);
    const [subtitle, setSubtitleState] = useState<string | undefined>(undefined);
    const textChosen = useRef({ title: false, subtitle: false });
    // Cài đặt đọc từ ổ đĩa về sau khi người dùng đã chọn (máy chậm) không được ghi đè lựa chọn vừa chọn
    const chosen = useRef<Partial<PrintSettings>>({});
    const styleChosen = useRef(false);

    useEffect(() => {
        if (!active) return;
        let alive = true;
        Promise.all([
            getSetting<Partial<PrintSettings>>('printSettings').catch(() => null),
            getSetting<string>(STICKER_TAG_EMPLOYEE_KEY).catch(() => null),
            getSetting<string>(STICKER_TAG_STYLE_KEY).catch(() => null),
            getSetting<string>(STICKER_TAG_TITLE_KEY).catch(() => null),
            getSetting<string>(STICKER_TAG_SUBTITLE_KEY).catch(() => null),
        ]).then(([settings, name, style, savedTitle, savedSubtitle]) => {
            if (!alive) return;
            setSaved({ ...restorePrintSettings(settings), ...chosen.current });
            if (!styleChosen.current) setTagStyle(tagStyleOf(style));
            setEmployeeNameState(typeof name === 'string' ? name : '');
            if (!textChosen.current.title && typeof savedTitle === 'string') setTitleState(savedTitle);
            if (!textChosen.current.subtitle && typeof savedSubtitle === 'string') setSubtitleState(savedSubtitle);
        });
        return () => { alive = false; };
    }, [active]);

    const update = useCallback((patch: Partial<PrintSettings>) => {
        chosen.current = { ...chosen.current, ...patch };
        setSaved((current) => {
            const next = { ...current, ...patch };
            saveSetting('printSettings', next).catch(() => {});
            return next;
        });
    }, []);

    // Ô Người in của tab này quyết định có in tên hay không, nên luôn bật tên dù tab Event đang tắt; tem luôn có ngày giờ in.
    // Không ghi vào cài đặt chung.
    const settings = useMemo(() => ({
        ...saved, stickerStyle: tagStyle, showEmployeeName: true, showPrintTime: true, stickerTitle: title, stickerSubtitle: subtitle,
    }), [saved, tagStyle, title, subtitle]);

    const setEmployeeName = useCallback((name: string) => {
        setEmployeeNameState(name);
        saveSetting(STICKER_TAG_EMPLOYEE_KEY, name.trim()).catch(() => {});
    }, []);

    const setTitle = useCallback((value: string) => {
        textChosen.current.title = true;
        setTitleState(value);
        saveSetting(STICKER_TAG_TITLE_KEY, value).catch(() => {});
    }, []);
    const setSubtitle = useCallback((value: string) => {
        textChosen.current.subtitle = true;
        setSubtitleState(value);
        saveSetting(STICKER_TAG_SUBTITLE_KEY, value).catch(() => {});
    }, []);

    return {
        settings,
        employeeName,
        setEmployeeName,
        setTitle,
        setSubtitle,
        setStickerStyle: useCallback((stickerStyle: PrintSettings['stickerStyle']) => {
            styleChosen.current = true;
            setTagStyle(stickerStyle);
            saveSetting(STICKER_TAG_STYLE_KEY, stickerStyle).catch(() => {});
        }, []),
        /** Bố cục vừa chọn khi in: khung xem trước hiện tem theo bố cục này. */
        setTagsPerPage: useCallback((tagsPerPage: PrintSettings['tagsPerPage']) => update({ tagsPerPage }), [update]),
    };
}
