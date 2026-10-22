
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import OptimizedImage from './OptimizedImage';

interface DestinationCardProps {
  id: string;
  name: string;
  image: string;
  delay?: number;
}

const DestinationCard = ({ id, name, image, delay = 0 }: DestinationCardProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: delay * 0.1 }}
      whileHover={{ 
        scale: 1.03, 
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)" 
      }}
      className="aspect-square overflow-hidden rounded-lg relative"
    >
      <Link to={`/plan/${id}`} className="block w-full h-full">
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent z-10" />
        <OptimizedImage
          src={image}
          alt={name}
          className="w-full h-full object-cover"
        />
        <div className="absolute bottom-0 left-0 p-4 z-20 w-full">
          <h3 className="text-white font-medium text-lg drop-shadow-md">{name}</h3>
        </div>
      </Link>
    </motion.div>
  );
};

export default DestinationCard;
