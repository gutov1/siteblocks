export interface ColorPalette {
  id: string;
  name: string;
  primary: string;
  text: string;
  background: string;
  surface: string;
}

/**
 * Готовые гармоничные бизнес-палитры в 1 клик (кофейня, шоурум одежды, эко, темная тема и т.д.).
 */
export const COLOR_PALETTES: readonly ColorPalette[] = [
  {
    id: 'craftum-blue',
    name: 'Технологичный синий',
    primary: '#0773f2',
    text: '#0f172a',
    background: '#ffffff',
    surface: '#f8fafc',
  },
  {
    id: 'coffee-warm',
    name: 'Кофейня и выпечка (Bean & Bloom)',
    primary: '#8a5a3c',
    text: '#2b2118',
    background: '#faf6f0',
    surface: '#f3ebdf',
  },
  {
    id: 'fashion-minimal',
    name: 'Шоурум одежды (FORMA)',
    primary: '#18181b',
    text: '#09090b',
    background: '#ffffff',
    surface: '#f4f4f5',
  },
  {
    id: 'nature-green',
    name: 'Эко и цветы (FLORA)',
    primary: '#16a34a',
    text: '#14532d',
    background: '#f0fdf4',
    surface: '#dcfce7',
  },
  {
    id: 'dark-luxury',
    name: 'Премиум темная тема',
    primary: '#eab308',
    text: '#f8fafc',
    background: '#09090b',
    surface: '#18181b',
  },
  {
    id: 'rose-beauty',
    name: 'Салон красоты и спа',
    primary: '#db2777',
    text: '#2e1065',
    background: '#fff1f2',
    surface: '#ffe4e6',
  },
  {
    id: 'warm-bistro',
    name: 'Ресторан и пицца (Gusto)',
    primary: '#ea580c',
    text: '#1c1917',
    background: '#fffbeb',
    surface: '#fef3c7',
  },
  {
    id: 'nordic-slate',
    name: 'Скандинавский сланец',
    primary: '#0284c7',
    text: '#1e293b',
    background: '#f8fafc',
    surface: '#e2e8f0',
  },
];

/** Набор быстрых популярных оттенков для быстрого выбора */
export const COLOR_SWATCHES = [
  '#0773f2',
  '#8a5a3c',
  '#18181b',
  '#16a34a',
  '#db2777',
  '#ea580c',
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#0f172a',
  '#334155',
  '#64748b',
  '#ffffff',
  '#f8fafc',
  '#09090b',
];
