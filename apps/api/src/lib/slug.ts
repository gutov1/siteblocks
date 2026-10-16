const RU: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l",
  м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh",
  щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

/** Транслитерация и приведение к виду «латиница-цифры-дефис». */
export function slugify(input: string, maxLength = 50): string {
  return input
    .toLowerCase()
    .split("")
    .map((ch) => RU[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

/** Поддомены, которые нельзя выдать пользователю. */
export const RESERVED_SUBDOMAINS = new Set(["www", "api", "app", "admin", "mail", "static", "cdn", "help", "docs"]);

/** BR-7: поддомен — латиница, цифры и дефис, 3–63 символа, не начинается и не заканчивается дефисом. */
export function isValidSubdomain(value: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(value) && !RESERVED_SUBDOMAINS.has(value);
}

/** Слаг страницы в адресе: латиница, цифры и дефис; "index" — главная страница. */
export function isValidPageSlug(value: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/.test(value);
}
