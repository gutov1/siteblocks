/** Ошибка с HTTP-статусом: бросается из сервисов и превращается в ответ в обработчике ошибок (app.ts). */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** машиночитаемый код, по которому интерфейс может показать особое сообщение */
    public readonly code?: string,
  ) {
    super(message);
  }
}

export const notFound = (what = "Объект") => new HttpError(404, `${what} не найден`);
