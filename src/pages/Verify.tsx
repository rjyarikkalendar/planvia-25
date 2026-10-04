
import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Check, AlertCircle, Clock } from "lucide-react";

enum VerificationStatus {
  LOADING = "loading",
  SUCCESS = "success",
  EXPIRED = "expired",
  ERROR = "error"
}

const Verify = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<VerificationStatus>(VerificationStatus.LOADING);
  const { t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    const verifyToken = async () => {
      const token = searchParams.get("token");
      const type = searchParams.get("type");

      if (!token || !type) {
        setStatus(VerificationStatus.ERROR);
        return;
      }

      try {
        // For signup verification we need to verify the token
        if (type === "signup") {
          // We'll try to verify using the token
          const { error } = await supabase.auth.verifyOtp({
            token_hash: token,
            type: "signup",
          });

          if (error) {
            console.error("Verification error:", error);
            // Check if the error is due to an expired token
            if (error.message.includes("expired") || error.message.includes("not found")) {
              setStatus(VerificationStatus.EXPIRED);
            } else {
              setStatus(VerificationStatus.ERROR);
            }
          } else {
            setStatus(VerificationStatus.SUCCESS);
          }
        } else {
          setStatus(VerificationStatus.ERROR);
        }
      } catch (err) {
        console.error("Verification process error:", err);
        setStatus(VerificationStatus.ERROR);
      }
    };

    verifyToken();
  }, [searchParams]);

  const getStatusContent = () => {
    switch (status) {
      case VerificationStatus.SUCCESS:
        return {
          title: t("verificationSuccess"),
          message: t("accountVerified"),
          icon: <Check className="w-16 h-16 text-green-500" />,
          buttonText: t("goToHomepage")
        };
      case VerificationStatus.EXPIRED:
        return {
          title: t("verificationExpired"),
          message: t("tokenExpired"),
          icon: <Clock className="w-16 h-16 text-amber-500" />,
          buttonText: t("backToLogin")
        };
      case VerificationStatus.ERROR:
        return {
          title: t("verificationError"),
          message: t("verificationFailed"),
          icon: <AlertCircle className="w-16 h-16 text-red-500" />,
          buttonText: t("backToLogin")
        };
      default:
        return {
          title: t("verificationProcessing"),
          message: t("verifyingEmail"),
          icon: null,
          buttonText: ""
        };
    }
  };

  const content = getStatusContent();

  const handleButtonClick = () => {
    if (status === VerificationStatus.SUCCESS) {
      navigate("/");
    } else {
      navigate("/auth");
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-card rounded-lg shadow-lg p-8">
        <div className="flex flex-col items-center">
          <div className="mb-6">
            <Logo />
          </div>
          
          <div className="flex justify-center my-6">
            {status === VerificationStatus.LOADING ? (
              <div className="w-16 h-16 border-4 border-t-primary border-r-transparent border-b-primary border-l-transparent rounded-full animate-spin" />
            ) : (
              content.icon
            )}
          </div>
          
          <h1 className="text-2xl font-bold text-center mb-2">
            {content.title}
          </h1>
          
          <p className="text-muted-foreground text-center mb-6">
            {content.message}
          </p>
          
          {status !== VerificationStatus.LOADING && (
            <Button 
              onClick={handleButtonClick}
              className="w-full"
            >
              {content.buttonText}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Verify;
