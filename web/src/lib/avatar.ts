import { Bird, BookOpen, Bot, Cat, Cherry, Coffee, Dog, Fish, Flower2, Gamepad2, Ghost, Music, Panda, Pizza, Rabbit, Rocket,
  Snail, Sprout, Squirrel, Star, Sun, Turtle, type LucideIcon } from 'lucide-react';
import { supabase } from './supabase';

export const AVATAR_COLORS = ['#6C47FF', '#FF5FA2', '#FF8A1F', '#0EA5E9', '#16A34A', '#E11D48'];

/** Hình có sẵn (profiles.avatar_icon). Thêm hình: thêm khóa mới, khóa phải khớp ^[a-z0-9-]{1,24}$ (ràng buộc trong DB). */
export const AVATAR_ICONS: Record<string, [LucideIcon, string]> = {
  cat: [Cat, 'mèo'], dog: [Dog, 'chó'], rabbit: [Rabbit, 'thỏ'], panda: [Panda, 'gấu trúc'], bird: [Bird, 'chim'],
  fish: [Fish, 'cá'], turtle: [Turtle, 'rùa'], squirrel: [Squirrel, 'sóc'], snail: [Snail, 'ốc sên'], rocket: [Rocket, 'tên lửa'],
  star: [Star, 'ngôi sao'], sun: [Sun, 'mặt trời'], flower: [Flower2, 'bông hoa'], sprout: [Sprout, 'mầm cây'], cherry: [Cherry, 'anh đào'],
  pizza: [Pizza, 'pizza'], coffee: [Coffee, 'cà phê'], music: [Music, 'nốt nhạc'], book: [BookOpen, 'quyển sách'],
  gamepad: [Gamepad2, 'tay cầm game'], ghost: [Ghost, 'con ma'], bot: [Bot, 'robot'],
};

export type Look = { display_name: string; avatar_color: string; avatar_icon?: string | null; avatar_photo_at?: string | null };

const path = (uid: string) => `${uid}/avatar`;
const urls = new Map<string, Promise<string | null>>();

/** Signed URL của ảnh (bucket riêng tư). null khi không được xem (không cùng nhóm) hoặc lỗi; khi đó hiện hình có sẵn. */
export function photoUrl(uid: string, version: string): Promise<string | null> {
  const key = `${uid}:${version}:${Math.floor(Date.now() / 3_000_000)}`; // URL sống 1 giờ, xin lại mỗi 50 phút
  if (!urls.has(key)) {
    urls.set(key, supabase.storage.from('avatars').createSignedUrl(path(uid), 3600).then(({ data }) => data?.signedUrl ?? null));
  }
  return urls.get(key)!;
}

/** Cắt vuông giữa ảnh, thu về 256px rồi tải lên (ghi đè ảnh cũ). */
export async function uploadPhoto(uid: string, file: File): Promise<void> {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Không đọc được ảnh'))), 'image/webp', 0.85));
  const { error } = await supabase.storage.from('avatars').upload(path(uid), blob, { upsert: true, contentType: blob.type });
  if (error) throw error;
}

export async function removePhoto(uid: string): Promise<void> {
  const { error } = await supabase.storage.from('avatars').remove([path(uid)]);
  if (error) throw error;
}
