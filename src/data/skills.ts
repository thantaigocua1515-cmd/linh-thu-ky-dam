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

export const UNLOCKS = [1, 8, 16, 25] as const;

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
