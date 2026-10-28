
import { Link } from "react-router-dom";
import logoPlus from "@/assets/logo-plus.png.asset.json";
import logoDefault from "@/assets/logo-default.png.asset.json";
import { usePlus } from "@/hooks/usePlus";

interface LogoProps {
  size?: "sm" | "md" | "lg";
}

const Logo = ({ size = "md" }: LogoProps) => {
  const { isPlus } = usePlus();
  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
  };

  return (
    <Link to="/" className="flex items-center justify-center">
      <img
        src={isPlus ? logoPlus.url : logoDefault.url}
        alt="PlanVIA Logo"
        className={`${sizeClasses[size]} object-contain rounded-md`}
      />
    </Link>
  );
};

export default Logo;
