import type { SkillKind } from './species';

/** VFX sheet ids from assets.scode.pw pixelfx (bundled under public/vfx/). */
export interface SkillFx {
  /** Anticipation on the caster. */ cast?: string;
  /** Payload at the target point / each victim. */ hit?: string;
  /** Ground area effect at the impact centre. */ area?: string;
  /** Effect drawn on the caster (aura, nova). */ self?: string;
  /** Lingering status on victims. */ status?: string;
  /** World-size multiplier for hit/area sheets. */ scale?: number;
  /** Tint applied to the sheets (keeps the art, nudges the element colour). */ tint?: string;
}
export type StatusFx = 'poison' | 'slow' | 'stun' | 'burn';
export interface BeastSkill {
  id: string; name: string; kind: SkillKind; power: number; cd: number; radius: number; desc: string;
  unlock: number; fx: SkillFx; status?: StatusFx; hits?: number;
}

const K = (id: string, name: string, kind: SkillKind, unlock: number, power: number, cd: number, radius: number, desc: string, fx: SkillFx, extra: Partial<BeastSkill> = {}): BeastSkill =>
  ({ id, name, kind, unlock, power, cd, radius, desc, fx, ...extra });

export const UNLOCKS = [1, 4, 8, 12, 16, 20, 25, 30] as const;

export const SKILLS: Record<string, BeastSkill[]> = {
  linhho: [
    K('lh1', 'Hồ Hỏa Tam Vĩ', 'bolt', 1, 2.4, 6, 1.2, 'Ba quả cầu hồ hỏa lam bay theo mục tiêu', { cast: 'fire/spirit-flame', hit: 'explosions/plasma-explosion', scale: 0.6 }, { hits: 3 }),
    K('lh2', 'Phong Ảnh Bộ', 'dash', 8, 2.0, 7, 2.4, 'Hóa gió lướt xuyên kẻ địch, để lại vệt chém', { self: 'status/haste', hit: 'melee/double-slash', scale: 0.8 }),
    K('lh3', 'Mê Hồn Ảo Cảnh', 'vortex', 16, 1.6, 11, 4, 'Ảo cảnh hút kẻ địch vào giữa và làm choáng', { area: 'arcane/rune-circle', hit: 'explosions/implosion', status: 'status/confused' }, { status: 'stun' }),
    K('lh4', 'Cửu Vĩ Thiên Hồ', 'rain', 25, 3.4, 16, 5, 'Tuyệt kỹ: mưa sao băng hồ hỏa trút xuống cả vùng', { cast: 'arcane/magic-circle-cast', area: 'arcane/star-fall', hit: 'explosions/plasma-explosion', scale: 1.3 }, { hits: 9 }),
  ],
  truchung: [
    K('th1', 'Trúc Lâm Hộ Thể', 'shield', 1, 0.5, 10, 4, 'Khiên ngọc trúc bảo vệ cả đội', { self: 'nature/leaf-storm', status: 'holy/divine-shield' }),
    K('th2', 'Bá Vương Trảm', 'strike', 8, 2.4, 7, 2.4, 'Vung gánh trúc đập mạnh xuống mục tiêu', { hit: 'melee/heavy-cleave', area: 'impacts/ground-slam', scale: 1.1 }),
    K('th3', 'Thanh Trúc Lao', 'nova', 16, 1.8, 11, 4.5, 'Măng trúc đâm lên trói chân kẻ địch xung quanh', { area: 'nature/thorns', hit: 'nature/root-snare', status: 'status/slowed' }, { status: 'slow' }),
    K('th4', 'Vạn Trúc Thiên Lôi Chấn', 'quake', 25, 3.2, 15, 7, 'Tuyệt kỹ: dậm đất, địa chấn xé toạc mặt đất phía trước', { cast: 'impacts/ground-slam', area: 'nature/quake', hit: 'nature/earth-spike', scale: 1.4 }, { status: 'stun' }),
  ],
  loiung: [
    K('lu1', 'Cửu Thiên Lôi', 'chain', 1, 2.0, 7, 6, 'Sét lan qua nhiều mục tiêu', { cast: 'lightning/charge-up', hit: 'lightning/zap-hit' }, { status: 'stun' }),
    K('lu2', 'Lôi Vũ Tiễn', 'bolt', 8, 2.2, 6, 1.2, 'Bắn loạt lông vũ sét', { cast: 'holy/feather-burst', hit: 'lightning/zap-hit', scale: 0.7 }, { hits: 4 }),
    K('lu3', 'Lôi Đình Kích', 'strike', 16, 3.0, 10, 2.6, 'Gọi một cột sét lớn đánh thẳng vào mục tiêu', { area: 'lightning/lightning-strike', hit: 'lightning/thunderclap', scale: 1.2 }, { status: 'stun' }),
    K('lu4', 'Thiên Phạt Lôi Vân', 'rain', 25, 3.6, 16, 5.5, 'Tuyệt kỹ: mây sấm phủ trời, sét giáng liên hồi', { cast: 'lightning/ball-lightning', area: 'lightning/lightning-strike', hit: 'lightning/thunderclap', scale: 1.1 }, { hits: 7, status: 'stun' }),
  ],
  thanhloc: [
    K('tl1', 'Xuân Hoa Hồi Sinh', 'heal', 1, 0.35, 9, 6, 'Hồi máu cho người chơi và đồng đội', { area: 'holy/heal-aoe', status: 'holy/heal' }),
    K('tl2', 'Đằng La Tiên', 'beam', 8, 2.0, 7, 1.4, 'Roi dây leo quất thẳng, xuyên qua hàng địch', { cast: 'nature/vine-whip', hit: 'nature/root-snare' }, { status: 'slow' }),
    K('tl3', 'Anh Đào Phúc Lành', 'buff', 16, 0.3, 14, 7, 'Ban phúc tăng công và tốc cả đội trong 8 giây', { area: 'nature/healing-bloom', status: 'holy/blessing' }),
    K('tl4', 'Thần Mộc Trường Sinh', 'heal', 25, 0.75, 20, 8, 'Tuyệt kỹ: cột sáng thần mộc hồi phần lớn máu và giải độc', { cast: 'nature/healing-bloom', area: 'holy/holy-pillar', status: 'holy/heal', scale: 1.3 }),
  ],
  phongthu: [
    K('pt1', 'Toàn Phong Trảm', 'dash', 1, 1.8, 5, 2.2, 'Lao xuyên kẻ địch như cơn lốc', { self: 'status/haste', hit: 'melee/spin-slash' }),
    K('pt2', 'Liên Hoàn Trảo', 'strike', 8, 2.2, 6, 1.8, 'Cào liên tiếp nhiều nhát', { hit: 'melee/claw-swipe', scale: 0.8 }, { hits: 3 }),
    K('pt3', 'Phong Quyển', 'vortex', 16, 1.7, 10, 3.5, 'Cuồng phong hút kẻ địch vào tâm lốc', { area: 'nature/tornado', hit: 'impacts/hit-spark' }),
    K('pt4', 'Thiên Phong Vạn Nhận', 'nova', 25, 3.0, 14, 5.5, 'Tuyệt kỹ: bão lá lưỡi gió quét quanh thân', { self: 'nature/leaf-storm', area: 'nature/tornado', hit: 'melee/spin-slash', scale: 1.4 }),
  ],
  docthiem: [
    K('dt1', 'Vạn Độc Vũ', 'rain', 1, 1.6, 8, 4, 'Mưa độc xuống một vùng', { area: 'nature/poison-cloud', hit: 'nature/acid-splash' }, { status: 'poison', hits: 7 }),
    K('dt2', 'Độc Tiên Thiệt', 'beam', 8, 2.0, 6, 1.2, 'Lưỡi độc phóng thẳng xuyên mục tiêu', { hit: 'nature/acid-splash' }, { status: 'poison' }),
    K('dt3', 'Độc Chiểu', 'nova', 16, 1.6, 11, 4.5, 'Hóa đầm độc quanh thân, làm chậm và gây độc', { area: 'nature/toxic-puddle', status: 'status/poisoned' }, { status: 'poison' }),
    K('dt4', 'Kim Thiềm Vạn Độc Bạo', 'strike', 25, 3.4, 16, 5, 'Tuyệt kỹ: nuốt độc khí rồi phun nổ một quả bom độc khổng lồ', { cast: 'nature/spore-burst', area: 'nature/poison-cloud', hit: 'explosions/dirt-explosion', scale: 1.3, tint: '#b6ff5c' }, { status: 'poison' }),
  ],
  thuymang: [
    K('tm1', 'Thủy Long Ba', 'nova', 1, 2.0, 7, 4.5, 'Sóng nước quét quanh thân', { area: 'water/wave-crash', hit: 'water/splash' }),
    K('tm2', 'Thủy Tiễn', 'beam', 8, 2.2, 6, 1.3, 'Phun tia nước áp suất cao', { cast: 'water/water-jet', hit: 'water/splash' }),
    K('tm3', 'Toàn Qua', 'vortex', 16, 1.8, 11, 4, 'Xoáy nước hút kẻ địch, làm chậm', { area: 'water/whirlpool', hit: 'water/splash' }, { status: 'slow' }),
    K('tm4', 'Hải Long Quyển Thiên', 'rain', 25, 3.4, 16, 5, 'Tuyệt kỹ: cột nước phun trào khắp vùng', { cast: 'water/water-orb', area: 'water/geyser', hit: 'water/splash', scale: 1.2 }, { hits: 6 }),
  ],
  linhdang: [
    K('ld1', 'Quang Minh Chú', 'bolt', 1, 2.8, 6, 1.4, 'Luồng sáng thiêu đốt tà vật', { cast: 'fire/spirit-flame', hit: 'holy/smite', scale: 0.7 }),
    K('ld2', 'Hồn Đăng Liên Hoàn', 'bolt', 8, 2.4, 7, 1.2, 'Thả năm đốm hồn hỏa bay vòng rồi lao vào địch', { cast: 'arcane/arcane-missiles', hit: 'explosions/plasma-explosion', scale: 0.5 }, { hits: 5 }),
    K('ld3', 'Thánh Quang Trụ', 'strike', 16, 3.0, 10, 2.8, 'Cột thánh quang giáng xuống mục tiêu', { area: 'holy/holy-pillar', hit: 'holy/smite', scale: 1.1 }),
    K('ld4', 'Thiên Đăng Diệu Thế', 'nova', 25, 3.4, 16, 6, 'Tuyệt kỹ: đèn trời bùng sáng như mặt trời, thiêu cháy mọi tà vật', { cast: 'holy/sunburst', area: 'arcane/mana-burst', hit: 'holy/smite', scale: 1.5 }, { status: 'burn' }),
  ],
  docdiep: [
    K('dd1', 'Mê Hồn Phấn', 'nova', 1, 1.5, 6, 5, 'Phấn độc làm chậm và gây sát thương', { area: 'nature/spore-burst', status: 'status/poisoned' }, { status: 'poison' }),
    K('dd2', 'Điệp Ảnh Phi Tiêu', 'bolt', 8, 2.0, 6, 1.2, 'Bắn bốn cánh bướm độc', { hit: 'nature/acid-splash', scale: 0.6 }, { hits: 4, status: 'poison' }),
    K('dd3', 'Thôi Miên Vũ', 'vortex', 16, 1.4, 12, 4, 'Vũ điệu thôi miên khiến kẻ địch ngủ say', { area: 'arcane/rune-circle', status: 'status/sleep' }, { status: 'stun' }),
    K('dd4', 'Vạn Điệp Độc Vụ', 'rain', 25, 3.0, 16, 5.5, 'Tuyệt kỹ: bầy bướm độc phủ kín bầu trời', { cast: 'nature/spore-burst', area: 'nature/poison-cloud', hit: 'nature/acid-splash', scale: 1.4 }, { hits: 8, status: 'poison' }),
  ],
  ngacthu: [
    K('nt1', 'Sen Thạch Giáp', 'shield', 1, 0.6, 11, 4, 'Giáp đá sen bảo vệ đồng đội', { self: 'nature/healing-bloom', status: 'holy/divine-shield' }),
    K('nt2', 'Tử Vong Cuộn', 'strike', 8, 2.6, 8, 2.2, 'Đớp chặt rồi lăn tròn xé mục tiêu', { hit: 'melee/heavy-cleave', area: 'water/splash' }, { status: 'stun' }),
    K('nt3', 'Đầm Lầy Triều', 'nova', 16, 1.9, 11, 5, 'Nước đầm dâng cao quét quanh thân, làm chậm', { area: 'water/wave-crash', hit: 'water/splash', scale: 1.2 }, { status: 'slow' }),
    K('nt4', 'Liên Hoa Bất Hoại', 'shield', 25, 1.0, 20, 7, 'Tuyệt kỹ: hoa sen thần nở, cả đội nhận khiên lớn và hồi máu', { cast: 'nature/healing-bloom', area: 'holy/heal-aoe', status: 'holy/divine-shield', scale: 1.3 }),
  ],
  hoakylan: [
    K('hk1', 'Kỳ Lân Liệt Diễm', 'nova', 1, 2.6, 8, 5, 'Bùng nổ lửa thiêng quanh thân', { area: 'fire/fire-ring', hit: 'status/burning', scale: 1.1 }, { status: 'burn' }),
    K('hk2', 'Thánh Diễm Xung', 'dash', 8, 2.4, 7, 2.6, 'Lao tới bằng móng lửa, để lại vệt dung nham', { self: 'fire/fire-tornado', hit: 'fire/flame-pillar', scale: 0.6 }, { status: 'burn' }),
    K('hk3', 'Long Diễm Phún', 'beam', 16, 2.8, 9, 1.8, 'Phun lửa thiêng thành một luồng dài', { cast: 'fire/fire-breath', hit: 'status/burning' }, { status: 'burn' }),
    K('hk4', 'Thiên Hỏa Kỳ Lân Giáng', 'strike', 25, 4.0, 18, 6, 'Tuyệt kỹ: triệu hồi thiên thạch thánh hỏa nện xuống', { cast: 'arcane/magic-circle-cast', area: 'fire/meteor', hit: 'fire/flame-pillar', scale: 1.5 }, { status: 'burn' }),
  ],
  nhamquy: [
    K('nq1', 'Địa Chấn', 'nova', 1, 1.9, 9, 5.5, 'Dậm đất gây chấn động', { area: 'impacts/ground-slam', hit: 'nature/earth-spike', scale: 1.1 }, { status: 'stun' }),
    K('nq2', 'Nham Thạch Pháo', 'bolt', 8, 2.6, 8, 1.6, 'Phun một tảng đá nóng chảy', { cast: 'nature/boulder', hit: 'explosions/dirt-explosion', scale: 0.7 }),
    K('nq3', 'Huyền Vũ Thành', 'shield', 16, 0.8, 14, 5, 'Mai rùa hóa thành trì che chở cả đội', { self: 'impacts/shield-block', status: 'holy/divine-shield' }),
    K('nq4', 'Hỏa Sơn Bạo Phát', 'quake', 25, 3.6, 18, 7, 'Tuyệt kỹ: núi lửa trên mai phun trào, xé nát mặt đất', { cast: 'fire/flame-pillar', area: 'nature/quake', hit: 'fire/flame-pillar', scale: 1.3 }, { status: 'burn' }),
  ],
  viemlang: [
    K('vl1', 'Liệt Hỏa Trảo', 'dash', 1, 2.2, 5, 2.4, 'Lao tới cào xé bằng vuốt lửa', { self: 'status/rage', hit: 'melee/claw-swipe', tint: '#ff7a2e' }, { status: 'burn' }),
    K('vl2', 'Lang Hống', 'buff', 8, 0.35, 12, 6, 'Tru vang, cả đội tăng công', { self: 'status/rage', area: 'fire/fire-ring' }),
    K('vl3', 'Hỏa Lang Liên Kích', 'strike', 16, 3.0, 9, 2, 'Năm nhát cắn lửa liên hoàn', { hit: 'melee/double-slash', area: 'status/burning', tint: '#ff7a2e' }, { hits: 5, status: 'burn' }),
    K('vl4', 'Thiên Lang Phần Thế', 'nova', 25, 3.6, 16, 6, 'Tuyệt kỹ: hóa thân lốc lửa, thiêu rụi mọi thứ xung quanh', { cast: 'fire/fire-tornado', area: 'fire/fire-ring', hit: 'fire/flame-pillar', scale: 1.4 }, { status: 'burn' }),
  ],
  hoatuoc: [
    K('ht1', 'Phượng Hỏa Vũ', 'rain', 1, 1.9, 7, 4, 'Mưa lông vũ lửa', { area: 'fire/fire-ring', hit: 'explosions/small-explosion', scale: 0.5 }, { hits: 8, status: 'burn' }),
    K('ht2', 'Hỏa Cầu', 'bolt', 8, 2.6, 6, 1.4, 'Bắn một quả cầu lửa lớn', { cast: 'fire/fireball', hit: 'explosions/small-explosion', scale: 0.7 }, { status: 'burn' }),
    K('ht3', 'Liệt Diễm Trụ', 'strike', 16, 3.0, 10, 2.6, 'Cột lửa phun lên dưới chân mục tiêu', { area: 'fire/flame-pillar', hit: 'status/burning' }, { status: 'burn' }),
    K('ht4', 'Phượng Hoàng Niết Bàn', 'heal', 25, 0.6, 22, 8, 'Tuyệt kỹ: lửa niết bàn hồi sinh, hồi máu cả đội và đốt kẻ địch', { cast: 'holy/feather-burst', area: 'fire/fire-ring', status: 'holy/heal', scale: 1.4 }, { status: 'burn' }),
  ],
  tinhthach: [
    K('tt1', 'Tinh Thể Lăn', 'dash', 1, 2.0, 6, 2.6, 'Cuộn tròn lăn xuyên đội hình địch', { self: 'pickups/crystal-shard', hit: 'impacts/crit-hit' }),
    K('tt2', 'Thạch Anh Phản Giáp', 'shield', 8, 0.5, 11, 3, 'Giáp tinh thể bao quanh bản thân và đồng đội', { self: 'pickups/crystal-shard', status: 'holy/divine-shield', tint: '#d7b8ff' }),
    K('tt3', 'Tinh Thứ Địa Đột', 'quake', 16, 2.6, 10, 6, 'Gai tinh thể đâm lên thành hàng', { area: 'nature/earth-spike', hit: 'impacts/crit-hit', tint: '#d7b8ff' }, { status: 'stun' }),
    K('tt4', 'Tử Tinh Băng Diệt', 'nova', 25, 3.4, 16, 5.5, 'Tuyệt kỹ: vảy thạch anh nổ tung thành mưa mảnh pha lê', { cast: 'explosions/implosion', area: 'arcane/mana-burst', hit: 'impacts/crit-hit', scale: 1.5, tint: '#e2c8ff' }),
  ],
  boss_truc: [
    K('b1a', 'Vạn Trúc Xuyên Tâm', 'rain', 1, 2.2, 5, 5, 'Măng trúc đâm từ trời', { area: 'nature/thorns', hit: 'nature/earth-spike', scale: 1.3 }, { hits: 9 }),
    K('b1b', 'Long Vương Hống', 'nova', 1, 2.0, 9, 7, 'Sóng xung kích quanh thân', { area: 'nature/leaf-storm', hit: 'impacts/ground-slam', scale: 2 }, { status: 'slow' }),
    K('b1c', 'Trúc Lao', 'vortex', 1, 1.6, 12, 4.5, 'Lồng trúc hút và giam kẻ địch', { area: 'nature/root-snare', scale: 2 }, { status: 'stun' }),
  ],
  boss_dam: [
    K('b2a', 'Độc Vụ Thiên La', 'nova', 1, 2.2, 5, 6, 'Độc vụ phủ quanh thân', { area: 'nature/poison-cloud', hit: 'nature/acid-splash', scale: 2 }, { status: 'poison' }),
    K('b2b', 'Tam Đầu Phún Độc', 'beam', 1, 2.4, 7, 2, 'Ba đầu cùng phun độc', { hit: 'nature/acid-splash', scale: 1.4 }, { status: 'poison', hits: 3 }),
    K('b2c', 'Độc Chiểu Lan', 'rain', 1, 2.0, 10, 5, 'Vũng độc lan khắp nơi', { area: 'nature/toxic-puddle', hit: 'nature/acid-splash', scale: 1.6 }, { status: 'poison', hits: 6 }),
  ],
  boss_lua: [
    K('b3a', 'Thiên Hỏa Lạc', 'rain', 1, 2.4, 4.5, 5.5, 'Thiên thạch lửa rơi xuống', { area: 'fire/meteor', hit: 'explosions/small-explosion', scale: 1.1 }, { hits: 5, status: 'burn' }),
    K('b3b', 'Phượng Viêm Hoàn', 'nova', 1, 2.2, 8, 7, 'Vòng lửa phượng hoàng', { area: 'fire/fire-ring', scale: 2.2 }, { status: 'burn' }),
    K('b3c', 'Niết Bàn Diễm Trụ', 'strike', 1, 2.8, 9, 3, 'Cột lửa niết bàn', { area: 'fire/flame-pillar', hit: 'explosions/big-explosion', scale: 1.4 }, { status: 'burn' }),
  ],
};

/** Second half of every set (Lv4/12/20/30) — merged and sorted into SKILLS below. */
const EXTRA: Record<string, BeastSkill[]> = {
  linhho: [
    K('lh5', 'Hồ Ảnh Phân Thân', 'buff', 4, 0, 12, 6, 'Tách ra ảo ảnh, cả đội tăng 25% công', { cast: 'arcane/blink-out', status: 'status/haste' }),
    K('lh6', 'Mị Hồn Đoạt Phách', 'strike', 12, 2.6, 9, 2.2, 'Rút hồn phách mục tiêu, khiến nó choáng váng', { area: 'shadow/soul-drain', hit: 'arcane/mana-burst', scale: 1 }, { status: 'stun' }),
    K('lh7', 'Phong Nhận Liên Hoàn', 'bolt', 20, 2.8, 8, 1.2, 'Sáu lưỡi gió xoáy chém liên hoàn', { cast: 'arcane/spell-charge', hit: 'melee/dagger-flurry', scale: 0.8 }, { hits: 6 }),
    K('lh8', 'Thiên Hồ Hóa Thân', 'nova', 30, 3.8, 18, 7, 'Chân thân: hóa Cửu Vĩ Thiên Hồ, cuồng phong quét sạch cả vùng', { cast: 'arcane/spell-charge', area: 'nature/tornado', hit: 'arcane/mana-burst', scale: 1.5, tint: '#bfe8ff' }, { status: 'stun' }),
  ],
  truchung: [
    K('th5', 'Trúc Côn Tảo Địa', 'nova', 4, 1.6, 7, 3.2, 'Quét gậy trúc sát đất, làm chậm kẻ địch', { hit: 'melee/spear-sweep', area: 'impacts/ground-slam', scale: 0.9 }, { status: 'slow' }),
    K('th6', 'Hùng Bá Nộ Hống', 'buff', 12, 0, 13, 6, 'Gầm vang núi rừng, cả đội nổi cuồng nộ', { cast: 'status/rage', status: 'status/rage' }),
    K('th7', 'Trúc Tiễn Loạn Vũ', 'rain', 20, 2.6, 11, 4.5, 'Trúc nhọn như mưa tên cắm xuống', { area: 'nature/leaf-storm', hit: 'nature/earth-spike', scale: 1 }, { hits: 8 }),
    K('th8', 'Thái Sơn Áp Đỉnh', 'strike', 30, 4.0, 18, 4, 'Chân thân: nhảy vọt lên trời, giáng xuống như núi Thái Sơn', { cast: 'impacts/heavy-landing', area: 'nature/boulder', hit: 'melee/hammer-smash', scale: 1.5 }, { status: 'stun', hits: 2 }),
  ],
  loiung: [
    K('lu5', 'Lôi Dực Trảm', 'dash', 4, 1.9, 6, 2.4, 'Sải cánh tích điện lao xuyên đội hình', { self: 'lightning/electrified', hit: 'melee/claw-swipe', scale: 0.9 }),
    K('lu6', 'Lôi Quang Xạ', 'beam', 12, 2.6, 9, 1.4, 'Tia lôi quang xuyên thẳng mọi kẻ cản đường', { cast: 'arcane/arcane-beam', hit: 'lightning/zap-hit', tint: '#d0a8ff' }, { hits: 3, status: 'stun' }),
    K('lu7', 'Lôi Cầu Phong Bạo', 'vortex', 20, 2.4, 12, 4, 'Cầu sét hút kẻ địch vào rồi nổ tung', { area: 'lightning/ball-lightning', hit: 'lightning/thunderclap' }, { status: 'stun' }),
    K('lu8', 'Cửu Tiêu Lôi Kiếp', 'rain', 30, 4.0, 18, 6, 'Chân thân: mây lôi kiếp giáng mười hai đạo thiên lôi', { cast: 'lightning/charge-up', area: 'lightning/storm-cloud', hit: 'lightning/lightning-strike', scale: 1.3 }, { hits: 12, status: 'stun' }),
  ],
  thanhloc: [
    K('tl5', 'Lộc Minh Thanh Âm', 'shield', 4, 0.4, 10, 5, 'Tiếng hươu ngân tạo khiên hoa cho đồng đội', { self: 'holy/halo', status: 'holy/divine-shield' }),
    K('tl6', 'Hoa Đằng Triền', 'vortex', 12, 1.6, 11, 4, 'Dây hoa trói chặt kẻ địch lại một chỗ', { area: 'nature/root-snare', hit: 'nature/vine-whip' }, { status: 'slow' }),
    K('tl7', 'Linh Lộc Thánh Quang', 'strike', 20, 2.8, 10, 2.8, 'Gạc hoa phóng thánh quang xuống mục tiêu', { area: 'holy/holy-pillar', hit: 'nature/healing-bloom', scale: 1.1, tint: '#d8ffc8' }),
    K('tl8', 'Vạn Mộc Hồi Xuân', 'heal', 30, 0.9, 22, 9, 'Chân thân: hồi sinh khí trời đất, hồi gần đầy máu cả đội', { cast: 'holy/resurrection', area: 'holy/heal-aoe', status: 'holy/blessing', scale: 1.4 }),
  ],
  phongthu: [
    K('pt5', 'Tật Phong Bộ', 'buff', 4, 0, 11, 6, 'Gió lành thổi qua, đội tăng công và tốc', { cast: 'nature/tornado', status: 'status/haste' }),
    K('pt6', 'Phong Đao Loạn Vũ', 'bolt', 12, 2.2, 6, 1.2, 'Năm phong đao xoáy cắt mục tiêu', { hit: 'melee/dagger-flurry', scale: 0.6 }, { hits: 5 }),
    K('pt7', 'Hồi Toàn Trảm', 'nova', 20, 2.4, 9, 3.4, 'Xoay tròn như con quay, chém mọi thứ xung quanh', { area: 'melee/spin-slash', hit: 'impacts/hit-spark', scale: 1.1 }),
    K('pt8', 'Phong Thần Giáng Lâm', 'rain', 30, 3.6, 17, 6, 'Chân thân: vạn đạo phong nhận từ trời trút xuống', { cast: 'arcane/spell-charge', area: 'nature/tornado', hit: 'melee/sword-slash', scale: 1.3, tint: '#c8fff0' }, { hits: 12 }),
  ],
  docthiem: [
    K('dt5', 'Độc Bào Bạo', 'bolt', 4, 1.8, 6, 1.2, 'Phun ba bọc độc nổ tung khi trúng', { hit: 'nature/acid-splash', scale: 0.7 }, { hits: 3, status: 'poison' }),
    K('dt6', 'Thiềm Minh Chấn', 'nova', 12, 1.8, 10, 4.5, 'Tiếng ộp chấn động làm choáng xung quanh', { area: 'water/splash', hit: 'impacts/blunt-hit', scale: 1.2, tint: '#d8ff8a' }, { status: 'stun' }),
    K('dt7', 'Kim Tiền Phệ Hồn', 'strike', 20, 2.8, 11, 2.4, 'Đồng xu vàng hút hồn, rút máu mục tiêu', { area: 'shadow/life-steal', hit: 'spawn/coin-drop', scale: 1 }, { status: 'poison' }),
    K('dt8', 'Vạn Độc Quy Tông', 'vortex', 30, 3.8, 18, 5.5, 'Chân thân: độc vực khổng lồ nuốt chửng kẻ địch', { cast: 'nature/spore-burst', area: 'shadow/shadow-flames', hit: 'shadow/dark-explosion', scale: 1.5, tint: '#b8ff7a' }, { status: 'poison' }),
  ],
  thuymang: [
    K('tm5', 'Băng Lăng Tiễn', 'bolt', 4, 2.0, 6, 1.2, 'Ba mũi băng lăng làm chậm mục tiêu', { hit: 'ice/ice-shatter', scale: 0.6 }, { hits: 3, status: 'slow' }),
    K('tm6', 'Hàn Băng Địa Thứ', 'quake', 12, 2.4, 10, 6, 'Gai băng trồi lên thành hàng phía trước', { area: 'ice/frost-nova', hit: 'ice/ice-spikes', scale: 1 }, { status: 'slow' }),
    K('tm7', 'Thủy Lao Phong Ấn', 'strike', 20, 2.6, 12, 2.6, 'Đóng băng mục tiêu trong khối hàn băng', { area: 'ice/freeze', hit: 'ice/snowflake-burst', scale: 1 }, { status: 'stun' }),
    K('tm8', 'Băng Hải Long Thần', 'vortex', 30, 4.0, 19, 6, 'Chân thân: lốc băng bão tuyết đóng băng cả chiến trường', { cast: 'water/geyser', area: 'ice/blizzard-vortex', hit: 'ice/frost-nova', scale: 1.5 }, { status: 'slow' }),
  ],
  linhdang: [
    K('ld5', 'Hồn Hỏa Hộ Thân', 'shield', 4, 0.4, 10, 5, 'Hồn hỏa bọc quanh đồng đội làm khiên', { self: 'shadow/necro-skulls', status: 'holy/divine-shield', tint: '#a8e8ff' }),
    K('ld6', 'Chiêu Hồn Thủ', 'vortex', 12, 1.8, 11, 3.6, 'Bàn tay âm hồn trồi lên giữ chặt kẻ địch', { area: 'shadow/grasping-hands', hit: 'shadow/curse' }, { status: 'stun' }),
    K('ld7', 'U Minh Quang Cầu', 'bolt', 20, 3.2, 9, 1.4, 'Cầu u minh chậm rãi bay tới rồi nổ tung', { cast: 'arcane/arcane-orb', hit: 'shadow/dark-explosion', scale: 0.9 }, { hits: 2 }),
    K('ld8', 'Bách Quỷ Dạ Hành', 'rain', 30, 3.8, 18, 6, 'Chân thân: trăm hồn đăng rơi xuống như sao băng', { cast: 'shadow/hex-sigil', area: 'shadow/eclipse', hit: 'holy/smite', scale: 1.3 }, { hits: 12, status: 'burn' }),
  ],
  docdiep: [
    K('dd5', 'Điệp Lân Hộ Thể', 'shield', 4, 0.35, 10, 5, 'Phấn lân lấp lánh tạo màn chắn', { self: 'nature/spore-burst', status: 'holy/divine-shield', tint: '#ffb8f0' }),
    K('dd6', 'Hấp Huyết Điệp', 'strike', 12, 2.4, 10, 2.4, 'Bầy bướm hút máu mục tiêu', { area: 'shadow/life-steal', hit: 'nature/acid-splash' }, { status: 'poison' }),
    K('dd7', 'Mộng Yểm', 'nova', 20, 2.2, 13, 5, 'Ác mộng bao phủ, kẻ địch rơi vào mê man', { area: 'shadow/hex-sigil', hit: 'shadow/curse', scale: 1.1 }, { status: 'stun' }),
    K('dd8', 'Hồ Điệp Mộng Cảnh', 'vortex', 30, 3.8, 18, 6, 'Chân thân: mộng cảnh nghìn bướm hút cạn sinh lực', { cast: 'arcane/spell-charge', area: 'shadow/soul-drain', hit: 'explosions/firework-burst', scale: 1.5, tint: '#ffb0f0' }, { status: 'poison' }),
  ],
  ngacthu: [
    K('nt5', 'Ngạc Vĩ Tảo', 'nova', 4, 1.6, 7, 3.2, 'Đuôi cá sấu quất tròn', { hit: 'melee/whip-crack', area: 'water/splash' }, { status: 'slow' }),
    K('nt6', 'Thủy Triều Kích', 'beam', 12, 2.4, 10, 1.6, 'Phun cột nước mạnh xuyên đội hình', { cast: 'water/water-jet', hit: 'water/wave-crash' }, { hits: 2 }),
    K('nt7', 'Thạch Giáp Phản Kích', 'strike', 20, 2.8, 11, 2.8, 'Giáp đá bùng nổ, mảnh đá văng khắp nơi', { area: 'nature/boulder', hit: 'impacts/heavy-landing', scale: 1.1 }, { status: 'stun' }),
    K('nt8', 'Hắc Thủy Đầm Long', 'vortex', 30, 3.8, 19, 6, 'Chân thân: xoáy nước đen kéo mọi kẻ địch xuống đáy đầm', { cast: 'water/geyser', area: 'water/whirlpool', hit: 'water/wave-crash', scale: 1.6, tint: '#9fe8d0' }, { status: 'slow' }),
  ],
  hoakylan: [
    K('hk5', 'Liệt Diễm Hộ Thể', 'buff', 4, 0, 12, 6, 'Lửa thiêng bao quanh đội, tăng 25% công', { cast: 'fire/spirit-flame', status: 'status/burning' }),
    K('hk6', 'Hỏa Long Quyển', 'vortex', 12, 2.6, 11, 4, 'Lốc xoáy lửa cuốn kẻ địch vào tâm', { area: 'fire/fire-tornado', hit: 'explosions/small-explosion' }, { status: 'burn' }),
    K('hk7', 'Kỳ Lân Đạp Diễm', 'quake', 20, 2.8, 11, 7, 'Giẫm móng, dung nham nứt toác phía trước', { cast: 'impacts/heavy-landing', area: 'fire/fire-ring', hit: 'fire/flame-pillar', scale: 1 }, { status: 'burn' }),
    K('hk8', 'Thánh Hỏa Phần Thiên', 'rain', 30, 4.2, 19, 6.5, 'Chân thân: mưa thiên thạch thánh hỏa thiêu rụi trời đất', { cast: 'arcane/magic-circle-cast', area: 'fire/meteor', hit: 'explosions/big-explosion', scale: 1.3 }, { hits: 10, status: 'burn' }),
  ],
  nhamquy: [
    K('nq5', 'Nham Giáp Thuẫn', 'shield', 4, 0.45, 10, 4.5, 'Mai đá dung nham che chắn đồng đội', { self: 'impacts/shield-block', status: 'holy/divine-shield', tint: '#ffc890' }),
    K('nq6', 'Thạch Phá Thiên', 'strike', 12, 2.6, 10, 2.6, 'Đá tảng từ trời rơi xuống', { area: 'nature/boulder', hit: 'explosions/dirt-explosion', scale: 1.1 }, { status: 'stun' }),
    K('nq7', 'Dung Nham Phún', 'beam', 20, 2.8, 11, 1.6, 'Miệng núi lửa trên mai phun dòng nham thạch', { cast: 'fire/flamethrower', hit: 'explosions/small-explosion' }, { hits: 3, status: 'burn' }),
    K('nq8', 'Huyền Vũ Trấn Sơn', 'quake', 30, 4.2, 19, 9, 'Chân thân: hóa Huyền Vũ, núi lửa phun trào xé toạc mặt đất', { cast: 'impacts/heavy-landing', area: 'nature/quake', hit: 'fire/flame-pillar', scale: 1.5 }, { status: 'stun' }),
  ],
  viemlang: [
    K('vl5', 'Hỏa Nha Phệ', 'strike', 4, 2.0, 6, 2, 'Cắn xé bằng nanh lửa', { hit: 'melee/claw-swipe', area: 'fire/spirit-flame', scale: 0.9 }, { status: 'burn' }),
    K('vl6', 'Lang Ảnh Tập Kích', 'dash', 12, 2.4, 8, 2.6, 'Hóa bóng sói lao vút qua kẻ địch', { self: 'arcane/blink-out', hit: 'melee/double-slash', tint: '#ffb070' }),
    K('vl7', 'Liệt Hỏa Hoàn', 'nova', 20, 2.6, 10, 4.5, 'Vòng lửa bùng ra quanh thân', { area: 'fire/fire-ring', hit: 'status/burning', scale: 1.2 }, { status: 'burn' }),
    K('vl8', 'Thiên Lang Khiếu Nguyệt', 'quake', 30, 4.2, 18, 9, 'Chân thân: tru dưới trăng máu, sóng lửa xé đất tiến về phía trước', { cast: 'shadow/eclipse', area: 'fire/fire-breath', hit: 'explosions/big-explosion', scale: 1.3 }, { status: 'burn' }),
  ],
  hoatuoc: [
    K('ht5', 'Phượng Linh Chúc Phúc', 'buff', 4, 0, 12, 6, 'Lông vũ lửa ban phúc, cả đội tăng 25% công', { cast: 'holy/feather-burst', status: 'holy/blessing' }),
    K('ht6', 'Hỏa Vũ Liên Xạ', 'bolt', 12, 2.6, 7, 1.2, 'Bắn năm cầu lửa liên tiếp', { cast: 'fire/fireball', hit: 'explosions/small-explosion', scale: 0.6 }, { hits: 5, status: 'burn' }),
    K('ht7', 'Phượng Viêm Tuyền', 'vortex', 20, 2.6, 12, 4, 'Xoáy lửa phượng hoàng giam kẻ địch', { area: 'fire/fire-tornado', hit: 'fire/fire-ring' }, { status: 'burn' }),
    K('ht8', 'Chu Tước Thiên Hỏa', 'nova', 30, 4.0, 19, 7, 'Chân thân: hóa Chu Tước, thiên hỏa bùng sáng như mặt trời', { cast: 'holy/feather-burst', area: 'holy/sunburst', hit: 'explosions/big-explosion', scale: 1.5, tint: '#ffc070' }, { status: 'burn' }),
  ],
  tinhthach: [
    K('tt5', 'Tinh Phiến Phi', 'bolt', 4, 2.0, 6, 1.2, 'Bắn bốn mảnh tinh thể sắc lẹm', { hit: 'pickups/crystal-shard', scale: 0.7 }, { hits: 4 }),
    K('tt6', 'Thạch Anh Kết Giới', 'buff', 12, 0, 13, 6, 'Kết giới thạch anh, đội tăng 25% công', { cast: 'arcane/rune-circle', status: 'holy/halo' }),
    K('tt7', 'Tinh Thể Phong Bạo', 'rain', 20, 2.6, 11, 4.5, 'Mưa tinh thể nhọn trút xuống', { area: 'arcane/rune-circle', hit: 'ice/icicle-fall', scale: 1, tint: '#e0c0ff' }, { hits: 8 }),
    K('tt8', 'Vạn Tinh Quy Nhất', 'vortex', 30, 4.0, 19, 6, 'Chân thân: hố đen tinh thể nuốt chửng rồi nổ tung', { cast: 'arcane/spell-charge', area: 'shadow/black-hole', hit: 'explosions/firework-burst', scale: 1.5, tint: '#e0b8ff' }, { status: 'stun' }),
  ],
  boss_truc: [
    K('b1d', 'Long Trảo Tảo', 'nova', 1, 2.0, 7, 4, 'Long trảo quét quanh thân', { hit: 'melee/scythe-reap', area: 'nature/thorns', scale: 1.8 }, { status: 'slow' }),
    K('b1e', 'Thanh Long Thổ Tức', 'beam', 1, 2.6, 9, 2, 'Phun luồng linh khí ngọc trúc', { cast: 'arcane/arcane-beam', hit: 'nature/earth-spike', tint: '#8affa8', scale: 1.4 }, { hits: 3 }),
  ],
  boss_dam: [
    K('b2d', 'Xà Vĩ Trói', 'vortex', 1, 2.0, 9, 4.5, 'Thân rắn cuộn hút kẻ địch vào', { area: 'shadow/shadow-tendrils', hit: 'shadow/curse', scale: 1.6 }, { status: 'stun' }),
    K('b2e', 'Độc Nha Phệ', 'strike', 1, 2.6, 7, 2.6, 'Ba đầu cùng cắn xuống', { area: 'shadow/life-steal', hit: 'nature/acid-splash', scale: 1.4 }, { status: 'poison', hits: 3 }),
  ],
  boss_lua: [
    K('b3d', 'Viêm Dực Tảo', 'quake', 1, 2.4, 8, 9, 'Đôi cánh lửa quét đất thành rãnh nham', { area: 'fire/fire-breath', hit: 'fire/flame-pillar', scale: 1.4 }, { status: 'burn' }),
    K('b3e', 'Hỏa Phượng Triệu Hồi', 'bolt', 1, 2.6, 7, 1.4, 'Sáu phượng hỏa nhỏ lao tới', { cast: 'fire/fireball', hit: 'explosions/small-explosion', scale: 0.9 }, { hits: 6, status: 'burn' }),
  ],
};
for (const [k, l] of Object.entries(EXTRA)) SKILLS[k] = [...(SKILLS[k] ?? []), ...l].sort((a, b) => a.unlock - b.unlock);

/** Hero (tu sĩ) Phù-Kiếm path: 8 skills unlocked by hero level, cast with keys 1–8 or the touch skill bar. */
export const HERO_SKILLS: BeastSkill[] = [
  K('hs1', 'Phù Kiếm Quyết', 'bolt', 1, 1.8, 3.5, 1.2, 'Ba lá phù hóa kiếm bay theo mục tiêu', { cast: 'arcane/spell-charge', hit: 'melee/sword-slash', scale: 0.7, tint: '#fff0b0' }, { hits: 3 }),
  K('hs2', 'Thần Hành Bộ', 'dash', 2, 1.6, 6, 2.2, 'Thân pháp lướt gió, chém xuyên kẻ địch', { self: 'arcane/blink-out', hit: 'melee/double-slash', tint: '#fff0c8' }),
  K('hs3', 'Kim Cang Phù', 'shield', 4, 0.35, 12, 6, 'Phù chú kim cang bảo hộ bản thân và linh thú', { self: 'holy/halo', status: 'holy/divine-shield' }),
  K('hs4', 'Ngũ Lôi Chính Pháp', 'chain', 6, 1.8, 8, 6, 'Ngũ lôi phù dẫn sét lan qua năm mục tiêu', { cast: 'lightning/charge-up', hit: 'lightning/zap-hit', tint: '#fff2a0' }, { status: 'stun' }),
  K('hs5', 'Hồi Xuân Chú', 'heal', 9, 0.3, 14, 7, 'Tụng chú hồi xuân, hồi máu cả đội và giải độc', { area: 'holy/heal-aoe', status: 'holy/heal' }),
  K('hs6', 'Bát Quái Khốn Trận', 'vortex', 12, 1.8, 13, 4, 'Bày Bát Quái trận giam kẻ địch rồi kích nổ', { area: 'arcane/magic-circle-cast', hit: 'arcane/mana-burst', tint: '#ffe8a0' }, { status: 'stun' }),
  K('hs7', 'Thiên Lôi Dẫn', 'strike', 16, 3.0, 12, 3, 'Dẫn thiên lôi giáng thẳng xuống mục tiêu', { area: 'lightning/lightning-strike', hit: 'lightning/thunderclap', scale: 1.2 }, { status: 'stun' }),
  K('hs8', 'Vạn Kiếm Quy Tông', 'rain', 20, 3.6, 22, 6, 'Tuyệt học: vạn thanh phi kiếm từ trời trút xuống', { cast: 'arcane/magic-circle-cast', area: 'holy/holy-pillar', hit: 'melee/sword-slash', scale: 1.3, tint: '#fff4c0' }, { hits: 16 }),
];

/** Skill power grows ~3%/level past unlock; cooldown shortens slightly with level. */
export function skillPower(s: BeastSkill, lvl: number): number { return s.power * (1 + Math.max(0, lvl - s.unlock) * 0.03); }
export function skillCd(s: BeastSkill, lvl: number): number { return s.cd * Math.max(0.7, 1 - Math.max(0, lvl - s.unlock) * 0.008); }
export function skillsOf(sp: string): BeastSkill[] { return SKILLS[sp] ?? []; }
export function unlocked(sp: string, lvl: number): BeastSkill[] { return skillsOf(sp).filter((s) => lvl >= s.unlock); }
export function allFx(): string[] {
  const set = new Set<string>();
  for (const l of Object.values(SKILLS)) for (const s of l) for (const k of ['cast', 'hit', 'area', 'self', 'status'] as const) { const v = s.fx[k]; if (v) set.add(v); }
  return [...set];
}
export function fxOf(sp: string): string[] {
  const out: string[] = [];
  for (const s of skillsOf(sp)) for (const k of ['cast', 'hit', 'area', 'self', 'status'] as const) { const v = s.fx[k]; if (v) out.push(v); }
  return out;
}
