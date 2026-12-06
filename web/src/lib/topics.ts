import { BookA, Calculator, Globe2, Landmark, Languages, MapPin, UtensilsCrossed, Zap, type LucideIcon } from 'lucide-react';
import type { Topic } from './types';

/** Icon + màu nhấn cho từng chủ đề (màu là tên token: violet, pink, sky, ...). */
const ICONS: Record<string, [LucideIcon, string]> = {
  toan: [Calculator, 'violet'],
  'phan-xa': [Zap, 'pink'],
  'thanh-pho-viet-nam': [MapPin, 'sky'],
  'am-thuc-viet-nam': [UtensilsCrossed, 'orange'],
  'ky-quan-the-gioi': [Landmark, 'yellow'],
  'tieng-viet': [BookA, 'mint'],
  'tieng-anh': [Languages, 'sky'],
};

export const topicLook = (slug: string): [LucideIcon, string] => ICONS[slug] ?? [Globe2, 'violet'];
export const topicKind = (t: Topic) => (t.kind === 'bank' ? 'Kiến thức' : t.kind === 'math' ? 'Tính nhẩm' : 'Phản xạ & kiềm chế');
