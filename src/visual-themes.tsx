import type { CSSProperties } from 'react';
import { useI18n } from './i18n';

export const visualThemes = [
  { id: 'lumos', name: 'Lumos', note: 'Графит', noteEn: 'Graphite', accent: '#ffffff', bg: '#0b0b0d', panel: '#18181c' },
  { id: 'moon', name: 'Moon', note: 'Холодный тёмный', noteEn: 'Cool slate', accent: '#c9d7eb', bg: '#08090c', panel: '#1c2028' },
  { id: 'pulsar', name: 'Pulsar', note: 'Контрастный', noteEn: 'High contrast', accent: '#f4f4f5', bg: '#060607', panel: '#242429' },
  { id: 'spongebob', name: 'Тёплый', note: 'Мягкий тёмный', noteEn: 'Warm dark', accent: '#e2d2b5', bg: '#11100f', panel: '#25221e' },
  { id: 'emerald', name: 'Изумруд', note: 'Лесной мох', noteEn: 'Forest emerald', accent: '#9dd9b8', bg: '#08100c', panel: '#122119' },
  { id: 'nordic', name: 'Северный лёд', note: 'Арктический', noteEn: 'Nordic frost', accent: '#9ec5e8', bg: '#080d14', panel: '#121d2a' },
  { id: 'sakura', name: 'Сакура', note: 'Вечерний шёлк', noteEn: 'Dusk sakura', accent: '#eab8cb', bg: '#120b10', panel: '#21151d' },
  { id: 'amber', name: 'Янтарь', note: 'Тёплый фонарь', noteEn: 'Amber lantern', accent: '#e8c682', bg: '#120e08', panel: '#211a10' },
  { id: 'void', name: 'Аметист', note: 'Ночной индиго', noteEn: 'Amethyst indigo', accent: '#c3b5ee', bg: '#0b0914', panel: '#161226' },
];

export function ThemeGallery({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { lang, t } = useI18n();
  return (
    <section className="visual-theme-gallery">
      <h3>{t('Темы Lumos', 'Lumos Themes')}</h3>
      <p className="muted">
        {t(
          'Бесплатные палитры поверхностей (светлый/тёмный режим и обои настраиваются отдельно).',
          'Surface palettes (light/dark mode and wallpapers can be combined freely).'
        )}
      </p>
      <div className="visual-theme-grid">
        {visualThemes.map((theme) => (
          <button
            type="button"
            aria-pressed={value === theme.id}
            key={theme.id}
            onClick={() => onChange(theme.id)}
            style={{
              borderColor: value === theme.id ? theme.accent : 'var(--edge)',
              color: 'var(--ink)',
              background: 'var(--surface)',
            }}
          >
            <span
              className="theme-swatch"
              aria-hidden="true"
              style={
                {
                  '--swatch-bg': theme.bg,
                  '--swatch-panel': theme.panel,
                  '--swatch-accent': theme.accent,
                } as CSSProperties
              }
            />
            <strong>{theme.name}</strong>
            <small>{lang === 'en' ? theme.noteEn : theme.note}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
