/**
 * Адрес опубликованного сайта. Локально сайты отдает сервер API на порту 3000 по адресам
 * вида http://<поддомен>.localhost:3000 (браузеры направляют *.localhost на этот компьютер).
 * При развертывании в интернете адрес будет https://<поддомен>.<домен платформы>.
 */
export function publishedSiteUrl(subdomain: string): string {
  const { protocol, hostname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return `${protocol}//${subdomain}.localhost:3000`;
  const base = hostname.replace(/^app\./, '');
  return `${protocol}//${subdomain}.${base}`;
}
