import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";

const About = () => {
  const { language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";

  const content = {
    title: isRu ? "О нас" : isEs ? "Sobre nosotros" : isDe ? "Über uns" : "About us",
    body: isRu
      ? `Planvia — это AI-помощник, который собирает персональный план путешествия за минуту.
Мы помогаем путешественникам экономить часы на ресёрче и получать маршрут с проверенными местами, фотографиями и удобной картой.

Команда находится в Европейском союзе, мы соблюдаем GDPR и принципы прозрачности данных.
Связаться: support@yourplanvia.com`
      : isEs
      ? `Planvia es un asistente con IA que crea un plan de viaje personalizado en un minuto.
Ayudamos a los viajeros a ahorrar horas de investigación con rutas verificadas, fotos y un mapa cómodo.

Nuestro equipo está en la Unión Europea, cumplimos con el RGPD y la transparencia de datos.
Contacto: support@yourplanvia.com`
      : isDe ? `Planvia ist ein KI-Assistent, der in einer Minute einen persönlichen Reiseplan erstellt.
Wir helfen Reisenden, Stunden bei der Recherche zu sparen – mit geprüften Orten, Fotos und einer übersichtlichen Karte.

Unser Team sitzt in der Europäischen Union. Wir beachten die DSGVO und setzen auf Transparenz beim Umgang mit Daten.
Kontakt: support@yourplanvia.com`
      : `Planvia is an AI assistant that builds your personalised trip plan in a minute.
We save travellers hours of research with verified places, photos and an easy-to-use map.

Our team is based in the European Union and complies with GDPR and data-transparency principles.
Contact: support@yourplanvia.com`,
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <main className="container mx-auto px-4 py-10 max-w-3xl">
        <h1 className="text-3xl font-bold text-foreground mb-6">{content.title}</h1>
        <article className="prose prose-slate max-w-none whitespace-pre-line text-foreground">
          {content.body}
        </article>
      </main>
    </div>
  );
};

export default About;
