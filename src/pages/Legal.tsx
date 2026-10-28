import { useParams } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";
import { Button } from '@/components/ui/button';
import { openCookieSettings } from '@/lib/analyticsConsent';
import PolicyNav, { POLICY_SECTIONS, usePolicyLanguage, type SectionId } from '@/components/PolicyNav';

const text: Record<SectionId, { ru: string; en: string; es: string; de: string }> = {
  terms: {
    de: `Letzte Aktualisierung: 28. Oktober 2026.

1. Allgemeines
Mit der Nutzung von PlanVIA (dem „Dienst“) stimmst du diesen Bedingungen zu. Der Dienst wird von RASPOPOV IAROSLAV unter dem Handelsnamen PlanVIA mit steuerlichem Sitz in Alicante, Spanien, für Verbraucher und Unternehmen betrieben.

2. Konto
Für die meisten Funktionen ist ein Konto erforderlich. Du verpflichtest dich, korrekte Angaben zu machen und deine Zugangsdaten sicher aufzubewahren.

3. Abonnement und Zahlung
Kostenlos: 1 Plan für Gäste, 5 Pläne für registrierte Nutzer.
PlanVIA Plus: 4,99 € für 1 Monat, 10,99 € für 3 Monate oder 29,99 € für 1 Jahr, unbegrenzt viele Pläne. Der gesamte Betrag wird zu Beginn jedes gewählten Abrechnungszeitraums abgebucht.
Zahlungen werden über Stripe abgewickelt. Das Abonnement verlängert sich automatisch bis zur Kündigung.

4. Widerrufsrecht (14 Tage)
Gemäß EU-Richtlinie 2011/83/EU können Verbraucher binnen 14 Tagen nach dem Kauf vom Abonnement zurücktreten, sofern der Dienst nicht genutzt wurde. Einzelheiten findest du unter „Rückerstattungen“.

5. Haftung
Der Dienst wird „wie besehen“ bereitgestellt. Wir garantieren nicht die Richtigkeit sämtlicher Ortsdaten und übernehmen keine Haftung für Entscheidungen anhand vorgeschlagener Reiserouten.

6. Anwendbares Recht
Es gelten spanisches Recht und EU-Recht. Zwingende Verbraucherschutzrechte und die gesetzlich zuständigen Gerichte bleiben unberührt.`,
    ru: `Последнее обновление: 28 октября 2026 г.

1. Общие положения
Используя сервис PlanVIA (далее — «Сервис»), вы соглашаетесь с настоящими Условиями.
Сервис предоставляется RASPOPOV IAROSLAV под торговым названием PlanVIA, налоговый адрес: Аликанте, Испания, физическим и юридическим лицам.

2. Аккаунт
Для большинства функций требуется регистрация. Вы обязуетесь предоставлять достоверные данные и нести ответственность за сохранность пароля.

3. Подписка и оплата
Бесплатный план: 1 план для гостей, 5 планов для зарегистрированных пользователей.
Подписка PlanVIA Plus: 4,99€ за 1 месяц, 10,99€ за 3 месяца или 29,99€ за 1 год, безлимитное количество планов. Полная сумма списывается в начале каждого выбранного периода подписки.
Оплата проводится через Stripe. Подписка продлевается автоматически до отмены.

4. Право на отказ (14 дней)
В соответствии с Директивой ЕС 2011/83/EU у потребителей есть 14 дней на отказ от подписки с момента покупки, если сервис не использовался. Подробности — в Возврате.

5. Ограничение ответственности
Сервис предоставляется «как есть». Мы не гарантируем актуальность всех данных о местах и не несём ответственности за решения, принятые на основе предложенных маршрутов.

6. Применимое право
Применяется законодательство Испании и ЕС. Обязательные права потребителей и установленная законом подсудность сохраняются.`,
    en: `Last updated: October 28, 2026.

1. General
By using PlanVIA (the "Service") you agree to these Terms. The Service is operated by RASPOPOV IAROSLAV under the trade name PlanVIA, with tax address in Alicante, Spain, for both consumers and businesses.

2. Account
Most features require an account. You agree to provide accurate information and keep your credentials secure.

3. Subscription & payment
Free tier: 1 plan for guests, 5 plans for registered users.
PlanVIA Plus: €4.99 for 1 month, €10.99 for 3 months or €29.99 for 1 year, unlimited plans. The full amount is charged at the start of each selected subscription period.
Payments are processed by Stripe. Subscriptions renew automatically until cancelled.

4. Right of withdrawal (14 days)
Under EU Directive 2011/83/EU consumers have 14 days to withdraw from a purchased subscription if the Service was not used. Details in the Refund section.

5. Liability
The Service is provided "as is". We do not warrant the accuracy of all place data and accept no liability for decisions made based on suggested itineraries.

6. Governing law
Spanish and EU law applies. Mandatory consumer protections and legally competent courts remain unaffected.`,
    es: `Última actualización: 28 de octubre de 2026.

1. General
Al usar PlanVIA (el "Servicio") aceptas estos Términos. El Servicio lo presta RASPOPOV IAROSLAV bajo el nombre comercial PlanVIA, con domicilio fiscal en Alicante, España.

2. Cuenta
La mayoría de funciones requieren cuenta. Debes proporcionar datos veraces y mantener tus credenciales seguras.

3. Suscripción y pago
Gratis: 1 plan para invitados, 5 para usuarios registrados.
PlanVIA Plus: 4,99€ por 1 mes, 10,99€ por 3 meses o 29,99€ por 1 año, planes ilimitados. El importe total se cobra al inicio de cada período de suscripción elegido.
Los pagos se procesan con Stripe y se renuevan automáticamente hasta su cancelación.

4. Derecho de desistimiento (14 días)
Conforme a la Directiva UE 2011/83/UE, los consumidores tienen 14 días para desistir si el Servicio no se ha utilizado.

5. Responsabilidad
El Servicio se presta "tal cual". No garantizamos la exactitud total de los datos y no asumimos responsabilidad por decisiones basadas en los itinerarios.

6. Ley aplicable
Se aplican las leyes de España y la UE, sin perjuicio de los derechos imperativos de los consumidores y de los tribunales legalmente competentes.`,
  },
  privacy: {
    de: `Letzte Aktualisierung: 28. Oktober 2026.

Verantwortlicher: RASPOPOV IAROSLAV (PlanVIA), Alicante, Spanien. NIE: Z1880067Y. E-Mail: info@yourplanvia.com.

Erhobene Daten:
• Konto: E-Mail, Name, optionale Telefonnummer.
• Technik: gehashte IP-Adresse, Browser-Fingerabdruck, Sprache, Land.
• Nutzung: erstellte Pläne, hinzugefügte Orte, Aufrufstatistiken.
• Zahlungen: werden von Stripe verarbeitet; wir speichern nur den Abonnementstatus.

Rechtsgrundlagen (Art. 6 DSGVO):
• Vertrag – zur Bereitstellung des Dienstes.
• Einwilligung – für Analyse und Marketing (über den Cookie-Banner verwaltbar).
• Berechtigtes Interesse – zur Missbrauchsprävention (Anfragelimits).

Aufbewahrung: Kontodaten bis zur Löschung; Protokolle zu Limits 90 Tage.
Unterauftragsverarbeiter: Supabase (Hosting in der EU), Google Maps, OpenAI, Stripe.

Deine Rechte (Art. 15–22 DSGVO): Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit, Widerspruch.
Anfragen: info@yourplanvia.com. Beschwerden: bei der zuständigen nationalen Aufsichtsbehörde.

Dein Konto kannst du im Profil oder per Anfrage an info@yourplanvia.com löschen.`,
    ru: `Последнее обновление: 28 октября 2026 г.

Контролёр данных: RASPOPOV IAROSLAV (PlanVIA), Аликанте, Испания. NIE: Z1880067Y. Email: info@yourplanvia.com.

Какие данные мы собираем:
• Аккаунт: email, имя, опциональный телефон.
• Технические: IP (в виде хэша), браузерный отпечаток, язык, страна.
• Использование: созданные планы, добавленные места, статистика просмотров.
• Платёжные: обрабатываются Stripe; мы храним только статус подписки.

Правовые основания (GDPR ст. 6):
• Договор — для предоставления Сервиса.
• Согласие — для аналитики и маркетинга (управляется в Cookie-баннере).
• Законный интерес — защита от злоупотреблений (rate limit).

Хранение: данные аккаунта — до удаления; логи лимитов — 90 дней.
Передача третьим лицам: Supabase (хостинг, ЕС), Google Maps (геоданные), OpenAI (генерация), Stripe (платежи).

Ваши права (GDPR ст. 15-22):
доступ, исправление, удаление, ограничение, переносимость, возражение.
Запросы: info@yourplanvia.com. Жалоба — в национальный надзорный орган.

Удаление аккаунта доступно в Профиле, либо по запросу на info@yourplanvia.com.`,
    en: `Last updated: October 28, 2026.

Data Controller: RASPOPOV IAROSLAV (PlanVIA), Alicante, Spain. NIE: Z1880067Y. Email: info@yourplanvia.com.

Data we collect:
• Account: email, name, optional phone.
• Technical: hashed IP, browser fingerprint, language, country.
• Usage: created plans, added places, view stats.
• Payments: processed by Stripe; we only store subscription status.

Legal bases (GDPR Art. 6):
• Contract — to deliver the Service.
• Consent — for analytics and marketing (managed via Cookie banner).
• Legitimate interest — abuse prevention (rate-limit).

Retention: account data until deletion; limit logs 90 days.
Sub-processors: Supabase (EU hosting), Google Maps, OpenAI, Stripe.

Your rights (GDPR Art. 15-22): access, rectification, erasure, restriction, portability, objection.
Requests: info@yourplanvia.com. Complaint: your national supervisory authority.

Account deletion is available in Profile or via info@yourplanvia.com.`,
    es: `Última actualización: 28 de octubre de 2026.

Responsable: RASPOPOV IAROSLAV (PlanVIA), Alicante, España. NIE: Z1880067Y. Email: info@yourplanvia.com.

Datos que recopilamos:
• Cuenta: email, nombre, teléfono opcional.
• Técnicos: IP cifrada (hash), huella del navegador, idioma, país.
• Uso: planes creados, lugares añadidos, estadísticas.
• Pagos: procesados por Stripe; solo guardamos el estado de la suscripción.

Bases legales (RGPD art. 6): contrato, consentimiento, interés legítimo.
Conservación: datos de cuenta hasta eliminación; logs 90 días.
Subencargados: Supabase, Google Maps, OpenAI, Stripe.

Derechos (RGPD art. 15-22): acceso, rectificación, supresión, oposición, portabilidad.
Solicitudes: info@yourplanvia.com.`,
  },
  cookies: {
    de: `Wir verwenden nur wenige Cookies:
• Unbedingt erforderliche – für Anmeldung und Sicherheit.
• Analyse-Cookies – nur mit deiner Einwilligung (Cookie-Banner).

Du kannst deine Auswahl jederzeit über den Link „Cookies“ in der Fußzeile ändern.`,
    ru: `Мы используем минимальный набор cookie:
• Технические (обязательные) — авторизация, безопасность.
• Аналитические — только с вашего согласия (cookie-баннер).

Управление: вы можете изменить выбор в любой момент через ссылку «Cookies» в подвале.`,
    en: `We use a minimal set of cookies:
• Strictly necessary — authentication, security.
• Analytics — only with your consent (cookie banner).

You may change your choice anytime via the "Cookies" link in the footer.`,
    es: `Usamos un conjunto mínimo de cookies:
• Estrictamente necesarias — autenticación, seguridad.
• Analíticas — solo con tu consentimiento.

Puedes cambiar tu elección en cualquier momento desde "Cookies" en el pie.`,
  },
  refund: {
    de: `Nach EU-Verbraucherrecht kannst du innerhalb von 14 Tagen nach dem Kauf vom Abonnement zurücktreten, sofern du die Funktionen von PlanVIA Plus nicht genutzt hast.
Sende eine Anfrage mit deiner Konto-E-Mail und dem Zahlungsdatum an info@yourplanvia.com. Die Rückzahlung erfolgt innerhalb von 14 Tagen auf das ursprüngliche Zahlungsmittel.`,
    ru: `В соответствии с законом ЕС о правах потребителей вы можете отказаться от подписки в течение 14 дней с момента покупки, если функции PlanVIA Plus не использовались.
Запросы возврата: info@yourplanvia.com с указанием email и даты оплаты. Возврат — на исходный способ оплаты в течение 14 дней.`,
    en: `Under EU consumer law you may withdraw within 14 days of purchase, provided that PlanVIA Plus features have not been used.
Email info@yourplanvia.com with your account email and payment date. Refunds are issued to the original payment method within 14 days.`,
    es: `Conforme al derecho de consumo de la UE, dispones de 14 días para desistir si no has utilizado las funciones de PlanVIA Plus.
Solicitudes: info@yourplanvia.com indicando email y fecha de pago. El reembolso se realiza al método original en 14 días.`,
  },
  imprint: {
    de: `Impressum (LSSI-CE)
Inhaber: RASPOPOV IAROSLAV
Handelsname: PlanVIA
NIE: Z1880067Y
Steuerlicher Sitz: Alicante, Spanien
E-Mail: info@yourplanvia.com
Abonnementpreise enthalten spanische MwSt. (IVA); Zahlungen werden über Stripe abgewickelt.`,
    ru: `Правовая информация (LSSI-CE)
Владелец: RASPOPOV IAROSLAV
Торговое название: PlanVIA
NIE: Z1880067Y
Налоговый адрес: Аликанте, Испания
Email: info@yourplanvia.com
Цены подписки включают IVA; платежи обрабатывает Stripe.`,
    en: `Legal notice (LSSI-CE)
Owner: RASPOPOV IAROSLAV
Trade name: PlanVIA
NIE: Z1880067Y
Tax address: Alicante, Spain
Email: info@yourplanvia.com
Subscription prices include Spanish VAT (IVA); payments are processed by Stripe.`,
    es: `Aviso legal (LSSI-CE)
Titular: RASPOPOV IAROSLAV
Nombre comercial: PlanVIA
NIE: Z1880067Y
Domicilio fiscal: Alicante, España
Email: info@yourplanvia.com
Los precios de la suscripción incluyen IVA; los pagos se procesan a través de Stripe.`,
  },
};

const Legal = () => {
  const { section } = useParams<{ section?: string }>();
  const { language } = useLanguage();
  const navLang = usePolicyLanguage();
  const current = (POLICY_SECTIONS.find((s) => s.id === section && s.id !== "about")?.id || "terms") as SectionId;
  const sec = POLICY_SECTIONS.find((s) => s.id === current);
  if (!sec) return null;
  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <main className="container mx-auto px-4 py-10 max-w-5xl grid md:grid-cols-[220px_1fr] gap-8">
        <PolicyNav current={current} />
        <article>
          <h1 className="text-3xl font-bold text-foreground mb-6">{sec[navLang]}</h1>
          <div className="whitespace-pre-line text-foreground/90 leading-relaxed">
            {text[current][navLang]}
          </div>
          {current === 'cookies' && <>
            <p className="mt-6 text-foreground/90">{language === 'ru' ? 'Google Analytics 4: посещения, показы разделов и элементов, клики и переходы. Не передаём имена, email, пароли, текст чата или содержимое поездок. Аналитика включается только с согласия; его можно отозвать ниже.' : language === 'es' ? 'Google Analytics 4: visitas, vistas de áreas y controles, clics y navegación. No enviamos nombres, emails, contraseñas, texto del chat ni contenido de viajes. Solo se activa con tu consentimiento, que puedes retirar abajo.' : language === 'de' ? 'Google Analytics 4: Besuche, Ansichten von Bereichen und Bedienelementen, Klicks und Navigation. Wir senden keine Namen, E-Mails, Passwörter, Chattexte oder Reiseinhalte. Nur mit Einwilligung, die du unten widerrufen kannst.' : 'Google Analytics 4: visits, area and control views, clicks and navigation. We do not send names, emails, passwords, chat text or trip content. Analytics requires consent, which you can withdraw below.'}</p>
            <Button className="mt-4" variant="outline" onClick={openCookieSettings}>{language === 'ru' ? 'Настройки cookies' : language === 'es' ? 'Configuración de cookies' : language === 'de' ? 'Cookie-Einstellungen' : 'Cookie settings'}</Button>
          </>}
        </article>
      </main>
    </div>
  );
};

export default Legal;
