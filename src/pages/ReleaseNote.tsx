import { useParams, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import MainNav from "@/components/MainNav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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

const RELEASES_PASSWORD = "54433221";
const STORAGE_KEY = "releases_gate_ok";

const PasswordGate = ({ onOk }: { onOk: () => void }) => {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value === RELEASES_PASSWORD) {
      sessionStorage.setItem(STORAGE_KEY, "1");
      onOk();
    } else {
      setError(true);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <div className="container max-w-sm mx-auto py-16 px-4">
        <h1 className="text-2xl font-bold mb-2">Release notes</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Введите пароль для доступа к странице релизов.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <Input
            type="password"
            autoFocus
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
            }}
            placeholder="Пароль"
          />
          {error && <div className="text-sm text-destructive">Неверный пароль</div>}
          <Button type="submit" className="w-full">
            Войти
          </Button>
        </form>
      </div>
    </div>
  );
};

const ReleaseNote = () => {
  const { date } = useParams<{ date: string }>();
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    setUnlocked(sessionStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  if (!unlocked) {
    return <PasswordGate onOk={() => setUnlocked(true)} />;
  }

  if (!date) {
    return (
      <div className="min-h-screen bg-background">
        <MainNav />
        <div className="container max-w-3xl mx-auto py-10 px-4">
          <h1 className="text-3xl font-bold mb-6">Release notes</h1>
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
          <h1 className="text-2xl font-bold mb-4">Release {date} not found</h1>
          <Link to="/releases" className="text-primary hover:underline">← All releases</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <div className="container max-w-3xl mx-auto py-10 px-4">
        <Link to="/releases" className="text-sm text-muted-foreground hover:underline">
          ← All releases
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
