/**
 * Работа с путями к полям вида "items.0.title" — так холст редактора сообщает,
 * какой текст пользователь изменил прямо в блоке.
 */

export function getByPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/** Возвращает НОВЫЙ объект с измененным значением (исходный не меняется — это нужно для истории отмены). */
export function setByPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  if (head === undefined) return obj;
  const isArray = Array.isArray(obj);
  const copy: Record<string, unknown> | unknown[] = isArray
    ? [...(obj as unknown[])]
    : { ...((obj ?? {}) as Record<string, unknown>) };
  const current = (copy as Record<string, unknown>)[head];
  (copy as Record<string, unknown>)[head] = rest.length ? setByPath(current ?? (/^\d+$/.test(rest[0]!) ? [] : {}), rest.join("."), value) : value;
  return copy as T;
}
