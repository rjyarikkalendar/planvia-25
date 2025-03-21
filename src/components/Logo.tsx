
import { Link } from "react-router-dom";

interface LogoProps {
  size?: "sm" | "md" | "lg";
}

const Logo = ({ size = "md" }: LogoProps) => {
  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
  };

  return (
    <Link to="/" className="flex items-center justify-center">
      <img 
        src="/lovable-uploads/c95ddc63-de26-4831-9828-66d8398c77e2.png" 
        alt="PlanVia Logo" 
        className={`${sizeClasses[size]} object-contain`}
      />
    </Link>
  );
};

export default Logo;
