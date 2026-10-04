import { useParams, Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import MainNav from "@/components/MainNav";
import { useLanguage } from '@/i18n';

// Load all release notes at build time as raw text
const releaseFiles = import.meta.glob("/docs/releases/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const releases = Object.entries(releaseFiles)
  .map(([path, content]) => ({
    date: path.split("/").pop()!.replace(/\.md$/, ""),
    content,
  }))
  .sort((a, b) => b.date.localeCompare(a.date));

const ReleaseNote = () => {
  const { language } = useLanguage();
  const de = language === 'de';
  const { date } = useParams<{ date: string }>();

  if (!date) {
    return (
      <div className="min-h-screen bg-background">
        <MainNav />
        <div className="container max-w-3xl mx-auto py-10 px-4">
          <h1 className="text-3xl font-bold mb-6">{de ? 'Versionshinweise' : 'Release notes'}</h1>
          <ul className="space-y-2">
            {releases.map((r) => (
              <li key={r.date}>
                <Link to={`/releases/${r.date}`} className="text-primary hover:underline">
                  {r.date}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const release = releases.find((r) => r.date === date);
  if (!release) {
    return (
      <div className="min-h-screen bg-background">
        <MainNav />
        <div className="container max-w-3xl mx-auto py-10 px-4">
          <h1 className="text-2xl font-bold mb-4">{de ? `Version ${date} nicht gefunden` : `Release ${date} not found`}</h1>
          <Link to="/releases" className="text-primary hover:underline">← {de ? 'Alle Versionen' : 'All releases'}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <div className="container max-w-3xl mx-auto py-10 px-4">
        <Link to="/releases" className="text-sm text-muted-foreground hover:underline">
          ← {de ? 'Alle Versionen' : 'All releases'}
        </Link>
        <article className="prose prose-neutral dark:prose-invert max-w-none mt-4
          prose-headings:font-bold prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl
          prose-a:text-primary prose-code:text-primary prose-pre:bg-muted">
          <ReactMarkdown>{release.content}</ReactMarkdown>
        </article>
      </div>
    </div>
  );
};

export default ReleaseNote;
