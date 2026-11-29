import type { Element, Stats } from './species';

export type ItemCat = 'dan' | 'phu' | 'qua' | 'cuon' | 'ruong' | 'trung' | 'vat';
export type Effect =
  | { t: 'healTeam'; v: number } | { t: 'healHero'; v: number } | { t: 'revive'; v: number } | { t: 'buff'; v: number }
  | { t: 'shield'; v: number } | { t: 'cleanse' } | { t: 'cdReset' } | { t: 'xp'; v: number } | { t: 'iv'; v: number }
  | { t: 'nature' } | { t: 'passive' } | { t: 'speed'; v: number } | { t: 'home' } | { t: 'gold'; v: number }
  | { t: 'chest'; tier: 1 | 2 | 3 | 4 } | { t: 'egg'; el: Element | 'any'; tier: 1 | 2 | 3 } | { t: 'catch'; m: number; el?: Element }
  | { t: 'lure'; v: number } | { t: 'sanct'; v: number } | { t: 'none' };
export interface ItemDef { id: string; name: string; cat: ItemCat; rarity: 1 | 2 | 3 | 4 | 5; desc: string; price: number; fx: Effect; icon: string }

export const RARITY_NAME = ['', 'Phàm', 'Linh', 'Huyền', 'Địa', 'Thiên'] as const;
export const RARITY_COLOR = ['', '#d8d2c0', '#7dffa0', '#6fc8ff', '#c98aff', '#ffcf4a'] as const;
export const CAT_NAME: Record<ItemCat, string> = { dan: 'Đan Dược', phu: 'Bùa Chú', qua: 'Linh Quả', cuon: 'Quyển Trục', ruong: 'Bảo Rương', trung: 'Linh Noãn', vat: 'Tạp Vật' };

const I = (id: string, name: string, cat: ItemCat, rarity: ItemDef['rarity'], price: number, desc: string, fx: Effect, icon: string): ItemDef => ({ id, name, cat, rarity, price, desc, fx, icon });

/** `icon` = search query on assets.scode.pw sprite atlas (resolved by scripts/fetch-icons.mjs into public/items/<id>.png). */
export const ITEMS: ItemDef[] = [
  // Bùa thu phục
  I('phu', 'Bùa Thu Phục', 'phu', 1, 12, 'Bùa cơ bản, tỉ lệ bắt ×1', { t: 'catch', m: 1 }, 'scroll'),
  I('phuCao', 'Cao Cấp Phù', 'phu', 2, 90, 'Tỉ lệ bắt ×1.8', { t: 'catch', m: 1.8 }, 'glowing scroll'),
  I('phuThan', 'Thần Phù', 'phu', 4, 320, 'Tỉ lệ bắt ×3.5, tăng tiềm năng', { t: 'catch', m: 3.5 }, 'golden scroll'),
  I('phuMoc', 'Thanh Mộc Phù', 'phu', 2, 110, 'Bắt thú hệ Mộc ×2.6', { t: 'catch', m: 2.6, el: 'Mộc' }, 'leaf charm'),
  I('phuThuy', 'Huyền Thủy Phù', 'phu', 2, 110, 'Bắt thú hệ Thủy ×2.6', { t: 'catch', m: 2.6, el: 'Thủy' }, 'water'),
  I('phuHoa', 'Xích Hỏa Phù', 'phu', 2, 120, 'Bắt thú hệ Hỏa ×2.6', { t: 'catch', m: 2.6, el: 'Hỏa' }, 'flame'),
  I('phuLoi', 'Tử Lôi Phù', 'phu', 2, 120, 'Bắt thú hệ Lôi ×2.6', { t: 'catch', m: 2.6, el: 'Lôi' }, 'lightning'),
  I('phuDoc', 'U Độc Phù', 'phu', 2, 110, 'Bắt thú hệ Độc ×2.6', { t: 'catch', m: 2.6, el: 'Độc' }, 'poison'),
  I('phuPhong', 'Thanh Phong Phù', 'phu', 2, 110, 'Bắt thú hệ Phong ×2.6', { t: 'catch', m: 2.6, el: 'Phong' }, 'feather charm'),
  I('phuThach', 'Kim Thạch Phù', 'phu', 2, 120, 'Bắt thú hệ Kim/Thổ ×2.6', { t: 'catch', m: 2.6, el: 'Thổ' }, 'stone rune'),
  I('phuQuang', 'Quang Minh Phù', 'phu', 3, 160, 'Bắt thú hệ Quang ×2.8', { t: 'catch', m: 2.8, el: 'Quang' }, 'sun'),
  // Linh quả
  I('qua', 'Linh Quả', 'qua', 1, 24, 'Hồi 50% máu cả đội (phím H)', { t: 'healTeam', v: 0.5 }, 'red apple'),
  I('dao', 'Bàn Đào', 'qua', 3, 120, 'Hồi 100% máu cả đội', { t: 'healTeam', v: 1 }, 'giant peach'),
  I('nho', 'Tử Ngọc Bồ Đào', 'qua', 2, 50, 'Hồi 70% máu Ngự Thú Sư', { t: 'healHero', v: 0.7 }, 'grapes'),
  I('nam', 'Linh Chi', 'qua', 2, 80, 'Hồi 30% máu và giải mọi độc', { t: 'cleanse' }, 'red mushroom'),
  I('mat', 'Bách Hoa Mật', 'qua', 2, 70, 'Tăng 25% công cả đội 45 giây', { t: 'buff', v: 45 }, 'honey jar'),
  I('tra', 'Vân Vụ Trà', 'qua', 1, 40, 'Tăng tốc chạy 40% trong 60 giây', { t: 'speed', v: 60 }, 'tea cup'),
  I('banh', 'Nguyệt Bính', 'qua', 1, 30, 'Hồi 35% máu cả đội', { t: 'healTeam', v: 0.35 }, 'mooncake'),
  // Đan dược
  I('danHoi', 'Hồi Xuân Đan', 'dan', 2, 90, 'Hồi 80% máu cả đội', { t: 'healTeam', v: 0.8 }, 'red pill'),
  I('danSinh', 'Hoàn Hồn Đan', 'dan', 3, 180, 'Hồi sinh linh thú kiệt sức với 60% máu', { t: 'revive', v: 0.6 }, 'elixir'),
  I('danHo', 'Kim Cang Đan', 'dan', 3, 150, 'Khiên 40% máu cho cả đội', { t: 'shield', v: 0.4 }, 'shield'),
  I('danLuc', 'Cuồng Lực Đan', 'dan', 2, 110, 'Tăng 25% công cả đội 90 giây', { t: 'buff', v: 90 }, 'red potion'),
  I('danNgo', 'Ngộ Đạo Đan', 'dan', 3, 160, 'Hồi chiêu toàn bộ kỹ năng linh thú', { t: 'cdReset' }, 'blue potion'),
  I('danKinh', 'Tụ Linh Đan', 'dan', 2, 120, 'Linh thú xuất chiến nhận 300 kinh nghiệm', { t: 'xp', v: 300 }, 'green potion'),
  I('danKinh2', 'Thiên Nguyên Đan', 'dan', 4, 520, 'Linh thú xuất chiến nhận 1500 kinh nghiệm', { t: 'xp', v: 1500 }, 'purple potion'),
  I('danTuy', 'Tẩy Tủy Đan', 'dan', 4, 600, 'Tăng tiềm năng ngẫu nhiên cho linh thú xuất chiến', { t: 'iv', v: 3 }, 'crystal potion'),
  I('danTinh', 'Hóa Tính Đan', 'dan', 3, 280, 'Đổi tính cách linh thú chiến đầu tiên', { t: 'nature' }, 'pink potion'),
  I('danThien', 'Thiên Phú Đan', 'dan', 4, 420, 'Đổi thiên phú linh thú chiến đầu tiên', { t: 'passive' }, 'potion'),
  // Quyển trục
  I('cuonVe', 'Hồi Thành Quyển', 'cuon', 1, 60, 'Dịch chuyển về Vân Lâm Thành', { t: 'home' }, 'blue scroll'),
  I('cuonHuong', 'Dẫn Thú Hương', 'cuon', 2, 140, 'Thu hút linh thú quý hiếm trong 120 giây', { t: 'lure', v: 120 }, 'candle'),
  I('cuonVien', 'Phong Thủy Đồ', 'cuon', 3, 200, 'Linh Thú Viên sản xuất ngay 2 giờ tài nguyên', { t: 'sanct', v: 2 }, 'map scroll'),
  // Bảo rương & túi vàng
  I('tuiVang', 'Túi Linh Thạch', 'ruong', 1, 0, 'Mở nhận 60–180 vàng', { t: 'gold', v: 120 }, 'coin pouch'),
  I('ruongGo', 'Mộc Bảo Rương', 'ruong', 1, 150, 'Rương gỗ: đan dược, bùa, linh quả', { t: 'chest', tier: 1 }, 'wooden chest'),
  I('ruongDong', 'Đồng Bảo Rương', 'ruong', 2, 380, 'Rương đồng: vật phẩm Linh–Huyền, có trang bị', { t: 'chest', tier: 2 }, 'locked treasure chest'),
  I('ruongNgoc', 'Ngọc Bảo Rương', 'ruong', 4, 900, 'Rương ngọc: vật phẩm Huyền–Địa, trang bị quý', { t: 'chest', tier: 3 }, 'jade chest'),
  I('ruongThien', 'Thiên Cơ Bảo Hạp', 'ruong', 5, 0, 'Bảo hạp của trùm: chắc chắn có trang bị Địa/Thiên', { t: 'chest', tier: 4 }, 'golden chest'),
  // Linh noãn
  I('trungMoc', 'Thanh Mộc Noãn', 'trung', 2, 300, 'Trứng hệ Mộc', { t: 'egg', el: 'Mộc', tier: 2 }, 'crystal egg'),
  I('trungThuy', 'Bích Thủy Noãn', 'trung', 2, 300, 'Trứng hệ Thủy', { t: 'egg', el: 'Thủy', tier: 2 }, 'griffin egg'),
  I('trungHoa', 'Xích Hỏa Noãn', 'trung', 3, 380, 'Trứng hệ Hỏa', { t: 'egg', el: 'Hỏa', tier: 2 }, 'glowing dragon egg'),
  I('trungLoi', 'Tử Lôi Noãn', 'trung', 3, 380, 'Trứng hệ Lôi', { t: 'egg', el: 'Lôi', tier: 2 }, 'wobbling dragon egg'),
  I('trungThan', 'Thần Thú Noãn', 'trung', 5, 1800, 'Trứng thần thú, chắc chắn hiếm', { t: 'egg', el: 'any', tier: 3 }, 'golden egg'),
  // Tạp vật (bán lấy vàng)
  I('vayRong', 'Long Lân', 'vat', 3, 0, 'Vảy rồng quý — bán 120 vàng', { t: 'none' }, 'dragon scale'),
  I('longVu', 'Phượng Vũ', 'vat', 3, 0, 'Lông phượng — bán 110 vàng', { t: 'none' }, 'red feather'),
  I('nanhSoi', 'Lang Nha', 'vat', 1, 0, 'Nanh sói — bán 20 vàng', { t: 'none' }, 'fang'),
  I('tinhThe', 'Tử Tinh Thể', 'vat', 2, 0, 'Pha lê tím — bán 45 vàng', { t: 'none' }, 'purple crystal'),
  I('docNang', 'Độc Nang', 'vat', 1, 0, 'Túi độc — bán 18 vàng', { t: 'none' }, 'slime'),
  I('hoaTam', 'Hỏa Tâm Thạch', 'vat', 3, 0, 'Đá tim lửa — bán 130 vàng', { t: 'none' }, 'ruby'),
  I('ngocTruc', 'Ngọc Trúc', 'vat', 2, 0, 'Đốt trúc ngọc — bán 40 vàng', { t: 'none' }, 'bamboo'),
];
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const SELL_PRICE = (d: ItemDef): number => d.price > 0 ? Math.round(d.price * 0.35) : ({ vayRong: 120, longVu: 110, nanhSoi: 20, tinhThe: 45, docNang: 18, hoaTam: 130, ngocTruc: 40, tuiVang: 20, ruongThien: 600 } as Record<string, number>)[d.id] ?? 10;

/* ---------- Linh khí: equipment for beasts ---------- */
export type GearSlot = 'chuong' | 'phu' | 'trao' | 'hoan';
export interface Gear { uid: string; slot: GearSlot; rarity: 1 | 2 | 3 | 4 | 5; name: string; bonus: Partial<Stats>; lvl: number }
export const GEAR_BASE: Record<GearSlot, { name: string[]; main: keyof Stats; sub: (keyof Stats)[]; icon: string }> = {
  chuong: { name: ['Linh Đang', 'Thanh Âm Linh', 'Vạn Hồn Chuông'], main: 'crit', sub: ['atk', 'spd'], icon: 'golden bell' },
  phu: { name: ['Hộ Thân Phù', 'Bình An Ngọc Bội', 'Huyền Vũ Giáp'], main: 'def', sub: ['hp', 'def'], icon: 'glowing gem pendant' },
  trao: { name: ['Thiết Trảo Sáo', 'Liệt Diễm Trảo', 'Thiên Lang Nha'], main: 'atk', sub: ['crit', 'atk'], icon: 'claw' },
  hoan: { name: ['Phong Hoàn', 'Truy Vân Cước Hoàn', 'Thần Hành Kim Hoàn'], main: 'spd', sub: ['hp', 'spd'], icon: 'braided ring' },
};
export const GEAR_PREFIX = ['', 'Thô', 'Tinh Luyện', 'Huyền Thiết', 'Địa Linh', 'Thiên Cơ'];
const MAIN: Record<keyof Stats, number> = { hp: 40, atk: 6, def: 5, spd: 0.35, crit: 0.035 };
export function rollGear(rarity: Gear['rarity'], lvl: number, rnd = Math.random, slot?: GearSlot): Gear {
  const slots = Object.keys(GEAR_BASE) as GearSlot[];
  const s = slot ?? slots[Math.floor(rnd() * slots.length)];
  const base = GEAR_BASE[s];
  const k = (0.6 + rarity * 0.55) * (1 + lvl * 0.03);
  const bonus: Partial<Stats> = {};
  const add = (st: keyof Stats, m: number) => { const v = MAIN[st] * k * m * (0.85 + rnd() * 0.3); bonus[st] = (bonus[st] ?? 0) + (st === 'crit' || st === 'spd' ? Math.round(v * 1000) / 1000 : Math.round(v)); };
  add(base.main, 1);
  for (let i = 0; i < Math.min(2, rarity - 1); i++) add(base.sub[Math.floor(rnd() * base.sub.length)], 0.5);
  if (rarity >= 4) add((['hp', 'atk', 'def'] as const)[Math.floor(rnd() * 3)], 0.4);
  const name = `${GEAR_PREFIX[rarity]} ${base.name[Math.min(2, Math.floor((rarity - 1) / 2))]}`;
  return { uid: Math.random().toString(36).slice(2, 10), slot: s, rarity, name, bonus, lvl };
}
export const STAT_NAME: Record<keyof Stats, string> = { hp: 'Máu', atk: 'Công', def: 'Thủ', spd: 'Tốc', crit: 'Bạo' };
export function bonusText(b: Partial<Stats>): string {
  return (Object.keys(b) as (keyof Stats)[]).map((k) => `+${k === 'crit' ? Math.round((b[k] ?? 0) * 100) + '%' : k === 'spd' ? (b[k] ?? 0).toFixed(2) : b[k]} ${STAT_NAME[k]}`).join(' · ');
}
