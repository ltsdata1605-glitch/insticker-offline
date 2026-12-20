/**
 * Các kiểu tem Giá to, Phiếu giảm giá và Giá sốc cuối tuần, vẽ trên khung cố định 800 x 540 rồi thu phóng cho vừa tem như kiểu hiện đại, nên cùng
 * một bố cục dùng được cho 1 đến 24 tem mỗi trang và máy in bill.
 *
 * In trắng đen nên không dùng nền đen hay mảng tô lớn (tốn mực): chỉ chữ đen, đường viền và nét gạch trên nền trắng.
 */
export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 540;

export type CanvasTagStyle = 'big' | 'coupon' | 'weekend' | 'octagon';

/** Khung vẽ của từng kiểu: kiểu Giảm sốc dùng ảnh khung bát giác vuông nên vẽ trên khung 540 x 540. */
export const canvasSizeOf = (style: CanvasTagStyle, tag?: { widthMm: number; heightMm: number }): { width: number; height: number } => {
    if (style === 'octagon') return { width: 540, height: 540 };
    // Giá sốc cuối tuần: khung cao theo đúng tỉ lệ ô tem để tem lấp kín ô, không chừa khoảng trắng (máy in bill giữ khung gốc)
    if (style === 'weekend' && tag && tag.widthMm > 0 && tag.heightMm > 0) {
        return { width: CANVAS_WIDTH, height: Math.round(Math.min(760, Math.max(400, (CANVAS_WIDTH * tag.heightMm) / tag.widthMm))) };
    }
    return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
};

/** Tiêu đề, dòng phụ mặc định của kiểu Giá sốc cuối tuần khi người dùng chưa nhập. */
export const DEFAULT_WEEKEND_TITLE = 'GIÁ SỐC CUỐI TUẦN';
export const DEFAULT_WEEKEND_SUBTITLE = 'DUY NHẤT T6-T7-CN';

export interface CanvasTagData {
    /** Tên sản phẩm, đã escape. */
    name: string;
    /** Dòng khuyến mãi đã escape, rỗng nếu không in. */
    promotion: string;
    /** Giá gốc; 0 khi không có hoặc không cao hơn giá mới (không in giá gốc). */
    originalPrice: number;
    finalPrice: number;
    /** Giá gõ kèm đơn vị (đã escape, VD "5,49 Triệu"): in đúng chữ này thay cho số tự định dạng. */
    originalLabel?: string;
    finalLabel?: string;
    discountPercent: number;
    /** Tên người in (và thưởng nếu bật), đã escape. */
    employeeInfo: string;
    timestamp: string;
    qrCodeUrl: string;
    /** Tỉ lệ thu phóng khung 800 x 540 cho vừa tem. */
    scale: number;
    /** Máy in bill: tem cao theo nội dung, phải đặt chiều cao bằng khung đã thu nhỏ. */
    isBill: boolean;
    /** Khung vẽ đã tính theo ô tem (canvasSizeOf). Không có thì dùng khung gốc của kiểu. */
    canvas?: { width: number; height: number };
    /** Kiểu Giá sốc cuối tuần: tiêu đề và dòng phụ người dùng nhập (đã escape, rỗng là dùng mặc định). */
    title?: string;
    subtitle?: string;
    /** Mã sản phẩm (đã escape) để in mã vạch, và ảnh mã vạch dựng sẵn. */
    code?: string;
    barcodeUrl?: string;
    /** Ngày in dd/mm/yyyy. */
    printDate?: string;
}

const money = (value: number) => new Intl.NumberFormat('vi-VN').format(value);

/** "3.490.000" thành "3.490" và ".000đ" để phần nghìn đồng in nhỏ. */
const splitPrice = (value: number): { big: string; small: string } => {
    const text = money(value);
    const lastDot = text.lastIndexOf('.');
    return lastDot === -1 ? { big: text, small: 'đ' } : { big: text.slice(0, lastDot), small: `${text.slice(lastDot)}đ` };
};

/** Bề rộng ước tính theo em của chữ số đậm (phông hẹp Oswald): đủ để chọn cỡ chữ không tràn. */
const widthEm = (text: string): number =>
    Array.from(text).reduce((sum, ch) => sum + (/\d/.test(ch) ? 0.56 : ch === '.' || ch === ',' ? 0.26 : ch === '%' ? 0.8 : 0.6), 0);

const fitPx = (text: string, widthPx: number, maxPx: number, minPx = 12): number =>
    Math.max(minPx, Math.min(maxPx, Math.floor((widthPx / Math.max(widthEm(text), 0.1)) * 0.94)));

/** Cỡ giá mới: phần nghìn nhỏ bằng `smallRatio` phần chính, cả hai vừa bề rộng cho trước. */
const fitPricePx = (big: string, small: string, widthPx: number, maxPx: number, smallRatio: number): number =>
    Math.max(24, Math.min(maxPx, Math.floor((widthPx / (widthEm(big) + widthEm(small) * smallRatio + 0.1)) * 0.94)));

/** Cỡ chữ cho đoạn chữ in hoa đậm tối đa 2 dòng, giãn dòng 1,2, trong khung rộng x cao cho trước. */
const twoLinePx = (text: string, widthPx: number, heightPx: number, maxPx: number, minPx = 18): number => {
    const length = Math.max(text.length, 1);
    const byWidth = Math.floor((widthPx * 2) / (length * 0.56));
    return Math.max(minPx, Math.min(maxPx, byWidth, Math.floor(heightPx / 2.45)));
};

const priceHtml = (value: number, bigPx: number, smallRatio: number): string => {
    const { big, small } = splitPrice(value);
    return `<span class="ct-price">`
        + `<span class="ct-price-big modern-primary-font" style="font-size:${bigPx}px">${big}</span>`
        + `<span class="ct-price-small modern-primary-font" style="font-size:${Math.round(bigPx * smallRatio)}px">${small}</span>`
        + `</span>`;
};

/** Giá gốc gạch ngang. */
const oldPriceHtml = (value: number, widthPx: number, maxPx: number): string =>
    `<span class="ct-old modern-primary-font" style="font-size:${fitPx(`${money(value)}đ`, widthPx, maxPx)}px">${money(value)}đ</span>`;

const promoHtml = (promotion: string, widthPx: number, heightPx: number, maxPx: number): string =>
    `<p class="ct-promo modern-primary-font" style="font-size:${twoLinePx(promotion, widthPx, heightPx, maxPx, 14)}px">${promotion}</p>`;

const nameHtml = (name: string, widthPx: number, heightPx: number, maxPx: number): string =>
    `<h1 class="ct-name" style="font-size:${twoLinePx(name, widthPx, heightPx, maxPx)}px">${name}</h1>`;

/** Góc chân tem: mã QR cao gần bằng chân tem cho dễ quét, tên người in và giờ in xếp bên trái QR. */
const infoBlock = (data: CanvasTagData): string => `
    <div class="ct-info">
        <div class="ct-meta-col">
            ${data.employeeInfo ? `<p class="ct-meta">${data.employeeInfo}</p>` : ''}
            <p class="ct-meta ct-time">${data.timestamp}</p>
        </div>
        ${data.qrCodeUrl ? `<img alt="QR" class="ct-qr" src="${data.qrCodeUrl}"/>` : ''}
    </div>`;

const wrap = (style: CanvasTagStyle, data: CanvasTagData, inner: string): string => {
    const size = data.canvas ?? canvasSizeOf(style);
    const height = data.isBill ? ` style="height:${Math.ceil(size.height * data.scale) + 8}px;min-height:0"` : '';
    return `
    <div class="price-tag canvas-tag style-${style}"${height}>
        <div class="ct-wrapper" style="width:${size.width}px;height:${size.height}px;transform:scale(${data.scale});">
            ${inner}
        </div>
    </div>`;
};

const percentBadge = (data: CanvasTagData, widthPx: number, maxPx: number, fallback: string): string => data.discountPercent > 0
    ? `<span class="ct-badge-label">GIẢM</span><span class="ct-badge-value modern-primary-font" style="font-size:${fitPx(`${data.discountPercent}%`, widthPx, maxPx)}px">${data.discountPercent}%</span>`
    : `<span class="ct-badge-value modern-primary-font" style="font-size:${Math.round(maxPx * 0.62)}px">${fallback}</span>`;

/** Giá to: giá mới chiếm gần hết tem, tên và giá gốc gọn ở hàng trên. */
const bigTag = (data: CanvasTagData): string => {
    const hasOriginal = data.originalPrice > 0;
    const { big, small } = splitPrice(data.finalPrice);
    return wrap('big', data, `
        <div class="ct-tag ctg">
            <div class="ctg-top">
                <div class="ct-center ct-left ctg-name">${nameHtml(data.name, hasOriginal ? 470 : 720, 88, 40)}</div>
                ${hasOriginal ? `
                <div class="ct-stack ct-stack-center ctg-old">
                    ${oldPriceHtml(data.originalPrice, 220, 44)}
                    ${data.discountPercent > 0 ? `<span class="ct-pill ct-pill-sm modern-primary-font">GIẢM ${data.discountPercent}%</span>` : ''}
                </div>` : ''}
            </div>
            <div class="ct-center ctg-price">${priceHtml(data.finalPrice, fitPricePx(big, small, 740, 300, 0.3), 0.3)}</div>
            <div class="ct-foot ctg-foot">${promoHtml(data.promotion, 620, 70, 30)}${infoBlock(data)}</div>
        </div>`);
};

/** Phiếu giảm giá: viền nét đứt có kéo cắt, cuống phiếu ghi % giảm, thân phiếu ghi tên và giá. */
const couponTag = (data: CanvasTagData): string => {
    const hasOriginal = data.originalPrice > 0;
    const { big, small } = splitPrice(data.finalPrice);
    return wrap('coupon', data, `
        <div class="ct-tag ctp">
            <span class="ctp-scissors" aria-hidden="true">✂</span>
            <div class="ctp-stub">
                ${percentBadge(data, 150, 96, 'GIÁ<br/>TỐT')}
                ${hasOriginal ? `<span class="ct-label ctp-stub-label">GIÁ GỐC</span>${oldPriceHtml(data.originalPrice, 160, 34)}` : `<span class="ct-label ctp-stub-label">HÔM NAY</span>`}
            </div>
            <div class="ctp-main">
                <div class="ct-center ct-left ctp-name">${nameHtml(data.name, 520, 104, 44)}</div>
                <div class="ct-stack ctp-price"><span class="ct-label">GIÁ ƯU ĐÃI</span>${priceHtml(data.finalPrice, fitPricePx(big, small, 520, 196, 0.32), 0.32)}</div>
                <div class="ct-foot ctp-foot">${promoHtml(data.promotion, 400, 70, 28)}${infoBlock(data)}</div>
            </div>
        </div>`);
};


/** Hộp quà mở nắp có thẻ SALE, chữ trắng trên nền đen, vẽ bằng SVG cho nét in sắc. */
const GIFT_SVG = `<svg class="ctw-gift-svg" viewBox="0 0 130 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="130" height="150" fill="#000"/>
    <rect x="16" y="86" width="31" height="58" fill="#fff"/>
    <rect x="51" y="86" width="31" height="58" fill="#fff"/>
    <path d="M47 86 24 114l9-1 2 9 14-34zm4 0 23 28-9-1-2 9-14-34z" fill="#000"/>
    <g transform="rotate(-28 46 70)">
        <rect x="6" y="60" width="38" height="18" fill="#fff"/>
        <rect x="48" y="60" width="38" height="18" fill="#fff"/>
        <g fill="none" stroke="#fff" stroke-width="5">
            <ellipse cx="35" cy="48" rx="11" ry="7" transform="rotate(-25 35 48)"/>
            <ellipse cx="57" cy="48" rx="11" ry="7" transform="rotate(25 57 48)"/>
        </g>
        <rect x="42" y="52" width="8" height="8" fill="#fff"/>
    </g>
    <g fill="#fff"><path d="m70 64 2 5 5 .4-4 3 1.4 5-4.4-3-4.4 3 1.4-5-4-3 5-.4z"/><circle cx="62" cy="76" r="2.4"/><path d="m82 74 3 3-3 3-3-3z"/><path d="m74 82 2.5 2.5-2.5 2.5-2.5-2.5z"/></g>
    <g transform="rotate(38 106 32)"><path d="M95 22h22v22H95l-7-11z" fill="#fff"/><circle cx="93" cy="33" r="2" fill="#000"/><text x="107" y="36" font-size="8" font-weight="700" font-family="Oswald, sans-serif" text-anchor="middle" fill="#000">SALE</text></g>
    <g transform="rotate(-18 108 66)"><path d="M96 56h24v20H96l-7-10z" fill="#fff"/><circle cx="94" cy="66" r="2" fill="#000"/><circle cx="109" cy="66" r="6" fill="none" stroke="#000" stroke-width="1.5"/><text x="109" y="69.5" font-size="9" font-weight="700" font-family="Oswald, sans-serif" text-anchor="middle" fill="#000">$</text></g>
    <g transform="rotate(62 104 106)"><path d="M93 96h22v20H93l-7-10z" fill="#fff"/><circle cx="91" cy="106" r="2" fill="#000"/><text x="105" y="109" font-size="8" font-weight="700" font-family="Oswald, sans-serif" text-anchor="middle" fill="#000">SALE</text></g>
</svg>`;

/** Bề rộng ước tính theo em của chữ in hoa phông UTM Colossalis. */
const titleEm = (text: string): number =>
    Array.from(text).reduce((sum, ch) => sum + (ch === ' ' ? 0.28 : /[-.,:]/.test(ch) ? 0.34 : 0.6), 0) || 0.1;

const plainMoney = (value: number) => money(value);

/**
 * Tiêu đề: từ 3 chữ trở lên thì tách làm hai như mẫu (nửa đầu nhỏ, có dòng phụ nền đen bên dưới; nửa sau to). Gõ dấu | để tự
 * chọn chỗ tách. Ít chữ hơn thì một dòng to, dòng phụ nằm dưới.
 */
const weekendTitleHtml = (rawTitle: string, rawSubtitle: string): string => {
    const title = rawTitle.trim() || DEFAULT_WEEKEND_TITLE;
    const subtitle = rawSubtitle.trim();
    const width = 600;
    let first = '';
    let second = title;
    if (title.includes('|')) {
        [first, second] = [title.slice(0, title.indexOf('|')).trim(), title.slice(title.indexOf('|') + 1).replace(/\|/g, ' ').trim()];
    } else {
        const words = title.split(/\s+/);
        if (words.length >= 3) {
            const cut = Math.floor(words.length / 2);
            first = words.slice(0, cut).join(' ');
            second = words.slice(cut).join(' ');
        }
    }
    const sub = (fontPx: number, widthPx: number) => subtitle
        ? `<span class="ctw-sub" data-edit="subtitle" style="font-size:${Math.max(10, Math.min(fontPx, Math.floor(((widthPx - 16) / titleEm(subtitle)) * 0.96)))}px">${subtitle}</span>`
        : '';
    if (!first || !second) {
        const text = first || second;
        const px = Math.max(24, Math.min(subtitle ? 72 : 88, Math.floor((width / titleEm(text)) * 0.96)));
        const textWidth = Math.min(width, titleEm(text) * px);
        return `<div class="ctw-title-col"><span class="ctw-t2" style="font-size:${px}px">${text}</span>${sub(Math.round(px * 0.4), Math.max(textWidth, 300))}</div>`;
    }
    // Nửa sau to gấp 1,8 nửa đầu. Dòng phụ cao khoảng nửa chữ nửa đầu và được rộng hơn nửa đầu, nên cột trái rộng bằng
    // phần rộng hơn trong hai dòng; cả hàng và khe 20px vừa bề ngang.
    const ratio = 1.8;
    const subRatio = 0.46;
    const leftEm = Math.max(titleEm(first), subtitle ? titleEm(subtitle) * subRatio + 0.3 : 0);
    const basePx = Math.max(14, Math.min(50, Math.floor(((width - 20) / (leftEm + titleEm(second) * ratio)) * 0.96)));
    const secondPx = Math.min(90, Math.round(basePx * ratio));
    // Nửa đầu ngắn hơn dòng phụ (như "SALE") thì phóng to cho rộng bằng dòng phụ, tới 70% cỡ nửa sau
    const leftWidth = leftEm * basePx;
    const firstPx = Math.max(basePx, Math.min(Math.round(secondPx * 0.7), Math.floor((leftWidth / titleEm(first)) * 0.97)));
    return `<div class="ctw-title-col ctw-first"><span class="ctw-t1" style="font-size:${firstPx}px">${first}</span>${sub(Math.round(basePx * subRatio), leftWidth)}</div>`
        + `<span class="ctw-t2" style="font-size:${secondPx}px">${second}</span>`;
};

/** Giá sốc cuối tuần: đầu tem hộp quà và tiêu đề, giữa là giá gốc gạch ngang và giá mới thật to, chân tem hai ô khuyến mãi và mã vạch. */
const weekendTag = (data: CanvasTagData): string => {
    const hasOriginal = data.originalPrice > 0;
    const finalText = data.finalLabel || plainMoney(data.finalPrice);
    const finalPx = fitPx(finalText, 700, hasOriginal ? 172 : 210, 40);
    const oldText = hasOriginal ? data.originalLabel || plainMoney(data.originalPrice) : '';
    const leftText = data.promotion || data.name;
    const meta = [data.employeeInfo, data.timestamp].filter(Boolean).join(' · ');
    return wrap('weekend', data, `
        <div class="ct-tag ctw">
            <div class="ctw-head">
                <div class="ctw-gift">${GIFT_SVG}</div>
                <div class="ctw-title" data-edit="title">${weekendTitleHtml(data.title ?? '', data.subtitle ?? '')}</div>
            </div>
            <div class="ctw-body">
                ${hasOriginal ? `<div class="ctw-old-row" data-edit="old"><span class="ctw-old ctw-num" style="font-size:${fitPx(oldText, 520, 92, 24)}px">${oldText}</span></div>` : ''}
                <span class="ctw-new ctw-num" data-edit="new" style="font-size:${finalPx}px">${finalText}</span>
                <p class="ctw-meta">${meta}</p>
            </div>
            <div class="ctw-foot">
                <div class="ctw-box ctw-promo" data-edit="${data.promotion ? 'promotion' : 'name'}"><p class="ctw-promo-text ctw-num" style="font-size:${twoLinePx(leftText, 900, 50, 26, 12)}px">${leftText}</p></div>
                <div class="ctw-box ctw-code" data-edit="code">${data.code && data.barcodeUrl
                    ? `<img alt="" class="ctw-barcode" src="${data.barcodeUrl}"/><span class="ctw-code-text">${data.code}</span>`
                    : `<span class="ctw-date ctw-num">NGÀY IN: ${data.printDate ?? ''}</span>`}</div>
            </div>
        </div>`);
};

/**
 * Giảm sốc: nền là ảnh khung bát giác (có sẵn chữ GIẢM SỐC và ô chữ nhật), khung 540 x 540. Tên sản phẩm dưới tiêu đề, giá
 * gốc gạch ngang, giá giảm thật to, mã vạch trong ô chữ nhật, khuyến mãi (2 dòng) dưới ô. Vị trí đo theo ảnh khung 2001 px.
 */
/** Tên ngắn in một dòng to (tới 30px, phông hẹp Oswald); tên dài quá thì xuống 2 dòng chữ nhỏ hơn. */
const octagonName = (name: string): { px: number; oneLine: boolean } => {
    const oneLinePx = Math.floor(320 / (Math.max(name.length, 1) * 0.56));
    return oneLinePx >= 16 ? { px: Math.min(30, oneLinePx), oneLine: true } : { px: twoLinePx(name, 640, 44, 18, 11), oneLine: false };
};

const octagonTag = (data: CanvasTagData): string => {
    const hasOriginal = data.originalPrice > 0;
    // Không gõ đơn vị thì tự thêm "đ"
    const finalText = data.finalLabel || `${money(data.finalPrice)}đ`;
    const oldText = hasOriginal ? data.originalLabel || `${money(data.originalPrice)}đ` : '';
    const meta = [data.employeeInfo, data.timestamp].filter(Boolean).join(' · ');
    const name = octagonName(data.name);
    return wrap('octagon', data, `
        <div class="ct-tag cto">
            <img alt="" class="cto-frame" src="/frame/stickerlucgiac.png"/>
            <div class="cto-name" data-edit="name"><span${name.oneLine ? ' class="cto-one"' : ''} style="font-size:${name.px}px">${data.name}</span></div>
            ${hasOriginal ? `<div class="cto-old" data-edit="old"><span style="font-size:${fitPx(oldText, 330, 66, 16)}px">${oldText}</span></div>` : ''}
            <div class="cto-new${hasOriginal ? '' : ' cto-new-only'}" data-edit="new"><span style="font-size:${fitPx(finalText, 410, hasOriginal ? 100 : 150, 20)}px">${finalText}</span></div>
            <div class="cto-code" data-edit="code">${data.code && data.barcodeUrl
                ? `<img alt="" class="cto-barcode" src="${data.barcodeUrl}"/>`
                : `<span class="cto-code-text">${data.code ?? ''}</span>`}</div>
            <div class="cto-promo" data-edit="promotion"><p style="font-size:${twoLinePx(data.promotion, 460, 56, 22, 10)}px">${data.promotion}</p></div>
            <p class="cto-meta">${meta}</p>
        </div>`);
};

const GENERATORS: Record<CanvasTagStyle, (data: CanvasTagData) => string> = {
    big: bigTag,
    coupon: couponTag,
    weekend: weekendTag,
    octagon: octagonTag,
};

export const isCanvasTagStyle = (style: string): style is CanvasTagStyle => style in GENERATORS;

export const generateCanvasTagHTML = (style: CanvasTagStyle, data: CanvasTagData): string => GENERATORS[style](data);

/** CSS của các kiểu, gộp vào CSS bản in. Không có nền đen hay mảng tô lớn. */
export const canvasTagCss = (): string => `
    .price-tag.canvas-tag {
        /* Tem tự có viền thiết kế: không chừa lề trong ô tem (bố cục 1 tem/trang có lề 20px phải bỏ) */
        padding: 0 !important;
        display: flex !important;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }
    .ct-wrapper { flex-shrink: 0; transform-origin: center center; color: #000; }
    .ct-wrapper * { box-sizing: border-box; margin: 0; }
    .ct-tag { width: 800px; height: 540px; background: #fff; display: flex; flex-direction: column; position: relative; }
    .ct-center { display: flex; align-items: center; justify-content: center; min-width: 0; }
    .ct-left { justify-content: flex-start; }
    .ct-stack { display: flex; flex-direction: column; justify-content: center; line-height: 1; gap: 4px; }
    .ct-stack-center { align-items: center; }
    .ct-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-weight: 900; text-transform: uppercase; line-height: 1.2; text-align: center; }
    .ct-left .ct-name { text-align: left; }
    .ct-label { font-size: 22px; font-weight: 900; letter-spacing: 0.08em; line-height: 1.15; }
    .ct-label-wide { width: 100%; text-align: center; font-size: 36px; }
    .ct-old { font-weight: 700; line-height: 1.05; text-decoration: line-through; text-decoration-thickness: 0.09em; text-decoration-color: #000; white-space: nowrap; }
    .ct-pill { border: 5px solid #000; border-radius: 999px; padding: 4px 20px; font-size: 52px; font-weight: 900; line-height: 1; white-space: nowrap; }
    .ct-pill-sm { border-width: 4px; padding: 2px 14px; font-size: 30px; }
    .ct-price { display: inline-flex; align-items: baseline; gap: 8px; white-space: nowrap; }
    .ct-price-big { font-weight: 900; line-height: 1; letter-spacing: -0.02em; }
    .ct-price-small { font-weight: 900; line-height: 1; }
    .ct-promo { flex: 1; min-width: 0; padding: 0 16px; font-weight: 700; text-transform: uppercase; line-height: 1.25; text-align: center; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .ct-foot { display: flex; align-items: center; flex-shrink: 0; }
    .ct-info { height: 100%; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 3px 4px 3px 10px; overflow: hidden; flex-shrink: 0; }
    .ct-meta-col { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; max-width: 96px; min-width: 0; }
    .ct-qr { width: 70px; height: 70px; object-fit: contain; display: block; flex-shrink: 0; }
    .ct-meta { font-size: 11px; line-height: 1.15; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-weight: 700; }
    .ct-time { font-weight: 400; opacity: 0.75; }
    .ct-badge-label { font-size: 30px; font-weight: 900; letter-spacing: 0.12em; line-height: 1; }
    .ct-badge-value { font-weight: 900; line-height: 0.95; text-align: center; }

    /* Giá to */
    .ctg { border: 4px solid #000; }
    .ctg-top { height: 100px; display: flex; border-bottom: 3px solid #000; flex-shrink: 0; }
    .ctg-name { flex: 1; padding: 0 22px; }
    .ctg-old { width: 270px; border-left: 3px solid #000; gap: 6px; }
    .ctg-price { flex: 1; min-height: 0; overflow: hidden; }
    .ctg-foot { height: 76px; border-top: 3px solid #000; }
    .ctg-foot .ct-info { border-left: 3px solid #000; }
    .ctg-foot .ct-qr { width: 66px; height: 66px; }

    /* Phiếu giảm giá */
    .ctp { border: 5px dashed #000; border-radius: 26px; flex-direction: row; }
    .ctp-scissors { position: absolute; top: -20px; left: 46px; font-size: 32px; line-height: 1; background: #fff; padding: 0 6px; }
    .ctp-stub { width: 210px; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border-right: 4px dashed #000; position: relative; padding: 0 12px; }
    .ctp-stub::before, .ctp-stub::after { content: ''; position: absolute; right: -19px; width: 34px; height: 34px; border: 4px solid #000; border-radius: 999px; background: #fff; }
    .ctp-stub::before { top: -18px; }
    .ctp-stub::after { bottom: -18px; }
    .ctp-stub-label { margin-top: 10px; font-size: 20px; }
    .ctp-main { flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 14px 18px 4px 30px; }
    .ctp-name { height: 108px; flex-shrink: 0; }
    .ctp-price { flex: 1; min-height: 0; overflow: hidden; gap: 2px; }
    .ctp-foot { height: 82px; border-top: 3px dashed #000; margin-right: -18px; }
    /* Chừa góc bo của viền phiếu */
    .ctp-foot .ct-info { padding-right: 14px; }
    .ctp-foot .ct-qr { width: 72px; height: 72px; }
    .ctp-foot .ct-promo { padding-left: 0; text-align: left; }

    /* Giá sốc cuối tuần: theo mẫu của cửa hàng, có ô hộp quà nền đen */
    @font-face { font-family: 'UTM Colossalis'; src: url('/fonts/UTM Colossalis.ttf') format('truetype'); font-weight: 400; font-style: normal; }
    .ctw { border: 5px solid #000; height: 100%; }
    .ctw-num { font-family: 'Oswald', sans-serif; font-weight: 700; }
    .ctw-head { height: 150px; display: flex; flex-shrink: 0; border-bottom: 6px solid #000; }
    .ctw-gift { width: 128px; height: 100%; flex-shrink: 0; background: #000; }
    .ctw-gift-svg { display: block; width: 100%; height: 100%; }
    .ctw-title { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 20px; padding: 0 16px; overflow: hidden; }
    .ctw-title-col { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .ctw-first { align-items: stretch; }
    .ctw-t1, .ctw-t2, .ctw-sub { font-family: 'UTM Colossalis', sans-serif; font-weight: 400; line-height: 1.12; white-space: nowrap; text-align: center; }
    .ctw-t2 { padding-top: 0.12em; }
    .ctw-sub { display: block; background: #000; color: #fff; padding: 3px 8px 1px; line-height: 1.15; }
    .ctw-body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; overflow: hidden; padding-bottom: 6px; }
    .ctw-old-row { width: 620px; display: flex; justify-content: center; position: relative; }
    .ctw-old-row::after { content: ''; position: absolute; left: 0; right: 0; top: 52%; height: 7px; background: #000; }
    .ctw-old { line-height: 1.08; white-space: nowrap; }
    .ctw-new { line-height: 1; letter-spacing: -0.01em; white-space: nowrap; }
    .ctw-meta { position: absolute; right: 12px; bottom: 2px; font-size: 11px; line-height: 1.1; font-family: 'Roboto Condensed', sans-serif; font-weight: 700; opacity: 0.75; white-space: nowrap; }
    .ctw-foot { height: 74px; flex-shrink: 0; display: flex; gap: 14px; padding: 0 14px 14px; }
    .ctw-box { border: 4px solid #000; display: flex; align-items: center; justify-content: center; min-width: 0; overflow: hidden; }
    .ctw-promo { flex: 1.65; padding: 0 14px; }
    .ctw-promo-text { text-align: center; line-height: 1.12; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .ctw-code { flex: 1; flex-direction: column; gap: 1px; padding: 4px 10px 2px; }
    .ctw-barcode { display: block; width: 100%; height: 30px; }
    .ctw-code-text { font-size: 12px; line-height: 1; font-family: 'Roboto Condensed', sans-serif; font-weight: 700; letter-spacing: 0.08em; white-space: nowrap; }
    .ctw-date { font-size: 24px; line-height: 1; white-space: nowrap; }

    /* Giảm sốc: ảnh khung bát giác 540 x 540, các ô đặt tuyệt đối theo ảnh */
    .cto { width: 540px; height: 540px; background: #fff; }
    .cto-frame { position: absolute; inset: 0; width: 540px; height: 540px; display: block; }
    .cto > div, .cto > p { position: absolute; display: flex; align-items: center; justify-content: center; text-align: center; overflow: hidden; }
    .cto-name { left: 100px; width: 340px; top: 156px; height: 44px; }
    .cto-name span { font-family: 'Oswald', sans-serif; font-weight: 700; text-transform: uppercase; line-height: 1.05; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .cto-name .cto-one { white-space: nowrap; }
    .cto-old { left: 66px; width: 408px; top: 202px; height: 62px; }
    .cto-old span { font-family: 'Oswald', sans-serif; font-weight: 700; line-height: 1; white-space: nowrap; padding: 0 14px; position: relative; }
    .cto-old span::after { content: ''; position: absolute; left: -22px; right: -22px; top: 54%; height: 4px; background: #000; }
    .cto-new { left: 55px; width: 430px; top: 264px; height: 104px; }
    .cto-new-only { top: 204px; height: 164px; }
    .cto-new span { font-family: 'Oswald', sans-serif; font-weight: 700; line-height: 1; white-space: nowrap; }
    .cto-code { left: 106px; width: 328px; top: 380px; height: 30px; padding: 4px 10px; }
    .cto-barcode { display: block; width: 100%; height: 100%; }
    .cto-code-text { font-family: 'Roboto Condensed', sans-serif; font-weight: 700; font-size: 16px; letter-spacing: 0.08em; }
    .cto-promo { left: 140px; width: 260px; top: 418px; height: 60px; align-items: flex-start !important; }
    .cto-promo p { font-family: 'Oswald', sans-serif; font-weight: 700; text-transform: uppercase; line-height: 1.12; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .cto-meta { left: 195px; width: 150px; top: 481px; height: 10px; font-family: 'Roboto Condensed', sans-serif; font-weight: 700; font-size: 7px; line-height: 1; opacity: 0.7; white-space: nowrap; }

`;
