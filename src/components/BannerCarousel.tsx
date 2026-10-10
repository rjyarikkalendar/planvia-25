import { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence, PanInfo, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import tokyoBanner from "@/assets/banners/tokyo-banner.jpg";
import romeBanner from "@/assets/banners/rome-banner.jpg";
import parisBanner from "@/assets/banners/paris-banner.jpg";

interface Banner {
  id: string;
  type: string;
  objectType: string;
  title: string;
  description?: string;
  button?: string;
  index: number;
  image: string;
  url?: string;
  object: {
    id: string;
    type: string;
  };
}

const bannerImages: Record<string, string> = {
  "/src/assets/banners/tokyo-banner.jpg": tokyoBanner,
  "/src/assets/banners/rome-banner.jpg": romeBanner,
  "/src/assets/banners/paris-banner.jpg": parisBanner,
};

const BannerCarousel = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const reduceMotion = useReducedMotion();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [direction, setDirection] = useState<"left" | "right">("right");
  const dragStartX = useRef(0);

  useEffect(() => {
    const fetchBanners = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("api-banners", {
          method: "GET",
        });

        if (error) throw error;

        if (data && Array.isArray(data)) {
          setBanners(data);
        }
      } catch (err) {
        console.error("Error fetching banners:", err);
        setError("Failed to load banners");
      } finally {
        setIsLoading(false);
      }
    };

    fetchBanners();
  }, []);

  // Auto-advance carousel every 10 seconds
  useEffect(() => {
    if (banners.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % banners.length);
    }, 10000);

    return () => clearInterval(interval);
  }, [banners.length]);

  const goToNext = () => {
    setDirection("right");
    setCurrentIndex((prev) => (prev + 1) % banners.length);
  };

  const goToPrevious = () => {
    setDirection("left");
    setCurrentIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const goToSlide = (index: number) => {
    setDirection(index > currentIndex ? "right" : "left");
    setCurrentIndex(index);
  };

  const handleBannerClick = (banner: Banner) => {
    if (isDragging) return;
    if (banner.url) {
      window.open(banner.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (banner.object.type === "plan") {
      navigate(`/plan/${banner.object.id}`);
    }
  };

  const handleDragStart = () => {
    setIsDragging(false);
    dragStartX.current = 0;
  };

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const dragDistance = Math.abs(info.offset.x);
    if (dragDistance > 10) {
      setIsDragging(true);
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swipeThreshold = 50;
    const { offset } = info;

    if (Math.abs(offset.x) > swipeThreshold) {
      if (offset.x > 0) {
        goToPrevious();
      } else {
        goToNext();
      }
    }

    setTimeout(() => setIsDragging(false), 100);
  };

  if (isLoading) {
    return <Skeleton className="w-full h-48 md:h-64 rounded-2xl" />;
  }

  if (error || banners.length === 0) {
    return null;
  }

  const currentBanner = banners[currentIndex];
  const imageUrl = bannerImages[currentBanner.image] || currentBanner.image;

  const slideVariants = {
    enter: (direction: "left" | "right") => ({
      x: direction === "right" ? "100%" : "-100%",
      opacity: 1,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: "left" | "right") => ({
      x: direction === "right" ? "-100%" : "100%",
      opacity: 1,
    }),
  };

  return (
    <div className="relative w-full h-48 md:h-64 rounded-2xl overflow-hidden group">
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={currentIndex}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            x: { type: "tween", ease: "easeInOut", duration: 0.5 },
            opacity: { duration: 0.5 },
          }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragStart={handleDragStart}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          onClick={() => handleBannerClick(currentBanner)}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-black/50 to-black/20 z-10" />
          <motion.img
            src={imageUrl}
            alt={currentBanner.title}
            className="w-full h-full object-cover pointer-events-none"
            initial={reduceMotion ? false : { scale: 1.12, x: "-2%" }}
            animate={reduceMotion ? undefined : { scale: 1, x: "2%" }}
            transition={{ duration: 10, ease: "linear" }}
          />
          <div className="absolute inset-0 z-20 p-6">
            <div className="flex flex-col justify-center items-center text-center h-full">
              <motion.h1
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-white text-3xl md:text-4xl font-bold drop-shadow-lg mb-2"
              >
                {currentBanner.title}
              </motion.h1>
              {currentBanner.description && (
                <motion.p
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  className="text-white text-lg md:text-xl drop-shadow-md"
                >
                  {currentBanner.description}
                </motion.p>
              )}
            </div>
            {currentBanner.button && !isMobile && (
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="absolute bottom-4 right-4 md:bottom-6 md:right-6"
              >
                <Button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleBannerClick(currentBanner);
                  }}
                  size="lg"
                  className="bg-primary hover:bg-primary/90 text-primary-foreground text-base md:text-lg px-6 md:px-8 py-4 md:py-6 h-auto pointer-events-auto"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {currentBanner.button}
                </Button>
              </motion.div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Navigation Arrows */}
      {banners.length > 1 && (
        <>
          <button
            onClick={goToPrevious}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-white/40 backdrop-blur-sm rounded-full p-2 transition-all opacity-0 group-hover:opacity-100"
            aria-label="Previous banner"
          >
            <ChevronLeft className="w-6 h-6 text-white" />
          </button>
          <button
            onClick={goToNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-white/40 backdrop-blur-sm rounded-full p-2 transition-all opacity-0 group-hover:opacity-100"
            aria-label="Next banner"
          >
            <ChevronRight className="w-6 h-6 text-white" />
          </button>
        </>
      )}

      {/* Dots Indicator */}
      {banners.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex gap-2">
          {banners.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`w-2 h-2 rounded-full transition-all ${
                index === currentIndex
                  ? "bg-white w-8"
                  : "bg-white/50 hover:bg-white/75"
              }`}
              aria-label={`Go to slide ${index + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default BannerCarousel;
