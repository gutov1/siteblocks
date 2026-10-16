import { createBlock, type Block, type SiteTheme } from "@siteblocks/blocks";

/** Блок из библиотеки с переопределенными значениями полей. */
function b(type: string, props: Record<string, unknown> = {}): Block {
  const block = createBlock(type);
  return { ...block, props: { ...block.props, ...props } };
}

export interface TemplateSeed {
  name: string;
  category: string;
  isPremium: boolean;
  content: {
    theme: Partial<SiteTheme>;
    pages: { title: string; slug: string; content: Block[]; seo?: Record<string, string> }[];
  };
}

const footer = (name: string) => b("footer", { text: `© 2026 ${name}` });

export const TEMPLATES: TemplateSeed[] = [
  {
    name: "Салон красоты",
    category: "Красота и здоровье",
    isPremium: false,
    content: {
      theme: { primary: "#c2255c", surface: "#fff0f6", font: "geometric", radius: 16 },
      pages: [
        {
          title: "Главная",
          slug: "index",
          seo: { title: "Салон красоты «Лотос»", description: "Стрижки, окрашивание, маникюр и уход за кожей. Онлайн-запись." },
          content: [
            b("header", {
              logo: "Лотос",
              links: [
                { label: "Услуги", url: "#services" },
                { label: "Мастера", url: "#team" },
                { label: "Цены", url: "/uslugi/" },
                { label: "Контакты", url: "#contacts" },
              ],
              buttonText: "Записаться",
              buttonUrl: "#form",
            }),
            b("hero", {
              title: "Красота, которой\nхочется делиться",
              subtitle: "Стрижки, окрашивание, маникюр и уход за кожей в уютном салоне в центре города",
              buttonText: "Записаться онлайн",
              buttonUrl: "#form",
            }),
            b("features", {
              title: "Наши услуги",
              items: [
                { icon: "✂️", title: "Стрижки и укладки", text: "Женские, мужские и детские стрижки любой сложности" },
                { icon: "🎨", title: "Окрашивание", text: "Сложное окрашивание, тонирование и уход за цветом" },
                { icon: "💅", title: "Маникюр", text: "Аппаратный маникюр, покрытие гель-лаком, дизайн" },
              ],
            }),
            b("team", { title: "Наши мастера" }),
            b("testimonials", { title: "Отзывы гостей" }),
            b("form", { title: "Запись в салон", buttonText: "Записаться" }),
            b("contacts", { title: "Как нас найти" }),
            footer("Салон красоты «Лотос»"),
          ],
        },
        {
          title: "Цены",
          slug: "uslugi",
          seo: { title: "Цены — салон красоты «Лотос»", description: "Стоимость стрижек, окрашивания и маникюра" },
          content: [
            b("header", {
              logo: "Лотос",
              links: [
                { label: "Главная", url: "/" },
                { label: "Цены", url: "/uslugi/" },
              ],
              buttonText: "Записаться",
              buttonUrl: "/#form",
            }),
            b("prices", {
              title: "Цены на услуги",
              items: [
                { name: "Женская стрижка", note: "с укладкой", price: "1 800 ₽" },
                { name: "Мужская стрижка", note: "30 минут", price: "900 ₽" },
                { name: "Окрашивание в один тон", note: "средняя длина", price: "3 500 ₽" },
                { name: "Маникюр с покрытием", note: "гель-лак", price: "1 600 ₽" },
              ],
            }),
            b("cta", { title: "Готовы к преображению?", buttonText: "Записаться", buttonUrl: "/#form" }),
            footer("Салон красоты «Лотос»"),
          ],
        },
      ],
    },
  },
  {
    name: "Кофейня",
    category: "Кафе и рестораны",
    isPremium: false,
    content: {
      theme: { primary: "#8a5a3c", text: "#2b2118", surface: "#f8f1e7", font: "serif", radius: 8 },
      pages: [
        {
          title: "Главная",
          slug: "index",
          seo: { title: "Кофейня «Зерно»", description: "Свежая обжарка, домашняя выпечка и завтраки весь день" },
          content: [
            b("header", {
              logo: "Зерно",
              links: [
                { label: "О нас", url: "#about" },
                { label: "Меню", url: "#prices" },
                { label: "Контакты", url: "#contacts" },
              ],
              buttonText: "Позвонить",
              buttonUrl: "tel:+79000000000",
            }),
            b("hero", {
              title: "Кофе, ради которого\nпросыпаешься",
              subtitle: "Свежая обжарка, домашняя выпечка и завтраки весь день",
              buttonText: "Посмотреть меню",
              buttonUrl: "#prices",
            }),
            b("text", {
              title: "О нас",
              text: "Мы обжариваем зерно сами и знаем каждого фермера, у которого его покупаем. Заходите на чашку капучино и свежий круассан.",
            }),
            b("gallery", { title: "Атмосфера" }),
            b("prices", {
              title: "Меню",
              items: [
                { name: "Эспрессо", note: "30 мл", price: "150 ₽" },
                { name: "Капучино", note: "300 мл", price: "250 ₽" },
                { name: "Раф ванильный", note: "350 мл", price: "290 ₽" },
                { name: "Круассан с миндалем", note: "", price: "220 ₽" },
              ],
              note: "Альтернативное молоко — без доплаты",
            }),
            b("contacts", { title: "Ждем в гости", hours: "Ежедневно 8:00–22:00" }),
            footer("Кофейня «Зерно»"),
          ],
        },
      ],
    },
  },
  {
    name: "Репетитор",
    category: "Образование",
    isPremium: false,
    content: {
      theme: { primary: "#2b8a3e", surface: "#ebfbee", font: "humanist", radius: 12 },
      pages: [
        {
          title: "Главная",
          slug: "index",
          seo: { title: "Репетитор по математике — подготовка к ЕГЭ и ОГЭ", description: "Индивидуальные занятия онлайн и очно" },
          content: [
            b("header", {
              logo: "Математика с Анной",
              links: [
                { label: "Как проходят занятия", url: "#steps" },
                { label: "Стоимость", url: "#prices" },
                { label: "Вопросы", url: "#faq" },
              ],
              buttonText: "Пробное занятие",
              buttonUrl: "#form",
            }),
            b("hero", {
              title: "Подготовка к ЕГЭ и ОГЭ\nпо математике",
              subtitle: "Индивидуальные занятия онлайн и очно. Средний балл учеников — 82",
              buttonText: "Записаться на пробное занятие",
              buttonUrl: "#form",
              align: "left",
            }),
            b("steps", {
              title: "Как проходят занятия",
              items: [
                { title: "Диагностика", text: "Бесплатное пробное занятие и определение уровня" },
                { title: "План", text: "Индивидуальная программа под цель и сроки" },
                { title: "Практика", text: "Разбор заданий и домашние работы с проверкой" },
                { title: "Результат", text: "Пробные экзамены и уверенность на настоящем" },
              ],
            }),
            b("prices", {
              title: "Стоимость",
              items: [
                { name: "Пробное занятие", note: "45 минут", price: "Бесплатно" },
                { name: "Индивидуальное занятие", note: "60 минут", price: "1 500 ₽" },
                { name: "Абонемент на 8 занятий", note: "экономия 10 %", price: "10 800 ₽" },
              ],
            }),
            b("faq", {
              title: "Частые вопросы",
              items: [
                { q: "Занятия проходят онлайн?", a: "Да, по видеосвязи с интерактивной доской. Возможны и очные занятия." },
                { q: "С какого класса вы занимаетесь?", a: "С 5 по 11 класс, а также со студентами первого курса." },
              ],
            }),
            b("form", { title: "Запись на пробное занятие" }),
            footer("Математика с Анной"),
          ],
        },
      ],
    },
  },
  {
    name: "Ремонт и услуги",
    category: "Услуги",
    isPremium: false,
    content: {
      theme: { primary: "#b4430b", surface: "#fff4e6", font: "system", radius: 6, spacing: "compact" },
      pages: [
        {
          title: "Главная",
          slug: "index",
          seo: { title: "Ремонт квартир под ключ", description: "Ремонт квартир и офисов с гарантией 2 года и фиксированной сметой" },
          content: [
            b("header", {
              logo: "МастерДом",
              links: [
                { label: "Услуги", url: "#services" },
                { label: "Этапы", url: "#steps" },
                { label: "О компании", url: "/o-kompanii/" },
              ],
              buttonText: "Рассчитать стоимость",
              buttonUrl: "#form",
            }),
            b("hero", {
              title: "Ремонт квартир под ключ\nс фиксированной сметой",
              subtitle: "Гарантия 2 года, собственная бригада, работаем по договору",
              buttonText: "Рассчитать стоимость",
              buttonUrl: "#form",
            }),
            b("features", {
              title: "Что мы делаем",
              columns: "4",
              items: [
                { icon: "🧱", title: "Черновые работы", text: "Демонтаж, стяжка, штукатурка" },
                { icon: "🔌", title: "Электрика", text: "Проводка, щиты, освещение" },
                { icon: "🚿", title: "Сантехника", text: "Разводка труб, установка техники" },
                { icon: "🎨", title: "Отделка", text: "Покраска, обои, плитка, ламинат" },
              ],
            }),
            b("steps", { title: "Как мы работаем" }),
            b("form", { title: "Рассчитать стоимость ремонта", buttonText: "Получить расчет" }),
            b("contacts", { title: "Контакты" }),
            footer("МастерДом"),
          ],
        },
        {
          title: "О компании",
          slug: "o-kompanii",
          seo: { title: "О компании МастерДом", description: "Команда, опыт и гарантии" },
          content: [
            b("header", { logo: "МастерДом", links: [{ label: "Главная", url: "/" }], buttonText: "Рассчитать стоимость", buttonUrl: "/#form" }),
            b("text", { title: "О компании", text: "Мы делаем ремонт с 2012 года. За это время сдали более 400 объектов в городе и пригородах." }),
            b("team", { title: "Руководство" }),
            b("testimonials", { title: "Отзывы заказчиков" }),
            footer("МастерДом"),
          ],
        },
      ],
    },
  },
  {
    name: "Портфолио дизайнера",
    category: "Портфолио",
    isPremium: true,
    content: {
      theme: { primary: "#1971c2", text: "#e9ecef", background: "#16191d", surface: "#22272e", font: "geometric", radius: 4, spacing: "airy" },
      pages: [
        {
          title: "Главная",
          slug: "index",
          seo: { title: "Портфолио — графический дизайнер", description: "Айдентика, упаковка и сайты для малого бизнеса" },
          content: [
            b("header", {
              logo: "Илья Соколов",
              links: [
                { label: "Работы", url: "#gallery" },
                { label: "Отзывы", url: "#reviews" },
                { label: "Контакты", url: "#contacts" },
              ],
              buttonText: "Обсудить проект",
              buttonUrl: "#contacts",
            }),
            b("hero", {
              title: "Дизайн, который\nпродает",
              subtitle: "Айдентика, упаковка и сайты для малого бизнеса",
              buttonText: "Смотреть работы",
              buttonUrl: "#gallery",
              align: "left",
              dark: false,
            }),
            b("gallery", { title: "Избранные работы" }),
            b("testimonials", { title: "Что говорят клиенты" }),
            b("cta", { title: "Есть задача?", text: "Расскажите о проекте — отвечу в течение дня", buttonText: "Написать", buttonUrl: "#contacts" }),
            b("contacts", { title: "Контакты", address: "Работаю удаленно", hours: "Пн–Пт 10:00–19:00" }),
            footer("Илья Соколов"),
          ],
        },
      ],
    },
  },
];
