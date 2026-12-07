import { BookA, Brain, Calculator, Coins, Compass, Globe2, Landmark, Languages, Lightbulb, MapPin, Sigma, Telescope, UtensilsCrossed, Zap, type LucideIcon } from 'lucide-react';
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
  'kham-pha-the-gioi': [Compass, 'mint'],
  'dieu-thu-vi-quanh-ta': [Lightbulb, 'yellow'],
  'bi-mat-nao-bo': [Brain, 'pink'],
  'su-that-tien-bac': [Coins, 'orange'],
  'bi-an-chua-giai': [Telescope, 'violet'],
  'toan-5-12': [Sigma, 'sky'],
};

/** Chủ đề có công thức LaTeX trong $...$ (hiện bằng KaTeX). */
export const TEX_TOPICS = new Set(['toan-5-12']);

export const topicLook = (slug: string): [LucideIcon, string] => ICONS[slug] ?? [Globe2, 'violet'];
export const topicKind = (t: Topic) => (t.kind === 'bank' ? 'Kiến thức' : t.kind === 'math' ? 'Tính nhẩm' : 'Phản xạ & kiềm chế');
