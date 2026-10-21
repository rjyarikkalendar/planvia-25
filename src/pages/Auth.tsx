import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useLanguage } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";
import { Eye, EyeOff, Apple, Loader2 } from "lucide-react";
import { authCopy } from "@/config/authCopy";
import { canSubmitAuth } from "@/lib/authConsent";
import { beginOAuthRegistration, clearOAuthRegistration, completeOAuthRegistration, trackSignUp } from "@/lib/funnelAnalytics";

const getRegistrationErrorMessage = (errorCode?: string, fallbackMessage?: string) => {
  switch (errorCode) {
    case "EMAIL_ALREADY_REGISTERED":
      return "auth.emailAlreadyRegistered";
    case "INVALID_EMAIL":
      return "auth.invalidEmail";
    case "INVALID_PASSWORD":
      return "auth.invalidPassword";
    case "INVALID_NAME":
      return "auth.nameRequired";
    case "INVALID_PHONE":
      return "auth.invalidPhone";
    default:
      return fallbackMessage || "auth.registrationFailed";
  }
};

const getEdgeFunctionErrorMessage = async (error: any) => {
  const context = error?.context;

  if (context instanceof Response) {
    try {
      const body = await context.clone().json();
      if (body?.errorCode) return getRegistrationErrorMessage(body.errorCode);
      if (body?.error) return String(body.error);
    } catch {
      // Fall through to the Supabase SDK error message below.
    }
  }

  return getRegistrationErrorMessage(undefined, error?.message);
};

const Auth = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<"google" | "apple" | null>(null);
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";
  const copy = authCopy[language as keyof typeof authCopy] ?? authCopy.en;
  const submitting = isLoading || oauthProvider !== null;
  const canSubmit = canSubmitAuth(isSignUp, acceptedTerms, submitting);

  const handleOAuth = async (provider: "google" | "apple") => {
    if (!canSubmit) return;
    setAuthError("");
    setOauthProvider(provider);
    try {
      clearOAuthRegistration();
      if (isSignUp) beginOAuthRegistration(provider);
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw error;
    } catch (error) {
      clearOAuthRegistration();
      setAuthError(error instanceof Error ? error.message : t("auth.registrationFailed"));
      setOauthProvider(null);
    }
  };

  // Check if user is already logged in and redirect
  useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        completeOAuthRegistration(user);
        navigate("/");
      }
    };
    checkUser();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session && event === 'SIGNED_IN') {
        completeOAuthRegistration(session.user);
        // Transfer temporary plans to the authenticated user
        await claimTemporaryPlans(session.user.id);
        navigate("/");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  // Claim temporary plans stored in localStorage
  const claimTemporaryPlans = async (userId: string) => {
    try {
      const tempPlanIds: string[] = JSON.parse(localStorage.getItem('temp_plan_ids') || '[]');
      if (tempPlanIds.length === 0) return;

      console.log(`Claiming ${tempPlanIds.length} temporary plans for user ${userId}`);
      
      const { error } = await supabase
        .from('trip_plans')
        .update({ user_id: userId, access: 'PERSON' as any, expires_at: null })
        .in('id', tempPlanIds)
        .eq('access', 'TEMPORARY' as any);

      if (error) {
        console.error('Error claiming temporary plans:', error);
      } else {
        localStorage.removeItem('temp_plan_ids');
        console.log('Temporary plans successfully claimed');
        toast.success(t('plansSaved') || 'Your plans have been saved to your account!');
      }
    } catch (err) {
      console.error('Error claiming plans:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsLoading(true);
    setAuthError("");

    try {
      if (isSignUp) {
        const normalizedName = fullName.trim().replace(/\s+/g, " ");
        const normalizedPhone = phone.trim();

        if (normalizedName.length < 2) {
          toast.error(t("auth.nameRequired"));
          setIsLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          toast.error(t("auth.passwordsDoNotMatch"));
          setIsLoading(false);
          return;
        }
        if (normalizedPhone && !/^[+\d][\d\s().-]{5,24}$/.test(normalizedPhone)) {
          toast.error(t("auth.invalidPhone"));
          setIsLoading(false);
          return;
        }
        if (!acceptedTerms) {
          toast.error(isRu ? "Подтвердите согласие с условиями" : isEs ? "Acepta los términos para continuar" : "Please accept the Terms to continue");
          setIsLoading(false);
          return;
        }

        const { data, error } = await supabase.functions.invoke('register-user', {
          body: { email, password, fullName: normalizedName, phone: normalizedPhone || null },
        });
        if (error) throw new Error(await getEdgeFunctionErrorMessage(error));
        if (!data?.success) {
          throw new Error(getRegistrationErrorMessage(data?.errorCode));
        }
        trackSignUp('email');

        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        
        toast.success(t("auth.registrationSuccessful"));
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        // Navigation handled by onAuthStateChange
      }
    } catch (error: any) {
      const message = t(error.message) || error.message;
      setAuthError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header showBackButton={true} showTabs={false} showSettingsButton={false} />
      <main className="container mx-auto px-4 py-10">
        <div className="max-w-md mx-auto bg-card rounded-2xl shadow-sm border border-border p-6 sm:p-8 space-y-6">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-2 text-foreground">
              {t(isSignUp ? "auth.signUpTitle" : "auth.signInTitle")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t(isSignUp ? "auth.signUpSubtitle" : "auth.signInSubtitle")}
            </p>
          </div>

          <div className="grid gap-3">
            <Button variant="outline" disabled={!canSubmit} onClick={() => handleOAuth("google")}>
              {oauthProvider === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <span aria-hidden="true" className="font-sans font-bold">G</span>}{copy.google}
            </Button>
            <Button variant="outline" disabled={!canSubmit} onClick={() => handleOAuth("apple")}>
              {oauthProvider === "apple" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Apple className="h-4 w-4" />}{copy.apple}
            </Button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{copy.or}<span className="h-px flex-1 bg-border" /></div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="fullName">{t("auth.fullName")}</Label>
                  <Input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    placeholder={t("auth.fullNamePlaceholder")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">{t("auth.phoneOptional")}</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={25}
                    autoComplete="tel"
                    placeholder={t("auth.phonePlaceholder")}
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <div className="relative"><Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={isSignUp ? "new-password" : "current-password"}
                className="pr-11"
              /><Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-10 w-10" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? copy.hide : copy.show} aria-pressed={showPassword} title={showPassword ? copy.hide : copy.show}>{showPassword ? <EyeOff /> : <Eye />}</Button></div>
            </div>

            {isSignUp && (
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t("auth.confirmPassword")}</Label>
                <div className="relative"><Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="pr-11"
                /><Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-10 w-10" onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-label={showConfirmPassword ? copy.hide : copy.show} aria-pressed={showConfirmPassword} title={showConfirmPassword ? copy.hide : copy.show}>{showConfirmPassword ? <EyeOff /> : <Eye />}</Button></div>
              </div>
            )}

            {isSignUp && (
              <label className="flex items-start gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5"
                  required
                />
                <span>
                  {isRu ? "Я принимаю " : isEs ? "Acepto los " : isDe ? "Ich akzeptiere die " : "I accept the "}
                  <a href="/legal/terms" target="_blank" rel="noreferrer" className="text-primary underline">
                    {isRu ? "Условия" : isEs ? "Términos" : isDe ? "Nutzungsbedingungen" : "Terms"}
                  </a>
                  {" "}{isRu ? "и" : isEs ? "y la" : isDe ? "und die" : "and"}{" "}
                  <a href="/legal/privacy" target="_blank" rel="noreferrer" className="text-primary underline">
                    {isRu ? "Политику конфиденциальности" : isEs ? "Política de privacidad" : isDe ? "Datenschutzerklärung" : "Privacy Policy"}
                  </a>
                  .
                </span>
              </label>
            )}

            {authError && (
              <p className="text-sm text-destructive" role="alert">
                {authError}
              </p>
            )}

            <Button type="submit" className={`w-full ${!canSubmit ? "disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100" : ""}`} disabled={!canSubmit}>
              {isLoading
                ? t("loading")
                : t(isSignUp ? "signUp" : "signIn")}
            </Button>
          </form>

          <div className="text-center">
            <Button
              variant="link"
              disabled={submitting}
              onClick={() => {
                setIsSignUp(!isSignUp);
                setConfirmPassword("");
                setAuthError("");
                setShowPassword(false);
                setShowConfirmPassword(false);
                setAcceptedTerms(false);
              }}
              className="text-primary"
            >
              {t(isSignUp ? "alreadyHaveAccount" : "needAccount")}
            </Button>
          </div>
        </div>

        <nav className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <a href="/about" className="hover:text-foreground transition-colors">
            {isRu ? 'О нас' : isEs ? 'Sobre nosotros' : 'About us'}
          </a>
          <a
            href="mailto:support@yourplanvia.com?subject=Planvia%20Support"
            className="hover:text-foreground transition-colors"
          >
            {isRu ? 'Поддержка' : isEs ? 'Soporte' : 'Support'}
          </a>
          <a href="/legal/terms" className="hover:text-foreground transition-colors">
            {isRu ? 'Условия' : isEs ? 'Términos' : 'Terms'}
          </a>
          <a href="/legal/privacy" className="hover:text-foreground transition-colors">
            {isRu ? 'Конфиденциальность' : isEs ? 'Privacidad' : 'Privacy'}
          </a>
        </nav>
      </main>
    </div>
  );
};

export default Auth;
