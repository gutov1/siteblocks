export interface BlockStyleOverrides {
  customBg?: string;
  customTextColor?: string;
  paddingTop?: number;
  paddingBottom?: number;
  containerWidth?: "100%" | "boxed";
}

/** Экземпляр блока на странице. Страница хранит массив блоков в pages.content (JSONB). */
export interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
  /** Код блока в стиле Tilda (например, CR01, ST100, BF502N) */
  code?: string;
  /** Индивидуальные стили блока (фон, цвет текста, отступы) */
  styles?: BlockStyleOverrides;
  /** FR5-2: скрытие блока для типа устройства */
  hidden?: { desktop?: boolean; mobile?: boolean };
}

export type FontPreset = "system" | "humanist" | "geometric" | "serif";

/** Единый стиль сайта (UC-4, FR4-1). Хранится в sites.settings.theme. */
export interface SiteTheme {
  primary: string;
  text: string;
  background: string;
  surface: string;
  font: FontPreset;
  radius: number;
  spacing: "compact" | "normal" | "airy";
}

export type FieldKind = "text" | "textarea" | "url" | "image" | "color" | "select" | "toggle" | "list";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** для kind = "list": поля одного элемента списка */
  itemFields?: FieldDef[];
  maxItems?: number;
}

export type BlockCategory = "header" | "cover" | "content" | "media" | "commerce" | "forms" | "contacts" | "footer";

export interface RenderContext {
  /** editor: добавляются атрибуты для редактирования текста прямо на холсте; publish: чистый HTML */
  mode: "editor" | "publish";
  siteName: string;
  /** Идентификатор сайта — нужен блоку формы для отправки заявок */
  siteId?: string;
  /** Абсолютный адрес API для отправки форм (работает и у экспортированного сайта) */
  formEndpoint?: string;
  /** Идентификатор текущего блока (заполняется рендерером страницы) */
  blockId?: string;
  /** Есть ли на странице/сайте блоки с товарами и корзиной */
  hasCommerce?: boolean;
}

export interface BlockDefinition {
  type: string;
  /** Код блока в стиле Tilda (CR01, ST100, BF502N и др.) */
  code?: string;
  title: string;
  category: BlockCategory;
  description: string;
  /** SVG-иллюстрация макета блока для визуальной библиотеки */
  previewSvg?: string;
  fields: FieldDef[];
  defaults: Record<string, unknown>;
  /** CSS блока; все селекторы начинаются с класса блока внутри .sb-site */
  css: string;
  render(props: Record<string, unknown>, ctx: RenderContext): string;
}
