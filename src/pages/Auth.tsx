
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useLanguage } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";

const Auth = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;
        toast.success(t("Registration successful! Please check your email."));
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        navigate("/");
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Add translations for Auth page if they don't exist in i18n
  const authTranslations = {
    signIn: isSignUp ? "Sign Up" : "Sign In",
    welcomeBack: isSignUp ? "Create your account" : "Welcome back",
    email: "Email",
    password: "Password",
    loading: "Loading...",
    alreadyHaveAccount: "Already have an account? Sign in",
    needAccount: "Need an account? Sign up",
  };

  // Use proper translations or fallback to local values
  const getTranslation = (key: string) => {
    const translation = t(key);
    // Check if the translation is the same as the key (meaning it wasn't translated)
    return translation === key ? authTranslations[key as keyof typeof authTranslations] : translation;
  };

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header showBackButton={true} showTabs={false} showSettingsButton={false} />
      <main className="container mx-auto px-4 py-6">
        <div className="max-w-md mx-auto space-y-6">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-2">
              {getTranslation(isSignUp ? "signUp" : "signIn")}
            </h1>
            <p className="text-muted-foreground">
              {getTranslation(isSignUp ? "createAccount" : "welcomeBack")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{getTranslation("email")}</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{getTranslation("password")}</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading
                ? getTranslation("loading")
                : getTranslation(isSignUp ? "signUp" : "signIn")}
            </Button>
          </form>

          <div className="text-center">
            <Button
              variant="link"
              onClick={() => setIsSignUp(!isSignUp)}
              className="text-[#FF7F51]"
            >
              {getTranslation(isSignUp ? "alreadyHaveAccount" : "needAccount")}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Auth;
