// Đọc XML Print Schema của Windows (PrintCapabilities, PrintTicket) để lấy các lựa chọn loại giấy, chất lượng của máy in.
// Main process không có DOMParser; XML này do Windows sinh ra, đúng khuôn, nên chỉ cần một bộ đọc nhỏ. Không phụ thuộc Electron để test được.

const PSF = 'http://schemas.microsoft.com/windows/2003/08/printing/printschemaframework';
export const PSK = 'http://schemas.microsoft.com/windows/2003/08/printing/printschemakeywords';

/** Tính năng chuẩn của Print Schema */
export type PrintFeature = 'PageMediaType' | 'PageOutputQuality';

export interface SchemaOption {
  /** Không gian tên của lựa chọn: PSK là tên chuẩn, còn lại là tên riêng của hãng */
  ns: string;
  name: string;
  label: string;
}

interface XmlNode {
  ns: string;
  local: string;
  attrs: Map<string, string>;
  children: XmlNode[];
  text: string;
  scope: ReadonlyMap<string, string>;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (value: string): string => value.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, code: string) => {
  if (code[0] !== '#') return ENTITIES[code] ?? whole;
  const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
});

const split = (qname: string): [string, string] => {
  const at = qname.indexOf(':');
  return at < 0 ? ['', qname] : [qname.slice(0, at), qname.slice(at + 1)];
};

const parseXml = (xml: string): XmlNode => {
  const root: XmlNode = { ns: '', local: '', attrs: new Map(), children: [], text: '', scope: new Map() };
  const stack = [root];
  for (const [, comment, close, open, rawAttrs, selfClose, text] of xml.matchAll(
    /(<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<![^>]*>)|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g,
  )) {
    const parent = stack[stack.length - 1];
    if (comment) continue;
    if (text) parent.text += decode(text);
    else if (close) {
      if (stack.length > 1) stack.pop();
    } else if (open) {
      const attrs = new Map([...(rawAttrs ?? '').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1], decode(m[2] ?? m[3] ?? '')]));
      const scope = new Map(parent.scope);
      for (const [name, value] of attrs) {
        if (name === 'xmlns') scope.set('', value);
        else if (name.startsWith('xmlns:')) scope.set(name.slice(6), value);
      }
      const [prefix, local] = split(open);
      const node: XmlNode = { ns: scope.get(prefix) ?? '', local, attrs, children: [], text: '', scope };
      parent.children.push(node);
      if (!selfClose) stack.push(node);
    }
  }
  return root;
};

/** Giá trị thuộc tính name, ví dụ "psk:Plain", theo không gian tên đang có hiệu lực ở thẻ đó */
const nameOf = (node: XmlNode): { ns: string; name: string } => {
  const [prefix, name] = split(node.attrs.get('name') ?? '');
  return { ns: node.scope.get(prefix) ?? '', name };
};

const find = (node: XmlNode, test: (node: XmlNode) => boolean): XmlNode | null => {
  for (const child of node.children) {
    const hit = test(child) ? child : find(child, test);
    if (hit) return hit;
  }
  return null;
};

const LABELS: Record<PrintFeature, Record<string, string>> = {
  PageMediaType: {
    Plain: 'Giấy thường', Photographic: 'Giấy ảnh', PhotographicGlossy: 'Giấy ảnh bóng', PhotographicHighGloss: 'Giấy ảnh bóng gương',
    PhotographicMatte: 'Giấy ảnh mờ', PhotographicSatin: 'Giấy ảnh lụa', PhotographicSemiGloss: 'Giấy ảnh bán bóng', CardStock: 'Giấy bìa',
    Label: 'Giấy nhãn', AutoSelect: 'Tự động',
  },
  PageOutputQuality: { Draft: 'Nháp', Normal: 'Thường', High: 'Cao', Photographic: 'Ảnh, cao nhất', Automatic: 'Tự động', Text: 'Chữ' },
};

/** Các lựa chọn của một tính năng. Với PrintTicket thì đó là lựa chọn đang dùng. */
export const readOptions = (xml: string, feature: PrintFeature): SchemaOption[] => {
  const node = find(parseXml(xml), (item) => {
    const { ns, name } = nameOf(item);
    return item.ns === PSF && item.local === 'Feature' && ns === PSK && name === feature;
  });
  return (node?.children ?? [])
    .filter((item) => item.local === 'Option' && item.attrs.has('name'))
    .map((item) => {
      const { ns, name } = nameOf(item);
      const display = item.children.find((child) => child.local === 'Property' && nameOf(child).name === 'DisplayName');
      const own = display?.children.map((child) => child.text).join('').trim() ?? '';
      return { ns, name, label: own || (ns === PSK && LABELS[feature][name]) || name };
    });
};

export const optionId = (option: Pick<SchemaOption, 'ns' | 'name'>): string => `${option.ns}|${option.name}`;

/** Lựa chọn chất lượng cao nhất theo tên chuẩn, để đặt sẵn lần đầu cho in ảnh */
export const bestQuality = (options: readonly SchemaOption[]): SchemaOption | null =>
  ['High', 'Photographic'].map((name) => options.find((option) => option.ns === PSK && option.name === name)).find(Boolean) ?? null;

const escape = (value: string): string => value.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** PrintTicket chỉ chứa các lựa chọn cần đổi, để Windows gộp vào cài đặt đang có */
export const buildTicket = (changes: readonly { feature: PrintFeature; option: Pick<SchemaOption, 'ns' | 'name'> }[]): string => {
  const spaces = changes.map(({ option }, i) => ` xmlns:n${i}="${escape(option.ns)}"`).join('');
  const features = changes.map(({ feature, option }, i) =>
    `<psf:Feature name="psk:${feature}"><psf:Option name="${option.ns === PSK ? 'psk' : `n${i}`}:${escape(option.name)}"/></psf:Feature>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><psf:PrintTicket xmlns:psf="${PSF}" xmlns:psk="${PSK}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" version="1"${spaces}>${features}</psf:PrintTicket>`;
};
